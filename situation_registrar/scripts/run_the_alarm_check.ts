/**
 * The alarm check: a real stored alarm wakes the drain after the hearer is back.
 *
 * Starts the registrar under `wrangler dev` (on --port, with its own
 * `--persist-to` folder and `WRANGLER_REGISTRY_PATH`) and the hearer stand-in
 * program (`neighbour_stand_ins/hearer_stand_in_program/`, on --hearer-port,
 * with its own `--hearer-persist-to` folder) at the same time. Then it:
 *   1. reads the undelivered notice rows (none yet) and prints them;
 *   2. stops the stand-in’s process and waits for its port to close;
 *   3. saves one answered_from_holds change (memory and knowledge is its only
 *      acting hearer), so the delivery try fails, is counted, and the object
 *      arms its own alarm;
 *   4. waits for that first failed try and prints the rows it can read;
 *   5. starts the stand-in again on the same state;
 *   6. waits until the stand-in holds the four-part notice key and the
 *      registrar no longer lists the row: the persisted alarm fired and the
 *      drain delivered and marked it, with no new save (the tip is unchanged);
 *   7. reads the undelivered notice rows once more and prints them.
 *
 * Arguments, all required except --hearer-port:
 *   npx tsx situation_registrar/scripts/run_the_alarm_check.ts \
 *     --port 28790 --persist-to <folder> --hearer-persist-to <folder> \
 *     --wrangler-registry <folder> [--hearer-port 28791]
 * --hearer-port defaults to the stand-in’s own port in
 * wrangler_for_the_hearer_stand_in.toml, so the stand-in and this check stay in
 * step. Each wrangler dev gets its own inspector port (9298 for the registrar,
 * 9299 for the stand-in), because the two run beside each other and the default
 * 9229 belongs to whichever starts first. It refuses the owner’s ports
 * 8787-8789 for either program, the system temp folder and the owner’s saved
 * Wrangler state.
 *
 * It only ever stops the programs it started, by their own program set
 * (SIGTERM, then SIGKILL, waiting for the port to close).
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STAND_IN_DIR = join(
  COMPONENT_ROOT,
  "neighbour_stand_ins/hearer_stand_in_program",
);
const STAND_IN_WRANGLER = join(
  STAND_IN_DIR,
  "wrangler_for_the_hearer_stand_in.toml",
);
const SITUATION_ID = "S-alarm-check-1";
const PERSON_ID = "person-bloom-meera";
const MEMORY_AND_KNOWLEDGE_HEARER = "memory_and_knowledge";

// The two wrangler dev programs run beside each other, so each needs its own
// inspector port: the default 9229 belongs to whichever starts first.
const REGISTRAR_INSPECTOR_PORT = 9298;
const HEARER_STAND_IN_INSPECTOR_PORT = 9299;

function say(message: string): void {
  console.log(message);
}

class CheckFailed extends Error {}

/**
 * Stops the check. It throws instead of exiting, so main’s finally still stops
 * the programs this check started.
 */
function fail(message: string): never {
  throw new CheckFailed(message);
}

/** For the argument section, before any program runs: print and exit. */
function refuse_now(message: string): never {
  console.error(message);
  process.exit(1);
}

function required_argument(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    refuse_now(
      `This check needs ${name} <value>; it has no default. Usage: --port 28790 --persist-to <folder> --hearer-persist-to <folder> --wrangler-registry <folder> [--hearer-port 28791]`,
    );
  }
  return value;
}

function optional_argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    refuse_now(`${name} needs a value when it is given, for example ${name} 28791.`);
  }
  return value;
}

function read_or_fail(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return refuse_now(`This file cannot be read: ${path}.`);
  }
}

/**
 * The stand-in’s own port, read from the one place that sets it: the [dev]
 * section of its wrangler file.
 */
function port_from_the_stand_ins_own_toml(): number {
  const text = read_or_fail(STAND_IN_WRANGLER);
  let in_dev = false;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[")) {
      in_dev = trimmed === "[dev]";
      continue;
    }
    if (!in_dev) continue;
    const match = /^port\s*=\s*(\d+)\s*$/.exec(trimmed);
    if (match !== null) return Number(match[1]);
  }
  return refuse_now(
    `${STAND_IN_WRANGLER} sets no [dev] port, so the stand-in’s default port is unknown; pass --hearer-port.`,
  );
}

const PORT = Number(required_argument("--port"));
const GIVEN_HEARER_PORT = optional_argument("--hearer-port");
const HEARER_PORT =
  GIVEN_HEARER_PORT === undefined
    ? port_from_the_stand_ins_own_toml()
    : Number(GIVEN_HEARER_PORT);
const PERSIST_TO = required_argument("--persist-to");
const HEARER_PERSIST_TO = required_argument("--hearer-persist-to");
const WRANGLER_REGISTRY_PATH = required_argument("--wrangler-registry");

for (const [name, port] of [
  ["--port", PORT],
  ["--hearer-port", HEARER_PORT],
] as const) {
  if (!Number.isInteger(port) || port <= 0) {
    refuse_now(`${name} must be a whole port number. Got ${String(port)}.`);
  }
  if (port >= 8787 && port <= 8789) {
    refuse_now(
      `${name} never uses the owner’s ports 8787-8789 (the workbench answers there). Got ${port}.`,
    );
  }
}
if (PORT === HEARER_PORT) {
  refuse_now(
    `The registrar and the hearer stand-in run at the same time, so they never share a port; both are ${PORT}.`,
  );
}
for (const [name, folder] of [
  ["--persist-to", PERSIST_TO],
  ["--hearer-persist-to", HEARER_PERSIST_TO],
  ["--wrangler-registry", WRANGLER_REGISTRY_PATH],
] as const) {
  if (folder.startsWith(tmpdir())) {
    refuse_now(
      `${name} must not be the system temp folder; work files live where the owner can read them. Got ${folder}.`,
    );
  }
  if (folder.includes(join(homedir(), ".wrangler"))) {
    refuse_now(
      `${name} must never touch the owner’s saved Wrangler state. Got ${folder}.`,
    );
  }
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

async function wait_for_health(
  program: StartedProgram,
  port: number,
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
      if (
        (
          await fetch(`http://127.0.0.1:${port}/health`, {
            signal: AbortSignal.timeout(5_000),
          })
        ).ok
      ) {
        return;
      }
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const reason = program.why_it_stopped();
  fail(
    `Timed out after 90000 ms waiting for ${what}’s health route on port ${port}; the reason reported was: ${reason}.`,
  );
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
  args: string[];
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
  const child = spawn("npx", input.args, {
    cwd: input.folder,
    env: {
      ...process.env,
      WRANGLER_REGISTRY_PATH,
      WRANGLER_SEND_METRICS: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
    // Its own program set: wrangler and workerd are its children, and the stop
    // below ends the whole set this check started, never another program.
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

function start_the_registrar(): StartedProgram {
  return start_the_program({
    what: "registrar wrangler",
    folder: COMPONENT_ROOT,
    args: [
      "wrangler",
      "dev",
      ".workbench-instrumented/registrar_watched_worker_entry.ts",
      "--config",
      "wrangler.toml",
      "--ip",
      "127.0.0.1",
      "--port",
      String(PORT),
      "--inspector-port",
      String(REGISTRAR_INSPECTOR_PORT),
      "--persist-to",
      PERSIST_TO,
    ],
  });
}

function start_the_hearer_stand_in(): StartedProgram {
  return start_the_program({
    what: "hearer stand-in wrangler",
    folder: STAND_IN_DIR,
    args: [
      "wrangler",
      "dev",
      join(STAND_IN_DIR, "hearer_stand_in_program.ts"),
      "--config",
      // Absolute: wrangler resolves --config against the project root it finds,
      // not against this program’s folder.
      STAND_IN_WRANGLER,
      "--ip",
      "127.0.0.1",
      "--port",
      String(HEARER_PORT),
      "--inspector-port",
      String(HEARER_STAND_IN_INSPECTOR_PORT),
      "--persist-to",
      HEARER_PERSIST_TO,
    ],
  });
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
  // The child leads its own program set (detached): signal the set, so the
  // wrangler and workerd it started end too - and nothing outside it is touched.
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

type SaveAnswer = {
  result?: {
    ok?: boolean;
    outcome?: string;
    version_number?: number;
    reason_kind?: string;
    detail?: string;
  };
  tip_newest_version?: number | null;
};

/** One answered_from_holds write: memory and knowledge is its only acting hearer. */
function an_answered_from_holds_write(): Record<string, unknown> {
  return {
    shape_version: 3,
    situation_id: SITUATION_ID,
    built_on_version: 0,
    idempotency_key: "idem-alarm-check-1",
    written_by: "conversation_manager",
    change_kind: "answered_from_holds",
    belongs_to_person_id: PERSON_ID,
    caused_by: { kind: "person", person_id: PERSON_ID },
    numbers_first_recorded: [],
    why: "answered_from_holds",
    partners: { what_was_told_mark: "held_answer" },
    payload: { held_answer: "The carrier has the address." },
  };
}

async function save(body: Record<string, unknown>): Promise<SaveAnswer> {
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${PORT}/situation/accept_write?situation_id=${encodeURIComponent(SITUATION_ID)}`,
    "The save",
    60_000,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ raw_write: body }),
    },
  );
  if (!response.ok) {
    fail(`The save answered HTTP ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as SaveAnswer;
}

async function read_the_tip() {
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${PORT}/situation/read_tip?situation_id=${encodeURIComponent(SITUATION_ID)}`,
    "The tip read",
    15_000,
  );
  if (!response.ok) {
    fail(`The tip read answered HTTP ${response.status}: ${await response.text()}`);
  }
  const body = (await response.json()) as { tip?: { newest_version?: number } };
  return body.tip?.newest_version ?? null;
}

type UndeliveredNoticeRow = Record<string, unknown>;

function undelivered_rows_from(answer: unknown): UndeliveredNoticeRow[] {
  if (Array.isArray(answer)) return answer as UndeliveredNoticeRow[];
  if (answer !== null && typeof answer === "object") {
    const body = answer as Record<string, unknown>;
    for (const name of ["rows", "undelivered_notice_rows", "undelivered"]) {
      if (Array.isArray(body[name])) return body[name] as UndeliveredNoticeRow[];
    }
  }
  return fail(
    `The undelivered notice rows read answered a shape this check does not know: ${JSON.stringify(answer)}.`,
  );
}

/**
 * The rows the read door answers (R104). The object’s route is
 * /read_undelivered_notice_rows; the watched entry forwards it with the
 * /situation prefix the other reads use, and the bare path is tried too.
 */
async function read_the_undelivered_notice_rows(): Promise<UndeliveredNoticeRow[]> {
  const paths = [
    "/situation/read_undelivered_notice_rows",
    "/read_undelivered_notice_rows",
  ];
  for (const path of paths) {
    const response = await fetch_with_timeout(
      `http://127.0.0.1:${PORT}${path}?situation_id=${encodeURIComponent(SITUATION_ID)}`,
      `The undelivered notice rows read ${path}`,
      15_000,
    );
    if (response.status === 404) continue;
    if (!response.ok) {
      fail(
        `The undelivered notice rows read ${path} answered HTTP ${response.status}: ${await response.text()}`,
      );
    }
    return undelivered_rows_from(await response.json());
  }
  return fail(
    `The registrar answered neither ${paths.join(" nor ")}; the read door must be reachable through the watched entry (R104).`,
  );
}

function is_the_memory_row(row: UndeliveredNoticeRow): boolean {
  return String(row.hearer ?? "") === MEMORY_AND_KNOWLEDGE_HEARER;
}

function print_the_undelivered_rows(
  when: string,
  rows: UndeliveredNoticeRow[],
): void {
  if (rows.length === 0) {
    say(`${when}: no undelivered notice rows.`);
    return;
  }
  say(`${when}: ${rows.length} undelivered notice row(s):`);
  for (const row of rows) {
    say(
      `  hearer ${String(row.hearer ?? "?")} · version ${String(row.version_number ?? "?")} · notice ${String(row.notice_kind ?? "?")} · attempt_count ${String(row.attempt_count ?? "?")} · last try ${String(row.last_try_time ?? "none")} · last failure ${String(row.last_failure_reason ?? "none")} · next try ${String(row.next_delivery_try_time ?? "none")}`,
    );
  }
}

async function read_the_stand_ins_applied_notice_keys(): Promise<string[]> {
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${HEARER_PORT}/read_applied_notice_keys`,
    "The hearer stand-in’s applied-keys read",
    15_000,
  );
  if (!response.ok) {
    fail(
      `The hearer stand-in’s applied-keys read answered HTTP ${response.status}: ${await response.text()}`,
    );
  }
  const body = (await response.json()) as { keys?: unknown };
  return Array.isArray(body.keys) ? body.keys.map(String) : [];
}

/** A four-part key for this situation, held by the memory and knowledge hearer. */
function the_stand_in_holds_the_notice(keys: string[]): boolean {
  return keys.some((key) => {
    const parts = key.split("|");
    return parts[0] === SITUATION_ID && parts[2] === MEMORY_AND_KNOWLEDGE_HEARER;
  });
}

async function main(): Promise<void> {
  mkdirSync(PERSIST_TO, { recursive: true });
  mkdirSync(HEARER_PERSIST_TO, { recursive: true });
  mkdirSync(WRANGLER_REGISTRY_PATH, { recursive: true });
  for (const [port, what] of [
    [PORT, "registrar"],
    [HEARER_PORT, "hearer stand-in"],
  ] as const) {
    if (await port_is_open(port)) {
      fail(
        `Port ${port} is already in use; this check only starts its own programs and never takes another’s port (the ${what}).`,
      );
    }
  }

  say(
    `Starting the registrar on port ${PORT} (state ${PERSIST_TO}) and the hearer stand-in on port ${HEARER_PORT} (state ${HEARER_PERSIST_TO}) at the same time; registry ${WRANGLER_REGISTRY_PATH}.`,
  );
  const registrar = start_the_registrar();
  let stand_in = start_the_hearer_stand_in();
  try {
    await wait_for_health(registrar, PORT, "registrar");
    await wait_for_health(stand_in, HEARER_PORT, "hearer stand-in");

    print_the_undelivered_rows(
      "Before the save",
      await read_the_undelivered_notice_rows(),
    );

    say(
      `Stopping the hearer stand-in (port ${HEARER_PORT}); the registrar keeps running.`,
    );
    await stop_the_program(stand_in, HEARER_PORT, "the hearer stand-in");

    // The one save of this check. Everything after it must happen without
    // another one: delivery is the alarm’s work, not a new write.
    const answer = await save(an_answered_from_holds_write());
    if (answer.result?.ok !== true) {
      fail(
        `The save must be done even though the hearer is stopped (the writer does not wait for hearers); got ${JSON.stringify(answer)}.`,
      );
    }
    if (answer.result.outcome !== "situation_write_save_done") {
      fail(
        `The save must answer situation_write_save_done; got ${JSON.stringify(answer)}.`,
      );
    }
    say(
      `Saved version ${String(answer.result.version_number ?? answer.tip_newest_version ?? "?")} with the hearer stopped; no second save will be made.`,
    );

    await wait_until(
      async () => {
        const rows = await read_the_undelivered_notice_rows();
        const row = rows.find(is_the_memory_row);
        if (row === undefined) {
          fail(
            `The memory-and-knowledge notice is not undelivered while the hearer stand-in is stopped: it cannot have been delivered by the stand-in. The memory hearer must resolve to the HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN binding (piece 6.3 law: the registrar binds the stand-in and hearer_door.ts resolves memory_and_knowledge to it).`,
          );
        }
        return (
          Number(row.attempt_count ?? 0) >= 1 &&
          row.next_delivery_try_time !== undefined &&
          row.next_delivery_try_time !== null
        );
      },
      60_000,
      "the first failed try to be counted, with its next try time",
    );
    print_the_undelivered_rows(
      "After the failed try (stand-in stopped)",
      await read_the_undelivered_notice_rows(),
    );

    const tip_before = await read_the_tip();
    say(`The tip is version ${String(tip_before)} before the stand-in restarts.`);

    say(
      `Starting the hearer stand-in again on the same state (port ${HEARER_PORT}); the stored alarm must wake the drain.`,
    );
    stand_in = start_the_hearer_stand_in();
    await wait_for_health(stand_in, HEARER_PORT, "restarted hearer stand-in");

    await wait_until(
      async () =>
        the_stand_in_holds_the_notice(
          await read_the_stand_ins_applied_notice_keys(),
        ),
      180_000,
      "the stand-in to hold the notice key after its restart",
    );
    say(
      `The stand-in holds: ${(await read_the_stand_ins_applied_notice_keys()).join(", ")}`,
    );

    await wait_until(
      async () => !(await read_the_undelivered_notice_rows()).some(is_the_memory_row),
      120_000,
      "the memory notice row to be marked delivered",
    );

    const tip_after = await read_the_tip();
    if (tip_after !== tip_before) {
      fail(
        `No new save may run: the tip was version ${String(tip_before)} before the restart and ${String(tip_after)} after delivery.`,
      );
    }

    print_the_undelivered_rows(
      "After the restart and delivery",
      await read_the_undelivered_notice_rows(),
    );
    say(
      "Alarm check passed: the stopped hearer came back, the stored alarm delivered the notice, and the row was marked delivered with no new save.",
    );
  } finally {
    // Both are always tried, so one stuck port never leaves the other running.
    const problems: string[] = [];
    for (const [program, port, what] of [
      [stand_in, HEARER_PORT, "the hearer stand-in"],
      [registrar, PORT, "the registrar"],
    ] as const) {
      try {
        await stop_the_program(program, port, what);
      } catch (error) {
        problems.push(
          `Could not stop ${what}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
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
