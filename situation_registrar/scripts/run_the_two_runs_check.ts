/**
 * The LW5 two-runs check: the curl’s run holds the registrar’s write path and the step
 * that stores the owed notice and sets the alarm; the alarm’s joined run holds the
 * notice-delivery functions.
 *
 * Why the write goes through the story door and not a bare curl: a bare curl enters the
 * watched registrar as a temporary (tier 2) run
 * (workbench/dev_log_machinery/dev_log_runtime/watch_a_program_entry.ts:107-118), and the
 * late alarm’s join is recorded only from a tier 1 recording
 * (workbench/starters/run_a_late_alarm_with_its_own_kept_run.ts:137-143). The registrar’s
 * story door sends the same shape-3 write through the same request handler the curl reaches
 * (situation_registrar/registrar_story_entrypoint_for_workbench.ts:97-127), inside the
 * workbench’s tier 1 recording, so that recording is the curl’s run LW5 polls.
 *
 * The world it starts, all on private ports, each with its own persist folder under one run
 * folder and one shared Wrangler registry (never the owner’s ports 8787-8790, never his
 * saved Wrangler state):
 *   - the workbench program (28787), whose story route opens the tier 1 recording and whose
 *     poll draws the two runs;
 *   - the dev log service (28788), which keeps the runs in the run store;
 *   - the registrar, the instrumented watched consumer (28789);
 *   - the hearer stand-in program (28791).
 *
 * Then it stops the stand-in, so the save’s delivery try fails and the object arms its own
 * alarm; runs the Bloom write story; polls the curl’s run and asserts its map holds
 * `handle_registrar_watched_request`, `accept_situation_write`, one function of each of
 * `write_checks`, `situation_save` and `save_path_freshness`, and the owed-notice-and-alarm
 * step; starts the stand-in again; waits for the alarm line on the finished attempt’s strip,
 * which names the alarm’s kept run; and polls that run, asserting it holds
 * `run_deliver_pending_notices` and `deliver_one_pending_notice` and that its `run ended`
 * joins the curl’s recording as its attempt.
 *
 * Every poll it reads is printed as it is read. It stops only the programs it started, by
 * their own process groups (SIGTERM, then SIGKILL), and never uses a name match.
 *
 * Usage (from the repository root):
 *   npx tsx situation_registrar/scripts/run_the_two_runs_check.ts
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { mint_time_ordered_unique_string } from "../../workbench/dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = join(COMPONENT_ROOT, "..");
const STAND_IN_DIR = join(
  COMPONENT_ROOT,
  "neighbour_stand_ins/hearer_stand_in_program",
);
const STAND_IN_WRANGLER = join(
  STAND_IN_DIR,
  "wrangler_for_the_hearer_stand_in.toml",
);

/** The registrar story that sends the shape-3 write, the same handler a curl reaches. */
const STORY_ID = "bloom_write_story_checks_save_freshness_then_starts_delivery";

/**
 * The ports of this check. 28787-28790 are the range of the registrar’s own live checks and
 * 28791 is where a building agent runs the hearer stand-in; the owner’s 8787-8790 are never
 * used. Each program gets its own inspector port, because four programs run at once.
 */
const PORTS = {
  workbench_program: 28787,
  dev_log_service: 28788,
  registrar: 28789,
  hearer_stand_in: 28791,
} as const;
const OWNER_PORTS = [8787, 8788, 8789, 8790];
const INSPECTOR_PORT_OFFSET = 1_000;

/** The functions the curl’s run must hold, by the law’s names (LW5). */
const IN_THE_CURLS_RUN = [
  "handle_registrar_watched_request",
  "accept_situation_write",
] as const;
/** One function of each folder, by the function its file exports to the save path. */
const ONE_FROM_EACH_FOLDER = [
  "run_write_checks",
  "run_situation_save",
  "run_save_path_freshness",
] as const;
/** The step that stores the owed notice and sets the alarm. */
const THE_OWED_NOTICE_AND_ALARM_STEP = [
  "build_and_write_pending_notice_rows",
  "arm_retry_alarm",
] as const;
/** The delivery functions the alarm’s joined run must hold (LW5). */
const IN_THE_ALARMS_JOINED_RUN = [
  "run_deliver_pending_notices",
  "deliver_one_pending_notice",
] as const;

function say(message: string): void {
  console.log(message);
}

class CheckFailed extends Error {}

/** Stops the check; it throws so main’s finally still stops the programs this check started. */
function fail(message: string): never {
  throw new CheckFailed(message);
}

/** For the argument section, before any program runs: print and exit. */
function refuse_now(message: string): never {
  console.error(message);
  process.exit(1);
}

function port_is_open(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      resolve(false);
    });
  });
}

async function wait_until(
  check: () => Promise<boolean>,
  timeout_ms: number,
  what: string,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeout_ms) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail(`Timed out after ${timeout_ms} ms waiting for ${what}.`);
}

/** One request that never waits forever: a live run must always end. */
async function fetch_with_timeout(
  url: string,
  what: string,
  timeout_ms: number,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout_ms) });
  } catch (error) {
    return fail(
      `${what} did not answer within ${timeout_ms} ms: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

type StartedProgram = {
  what: string;
  child: ChildProcess;
  /** The first line that reads as an error, else the last lines printed. */
  why_it_stopped: () => string;
};

function start_the_program(input: {
  what: string;
  folder: string;
  /** `npx` for a wrangler command, `npm` for one of the project’s scripts. */
  command?: "npx" | "npm";
  args: string[];
  registry: string;
}): StartedProgram {
  let first_error_line: string | undefined;
  const recent_lines: string[] = [];
  const any_line = /error|warn|fail|✘|refus|unable|cannot|already in use/i;
  const remember_line = (line: string): void => {
    recent_lines.push(line);
    if (recent_lines.length > 40) recent_lines.shift();
    if (first_error_line === undefined && any_line.test(line)) {
      first_error_line = line;
    }
  };
  const child = spawn(input.command ?? "npx", input.args, {
    cwd: input.folder,
    env: {
      ...process.env,
      WRANGLER_REGISTRY_PATH: input.registry,
      WRANGLER_SEND_METRICS: "false",
      NO_COLOR: "1",
      CLOUDFLARE_API_TOKEN:
        process.env.CLOUDFLARE_API_TOKEN ?? "fake_token_for_local_wrangler_dev_only",
    },
    stdio: ["ignore", "pipe", "pipe"],
    // Its own program set: wrangler and workerd are its children, and the stop below
    // ends the whole set this check started, never another program.
    detached: true,
  });
  child.once("error", (error) => {
    remember_line(`the program could not start: ${error.message}`);
  });
  const forward = (chunk: Buffer): void => {
    for (const line of chunk.toString().split("\n")) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      remember_line(trimmed);
      if (any_line.test(trimmed) || /ready on/i.test(trimmed)) {
        say(`${input.what}: ${trimmed}`);
      }
    }
  };
  child.stdout?.on("data", (chunk: Buffer) => forward(chunk));
  child.stderr?.on("data", (chunk: Buffer) => forward(chunk));
  return {
    what: input.what,
    child,
    why_it_stopped: () =>
      first_error_line ??
      (recent_lines.length === 0
        ? "no output"
        : recent_lines.slice(-5).join(" | ")),
  };
}

/** The arguments every wrangler dev of this check shares: its port pair and its own state. */
function wrangler_dev_arguments(input: {
  port: number;
  persist_to: string;
  first: string[];
}): string[] {
  return [
    ...input.first,
    "--ip",
    "127.0.0.1",
    "--port",
    String(input.port),
    "--inspector-port",
    String(input.port + INSPECTOR_PORT_OFFSET),
    "--persist-to",
    input.persist_to,
  ];
}

/** Resolves true when the program has ended, by exit code or by signal. */
function wait_for_program_end(
  child: ChildProcess,
  timeout_ms: number,
): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeout_ms);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

async function stop_the_program(
  program: StartedProgram,
  port: number,
  what: string,
): Promise<void> {
  const child = program.child;
  if (child.exitCode !== null || child.signalCode !== null) return;
  // The child leads its own program set (detached): signal the set, so the wrangler
  // and workerd it started end too - and nothing outside it is touched.
  const signal_the_set = (signal: NodeJS.Signals): void => {
    try {
      if (child.pid !== undefined) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch {
      try {
        child.kill(signal);
      } catch {
        // Already gone.
      }
    }
  };
  signal_the_set("SIGTERM");
  if (!(await wait_for_program_end(child, 10_000))) {
    signal_the_set("SIGKILL");
    await wait_for_program_end(child, 10_000);
  }
  await wait_until(
    async () => !(await port_is_open(port)),
    10_000,
    `${what}’s port ${port} to close`,
  );
}

async function wait_for_health(
  program: StartedProgram,
  port: number,
  path: string,
  what: string,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 90_000) {
    if (program.child.exitCode !== null || program.child.signalCode !== null) {
      fail(
        `${what} did not start: wrangler exited (code ${String(program.child.exitCode)}, signal ${String(program.child.signalCode)}). Reason: ${program.why_it_stopped()}.`,
      );
    }
    try {
      const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (answer.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail(
    `Timed out after 90000 ms waiting for ${what}’s ${path} on port ${port}; the reason reported was: ${program.why_it_stopped()}.`,
  );
}

/* ---------------------------------------------------------------------------------------------
 * The world
 * ------------------------------------------------------------------------------------------- */

type OneRunTabPoll = {
  boxes: Array<{ function_name: string; class_name: string; member_call_ids: string[] }>;
  alarm_lines: Array<{ words: string; alarm_recording_key: string }>;
  lines: Array<Record<string, unknown>>;
};

/** The data of one stored line, whether the answer gave it as an object or as JSON text. */
function data_of_line(line: Record<string, unknown>): Record<string, unknown> {
  const data = line.data;
  if (data && typeof data === "object") {
    return data as Record<string, unknown>;
  }
  if (typeof data === "string" && data.trim()) {
    try {
      const parsed: unknown = JSON.parse(data);
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Not JSON: no data.
    }
  }
  return {};
}

/** One poll of one run tab, through the workbench program’s own poll route. */
async function poll_the_run_tab(recording_key: string): Promise<OneRunTabPoll> {
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${PORTS.workbench_program}/workbench/poll_tick`,
    `The poll of ${recording_key}`,
    30_000,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        poll_client_request_version: 1,
        which_screen_is_visible: "run_tab",
        whether_home_rows_are_frozen: false,
        open_watch_tabs: [
          {
            which_watched_recording_tier: "tier_1",
            recording_key_for_tier_1: recording_key,
            display_line_number_after_which_to_read: 0,
            client_known_line_identities: [],
          },
        ],
        laptop_time_zone_for_civil_day:
          Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    },
  );
  if (!response.ok) {
    fail(`The poll of ${recording_key} answered HTTP ${response.status}: ${await response.text()}`);
  }
  const answer = (await response.json()) as {
    per_tab_new_watch_lines?: Record<
      string,
      { new_dev_log_lines?: Array<Record<string, unknown>> }
    >;
    run_strip_screen_slice?: {
      late_alarm_lines?: Array<{ words?: string; alarm_recording_key?: string }>;
    };
    run_map_layout_slice?: {
      layout?: {
        boxes?: Array<{
          function_name?: string;
          class_name?: string;
          member_call_ids?: string[];
        }>;
      };
    };
  };
  const poll: OneRunTabPoll = {
    boxes: (answer.run_map_layout_slice?.layout?.boxes ?? []).map((box) => ({
      function_name: String(box.function_name ?? ""),
      class_name: String(box.class_name ?? ""),
      member_call_ids: (box.member_call_ids ?? []).map(String),
    })),
    alarm_lines: (answer.run_strip_screen_slice?.late_alarm_lines ?? []).map(
      (line) => ({
        words: String(line.words ?? ""),
        alarm_recording_key: String(line.alarm_recording_key ?? ""),
      }),
    ),
    lines:
      answer.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? [],
  };
  return poll;
}

/**
 * Polls one run tab, printing every answer, until the answer passes the check or the
 * time is up. Returns the first passing answer, or fails naming the last one read.
 */
async function poll_until(
  recording_key: string,
  what: string,
  timeout_ms: number,
  passes: (poll: OneRunTabPoll) => boolean,
): Promise<OneRunTabPoll> {
  const started = Date.now();
  let polls = 0;
  let last: OneRunTabPoll | undefined;
  while (Date.now() - started < timeout_ms) {
    polls += 1;
    last = await poll_the_run_tab(recording_key);
    say(
      `Poll ${polls} of ${what} (${recording_key}): ${last.boxes.length} box(es) [${last.boxes.map((box) => box.function_name).join(", ")}]; alarm line(s): ${last.alarm_lines.length === 0 ? "none" : last.alarm_lines.map((line) => `${JSON.stringify(line.words)} -> ${line.alarm_recording_key}`).join(", ")}; ${last.lines.length} line(s)`,
    );
    if (passes(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(
    `Timed out after ${timeout_ms} ms waiting for ${what} (${recording_key}); the last poll read: ${JSON.stringify({
      boxes: last?.boxes.map((box) => box.function_name) ?? [],
      alarm_lines: last?.alarm_lines ?? [],
      moments: last?.lines.map((line) => String(line.moment ?? "")) ?? [],
    })}.`,
  );
}

function the_names_in(poll: OneRunTabPoll): string[] {
  return poll.boxes.map((box) => box.function_name);
}

function the_call_ids_in(poll: OneRunTabPoll): Set<string> {
  return new Set(poll.boxes.flatMap((box) => box.member_call_ids));
}

type StoryAnswer = {
  outcome?: string;
  error_message?: string;
  recording_key?: string;
  attempt_number_for_thing?: number;
  thing_name?: string;
};

/** Runs the Bloom write story through the workbench program’s story route. */
async function run_the_story(): Promise<StoryAnswer> {
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${PORTS.workbench_program}/workbench/run_component_story`,
    "The story",
    180_000,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        component: "situation_registrar",
        story_id: STORY_ID,
        terminal_start_id: mint_time_ordered_unique_string(),
      }),
    },
  );
  const text = await response.text();
  if (!response.ok) {
    fail(`The story route answered HTTP ${response.status}: ${text}`);
  }
  return JSON.parse(text) as StoryAnswer;
}

/* ---------------------------------------------------------------------------------------------
 * Main
 * ------------------------------------------------------------------------------------------- */

async function main(): Promise<void> {
  for (const port of Object.values(PORTS)) {
    if (OWNER_PORTS.includes(port)) {
      refuse_now(`This check never uses the owner’s ports 8787-8790. Got ${port}.`);
    }
    if (await port_is_open(port)) {
      refuse_now(
        `Port ${port} is already in use; this check only starts its own programs and never takes another’s port.`,
      );
    }
  }

  const run_folder = join(
    REPOSITORY_ROOT,
    `registrar_two_runs_run_${new Date().toISOString().replace(/[-:.TZ]/g, "")}_${Math.random().toString(36).slice(2, 8)}`,
  );
  const registry = join(run_folder, "wrangler_registry");
  const persist = {
    dev_log_service: join(run_folder, "persisted_state_dev_log_service"),
    workbench_program: join(run_folder, "persisted_state_workbench_program"),
    registrar: join(run_folder, "persisted_state_registrar"),
    hearer_stand_in: join(run_folder, "persisted_state_hearer_stand_in"),
  };
  for (const folder of [registry, ...Object.values(persist)]) {
    mkdirSync(folder, { recursive: true });
  }
  mkdirSync(run_folder, { recursive: true });

  say(`Run folder: ${run_folder}`);
  say(
    `Ports: workbench program ${PORTS.workbench_program}, dev log service ${PORTS.dev_log_service}, registrar ${PORTS.registrar}, hearer stand-in ${PORTS.hearer_stand_in}.`,
  );

  const programs: Array<{
    program: StartedProgram;
    port: number;
    what: string;
  }> = [];
  const start = (
    what: string,
    folder: string,
    args: string[],
    port: number,
    command?: "npx" | "npm",
  ): StartedProgram => {
    const program = start_the_program({ what, folder, args, registry, command });
    programs.push({ program, port, what });
    return program;
  };

  let run_ended_well = false;
  try {
    const workbench_program = start(
      "workbench program wrangler",
      join(REPOSITORY_ROOT, "workbench"),
      wrangler_dev_arguments({
        port: PORTS.workbench_program,
        persist_to: persist.workbench_program,
        first: ["wrangler", "dev", "--config", "workbench_program/wrangler.toml"],
      }),
      PORTS.workbench_program,
    );
    const dev_log_service = start(
      "dev log service wrangler",
      REPOSITORY_ROOT,
      wrangler_dev_arguments({
        port: PORTS.dev_log_service,
        persist_to: persist.dev_log_service,
        first: ["wrangler", "dev", "--config", "workbench/dev_log_service/wrangler.toml"],
      }),
      PORTS.dev_log_service,
    );
    const registrar = start(
      "registrar wrangler",
      REPOSITORY_ROOT,
      [
        "run",
        "registrar-on-laptop",
        "--",
        "--port",
        String(PORTS.registrar),
        "--inspector-port",
        String(PORTS.registrar + INSPECTOR_PORT_OFFSET),
        "--persist-to",
        persist.registrar,
        "--show-interactive-dev-session=false",
      ],
      PORTS.registrar,
      "npm",
    );
    let stand_in = start(
      "hearer stand-in wrangler",
      STAND_IN_DIR,
      wrangler_dev_arguments({
        port: PORTS.hearer_stand_in,
        persist_to: persist.hearer_stand_in,
        first: [
          "wrangler",
          "dev",
          join(STAND_IN_DIR, "hearer_stand_in_program.ts"),
          "--config",
          STAND_IN_WRANGLER,
        ],
      }),
      PORTS.hearer_stand_in,
    );

    await wait_for_health(
      workbench_program,
      PORTS.workbench_program,
      "/",
      "the workbench program",
    );
    await wait_for_health(
      dev_log_service,
      PORTS.dev_log_service,
      "/health",
      "the dev log service",
    );
    await wait_for_health(registrar, PORTS.registrar, "/health", "the registrar");
    await wait_for_health(
      stand_in,
      PORTS.hearer_stand_in,
      "/health",
      "the hearer stand-in",
    );

    say(
      `Stopping the hearer stand-in (port ${PORTS.hearer_stand_in}), so the save’s delivery try fails and the object arms its own alarm; the other three keep running.`,
    );
    await stop_the_program(stand_in, PORTS.hearer_stand_in, "the hearer stand-in");
    programs.splice(
      programs.findIndex((entry) => entry.program === stand_in),
      1,
    );

    const story = await run_the_story();
    if (story.outcome !== "finished" || !story.recording_key) {
      fail(`The story must finish and name its recording; got ${JSON.stringify(story)}.`);
    }
    say(
      `The story finished: thing ${JSON.stringify(story.thing_name)}, attempt ${String(story.attempt_number_for_thing)}, its run ${story.recording_key}.`,
    );

    // The curl’s run: the write path, one function of each folder, and the owed-notice-and-alarm step.
    const the_curls_run = await poll_until(
      story.recording_key,
      "the curl’s run",
      60_000,
      (poll) => {
        const names = new Set(the_names_in(poll));
        return [...IN_THE_CURLS_RUN, ...ONE_FROM_EACH_FOLDER, ...THE_OWED_NOTICE_AND_ALARM_STEP].every(
          (wanted) => names.has(wanted),
        );
      },
    );
    say(`The curl’s run holds the write path, the three folders and the owed-notice-and-alarm step.`);

    say(
      `Starting the hearer stand-in again on the same state (port ${PORTS.hearer_stand_in}); the stored alarm must ring by itself.`,
    );
    stand_in = start(
      "hearer stand-in wrangler (restarted)",
      STAND_IN_DIR,
      wrangler_dev_arguments({
        port: PORTS.hearer_stand_in,
        persist_to: persist.hearer_stand_in,
        first: [
          "wrangler",
          "dev",
          join(STAND_IN_DIR, "hearer_stand_in_program.ts"),
          "--config",
          STAND_IN_WRANGLER,
        ],
      }),
      PORTS.hearer_stand_in,
    );
    await wait_for_health(
      stand_in,
      PORTS.hearer_stand_in,
      "/health",
      "the restarted hearer stand-in",
    );

    // The product’s route to the alarm’s kept run is the alarm line on the finished attempt’s strip.
    const with_the_alarm_line = await poll_until(
      story.recording_key,
      "the curl’s run, for the alarm line",
      180_000,
      (poll) =>
        poll.alarm_lines.length === 1 &&
        poll.alarm_lines[0]!.alarm_recording_key !== "",
    );
    const alarm_recording_key = with_the_alarm_line.alarm_lines[0]!.alarm_recording_key;
    say(`The alarm line: ${JSON.stringify(with_the_alarm_line.alarm_lines[0]!.words)}; it opens ${alarm_recording_key}.`);

    // The alarm’s run, joined to the curl’s key: the delivery functions and the join fields.
    const the_alarms_run = await poll_until(
      alarm_recording_key,
      "the alarm’s joined run",
      180_000,
      (poll) => {
        const names = new Set(the_names_in(poll));
        return (
          IN_THE_ALARMS_JOINED_RUN.every((wanted) => names.has(wanted)) &&
          poll.lines.some((line) => String(line.moment ?? "") === "run ended")
        );
      },
    );
    const alarm_names = new Set(the_names_in(the_alarms_run));
    for (const wanted of IN_THE_ALARMS_JOINED_RUN) {
      if (!alarm_names.has(wanted)) {
        fail(
          `The alarm’s joined run must hold ${wanted} (LW5); its map holds ${[...alarm_names].join(", ")}.`,
        );
      }
    }
    const the_ending = the_alarms_run.lines.find(
      (line) => String(line.moment ?? "") === "run ended",
    );
    const join_fields_on_the_ending = the_ending ? data_of_line(the_ending) : {};
    for (const field of [
      "joined_to_recording_key",
      "joined_to_attempt_number",
      "set_at",
      "rang_at",
    ]) {
      if (join_fields_on_the_ending[field] === undefined || join_fields_on_the_ending[field] === null || join_fields_on_the_ending[field] === "") {
        fail(
          `The alarm’s run ended must hold ${field} (:422); it holds ${JSON.stringify(join_fields_on_the_ending)}.`,
        );
      }
    }
    if (String(join_fields_on_the_ending.joined_to_recording_key) !== story.recording_key) {
      fail(
        `The alarm’s run ended must join the curl’s recording ${JSON.stringify(story.recording_key)}; it joins ${JSON.stringify(join_fields_on_the_ending.joined_to_recording_key)}.`,
      );
    }
    if (Number(join_fields_on_the_ending.joined_to_attempt_number) !== Number(story.attempt_number_for_thing)) {
      fail(
        `The alarm’s run ended must join the curl’s attempt ${String(story.attempt_number_for_thing)}; it joins ${JSON.stringify(join_fields_on_the_ending.joined_to_attempt_number)}.`,
      );
    }
    for (const field of ["set_at", "rang_at"]) {
      if (Number.isNaN(Date.parse(String(join_fields_on_the_ending[field])))) {
        fail(`The alarm’s run ended ${field} must be an instant (:422); it is ${JSON.stringify(join_fields_on_the_ending[field])}.`);
      }
    }
    const shared_call_ids = [...the_call_ids_in(the_alarms_run)].filter((call_id) =>
      the_call_ids_in(the_curls_run).has(call_id),
    );
    if (shared_call_ids.length > 0) {
      fail(
        `The alarm’s run holds only what the alarm did (:422); ${shared_call_ids.length} of its call id(s) are the curl’s own: ${shared_call_ids.join(", ")}.`,
      );
    }
    say(
      `The alarm’s joined run holds the delivery functions, joins the curl’s run ${String(join_fields_on_the_ending.joined_to_recording_key)} as attempt ${String(join_fields_on_the_ending.joined_to_attempt_number)}, set at ${String(join_fields_on_the_ending.set_at)} and rang at ${String(join_fields_on_the_ending.rang_at)}, and shares no call with it.`,
    );
    run_ended_well = true;
    say("Two-runs check passed: the curl’s run holds the write path and the alarm step; the alarm’s joined run holds the delivery.");
  } finally {
    // Everything this check started is always tried, in reverse; one stuck port never
    // leaves another program running.
    const problems: string[] = [];
    for (const { program, port, what } of [...programs].reverse()) {
      try {
        await stop_the_program(program, port, what);
      } catch (error) {
        problems.push(
          `Could not stop ${what}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (run_ended_well) {
      rmSync(run_folder, { recursive: true, force: true });
      say(`Run folder removed, because the run ended well: ${run_folder}`);
    } else {
      say(`Run folder kept, because the run did not end well: ${run_folder}`);
    }
    if (problems.length > 0) {
      for (const problem of problems) console.error(problem);
      process.exitCode = 1;
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof CheckFailed ? error.message : error);
  process.exitCode = 1;
}
