/**
 * Live rows for stopping a stuck story and for missing lines: S1, S2, S3, S9, S10 and the DL39 row.
 *
 * It reuses the world of run_the_live_rows_for_stories_on_home.ts:
 * `start_the_three_programs_for_the_curl_tab_rows` starts the three real programs (the workbench
 * program, the dev log service and the registrar) on the live-check ports 18787-18790, each with
 * its own --persist-to folder and WRANGLER_REGISTRY_PATH. Every wrangler program of that world is
 * given inspector port 0 (none), so two programs never share the default 9229. Nothing else is
 * started; the one extra listener is this script's own holding proxy, in this same process, on
 * the live-check port 18790 (the tee probe's port, unused in this world).
 *
 * Law, low_level_spec.md:
 *  - DL43 (:283): "Lines are sent while the work is still running: at most 500 ms after the first
 *    moment the code waits. The final send still happens at the end."
 *  - S1 (:1421): "Start a story whose third function never answers, then poll while it waits |
 *    Read the stored rows | `function_went_in` of that function is stored within 1 s; the run is
 *    "running" | Lines sent only at the end, as today".
 *  - S2 (:1422): "Ctrl+C on S1 | Read the stored `run ended` and the exit code | One `run ended:
 *    stopped`; exit code 1 | The run stays running". The terminal case (:412) says the command
 *    prints `stopped · attempt 3 · waiting in <function>` and exits 1.
 *  - S3 (:1423): "Press Stop on S1 while a terminal waits | Read the stored line and the
 *    terminal | The same stored line; the terminal returns within 2 s with exit code 1 | The
 *    terminal hangs". The terminal case (:413) says the waiting command prints `stopped from
 *    the page` and exits 1.
 *  - S9 (:1429): "Ctrl+C before the attempt opens | Read the ending once the attempt opens | The
 *    attempt ends as `stopped` | It runs on".
 *  - S10 (:1430): "Leave S1 for 10 minutes | Read the run state | Still "running" | A clock ends
 *    it". No clock ever ends a run (DL18).
 *  - DL39 (:279): "A line that could not be delivered is tried once more, then dropped. A
 *    delivery that is given up never stops the deliveries after it (T9). The reader counts the
 *    gaps inside each program's numbers from that run's own lowest stored number to its highest
 *    and says "N lines of this run were not saved"."
 *
 * How a function is made to never answer: once a call is open in the registrar, the registrar's
 * whole process group is sent SIGSTOP. A stopped program answers nothing and throws nothing, so
 * its open call waits forever, exactly as a call to a service that never answers. The
 * `function_went_in` line of that call was already sent before the stop is of any use (DL43 sends
 * while the work waits), and that is what S1 reads. S3 uses the same freeze, so its terminal is
 * certainly waiting when the page's stop comes. SIGCONT is sent when the rows are done, and then
 * the registrar is stopped by process id like every other program.
 *
 * S9's ordering is made exact by the holding proxy: it holds `POST /workbench/run_component_story`
 * for a moment and forwards every other request (the terminal's stop) at once, so the stop reaches
 * the workbench program before the attempt opens, which is the law's case, not a race.
 *
 * The rows run in this order: S1, then S10 on the run S1 left stuck (ten real minutes), then S2:
 * Ctrl+C on that same run's terminal, which proves the terminal survived more than five minutes
 * (the law's own "Ctrl+C on S1"). S3 stops another stuck story from the page while its terminal
 * waits. S9 and the missing-lines row run after, each on its own story run.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_stopping_and_missing_lines.ts
 *
 * Every program it starts is stopped by process id, and the ps proof is printed for the groups.
 */
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import { pathToFileURL } from "node:url";

import type {
  HomeRowForPage,
  HomeScreenSlice,
  HomeTileForPage,
  RunMapLayoutSlice,
  RunStripScreenSlice,
} from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import { create_empty_whiteboard_client_session } from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  poll_the_workbench_program_with_no_tab_open,
  start_the_three_programs_for_the_curl_tab_rows,
  stop_the_three_programs_by_process_id,
  whether_nothing_answers_on_port,
  type CurlTabWorld,
} from "./run_the_live_rows_for_the_curl_tab";
import { fetch_text_and_status, sleep_for_milliseconds, type LiveRowResult } from "./small_helpers_for_live_rows";
import {
  exit_code_for_a_run_that_may_have_left_a_process,
  forget_the_process_group_started_by_this_script,
  PRIVATE_PORTS,
  process_groups_started_by_this_script_that_are_alive,
  remember_the_process_group_started_by_this_script,
  wait_until_url_answers_with_status,
} from "./start_and_stop_wrangler_programs_on_private_ports";
import {
  REPOSITORY_ROOT_ABSOLUTE,
  run_folders_of_this_private_world,
  start_the_private_programs_around_a_temporary_registrar_copy,
  stop_every_program_this_check_started,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";

/** The part of a live world the poll helpers read: the workbench program's address. */
type WorkbenchProgramAddress = { base_urls: { workbench_program: string } };

/** A world with the tee probe in front of its registrar copy (the DL39 missing-lines row). */
type TeeProbeWorld = WorkbenchProgramAddress & { base_urls: { tee_probe: string } };

/* ---------------------------------------------------------------------------------------------
 * The story, the ports and the time limits.
 * ------------------------------------------------------------------------------------------- */

/** The one story the registrar's private door runs, and so the story every row here starts. */
const BLOOM_WRITE_STORY_ID = "bloom_write_story_checks_save_freshness_then_starts_delivery";

/**
 * S10's wait: ten real minutes, the law's own number (:1430). It is never shortened for speed:
 * the row exists to show that no clock and no restart ends a run.
 */
const TEN_REAL_MINUTES_IN_MILLISECONDS = 10 * 60 * 1000;

/** S1: the law's window for the open function's `function_went_in` to be stored (DL43 gives the sender 500 ms). */
const MILLISECONDS_THE_WENT_IN_MUST_BE_STORED_WITHIN = 1_000;

/** One run-tab look every this many milliseconds while waiting for a call to open. */
const MILLISECONDS_BETWEEN_RUN_TAB_LOOKS = 150;

/**
 * S1's measuring cadence: faster than the page's own (RS4, :431: "about twice a second"),
 * because this row is a measurement and must resolve well under the law's 1 s bound. At the
 * page's 500 ms cadence, up to 650 ms of the bound is the check's own observation error (one
 * poll period plus the poll's duration), so a storage that is fast can be observed over 1 s.
 * The read is cheap now (the layout is 6-24 ms per S1 poll and the run-store read is linear),
 * so looking every 150 ms does not delay the append it times. Every other row keeps its own
 * cadence.
 */
const MILLISECONDS_BETWEEN_RUN_TAB_LOOKS_WHILE_MEASURING_S1 = 150;

/** How long a short story's command may run (the missing-lines row). */
const MILLISECONDS_BEFORE_A_SHORT_STORY_COMMAND_GIVES_UP = 2 * 60 * 1000;

/** S2, S9: how long a stopped story command gets to print and exit. */
const MILLISECONDS_A_STOPPED_STORY_COMMAND_GETS_TO_EXIT = 30_000;

/** S3 (:1423): the law's 2 s for the waiting terminal to return once the page's stop was sent. */
const MILLISECONDS_A_PAGE_STOPPED_TERMINAL_GETS_TO_EXIT = 2_000;

/** S9: the start request is held this long before it is forwarded (the stop goes through at once). */
const MILLISECONDS_THE_START_REQUEST_IS_HELD_FOR_S9 = 2_500;

/* ---------------------------------------------------------------------------------------------
 * Reading Home and one attempt's run tab through the workbench program's poll.
 * ------------------------------------------------------------------------------------------- */

type AttemptOnHome = {
  attempt_number_for_thing: number;
  recording_key: string;
};

type HomeAnswer = {
  rows: HomeRowForPage[];
  reachability_message: string | undefined;
};

/**
 * Home's rows, from a poll with no tab open. A missing home_screen_slice is an error, never an
 * empty Home: an answer that did not build the screen cannot say "no row".
 */
function local_calendar_day_key_shifted_by(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function poll_home(world: WorkbenchProgramAddress, calendar_day_key_being_shown?: string): Promise<HomeAnswer> {
  const answer = await poll_the_workbench_program_with_no_tab_open(
    world,
    calendar_day_key_being_shown ? { calendar_day_key_being_shown } : {},
  );
  const home = answer.raw_answer.home_screen_slice as HomeScreenSlice | undefined;
  if (!home) {
    throw new Error("The Home poll answer has no home_screen_slice.");
  }
  const reachability = answer.raw_answer.reachability as
    | { reachability_message_for_page?: string }
    | undefined;
  return { rows: home.rows, reachability_message: reachability?.reachability_message_for_page };
}

/** Every attempt tile the row shows: the latest one, then the older small ones. */
function home_tiles_of_row(row: HomeRowForPage): HomeTileForPage[] {
  return [...(row.latest_tile ? [row.latest_tile] : []), ...row.small_tiles];
}

/** Every attempt tile of the story on Home today or yesterday (a ten-minute check can cross midnight). */
async function read_the_story_tiles_on_home(world: WorkbenchProgramAddress): Promise<HomeTileForPage[]> {
  const by_recording_key = new Map<string, HomeTileForPage>();
  for (const days of [0, -1]) {
    const day = local_calendar_day_key_shifted_by(days);
    const home = await poll_home(world, day);
    for (const row of home.rows) {
      if (row.thing_name !== BLOOM_WRITE_STORY_ID) {
        continue;
      }
      for (const tile of home_tiles_of_row(row)) {
        by_recording_key.set(tile.recording_key, tile);
      }
    }
  }
  return [...by_recording_key.values()];
}

/** The highest attempt number of the story on Home now; 0 when the story has no row yet. */
async function highest_attempt_number_on_home(world: WorkbenchProgramAddress): Promise<number> {
  const numbers = (await read_the_story_tiles_on_home(world)).map((tile) => tile.attempt_number_for_thing);
  return numbers.length === 0 ? 0 : Math.max(...numbers);
}

/** The story's tile with this recording key, or undefined while Home does not show it. */
async function tile_of_attempt_on_home(world: WorkbenchProgramAddress, recording_key: string): Promise<HomeTileForPage | undefined> {
  return (await read_the_story_tiles_on_home(world)).find((tile) => tile.recording_key === recording_key);
}

/**
 * Waits until Home shows an attempt of the story with a number above `highest_before` (a new
 * story run opened). A failed poll is looked past and tried again: a program may be restarting.
 */
async function wait_for_a_new_attempt_on_home(
  world: WorkbenchProgramAddress,
  highest_before: number,
  milliseconds: number,
): Promise<AttemptOnHome | undefined> {
  const deadline_at_ms = Date.now() + milliseconds;
  while (Date.now() < deadline_at_ms) {
    try {
      const fresh = (await read_the_story_tiles_on_home(world))
        .filter((tile) => tile.attempt_number_for_thing > highest_before)
        .sort((left, right) => left.attempt_number_for_thing - right.attempt_number_for_thing);
      if (fresh[0]) {
        return { attempt_number_for_thing: fresh[0].attempt_number_for_thing, recording_key: fresh[0].recording_key };
      }
    } catch {
      /* the poll may fail while a program restarts; look again */
    }
    await sleep_for_milliseconds(200);
  }
  return undefined;
}

type RunTabAnswer = {
  strip: RunStripScreenSlice | undefined;
  map: RunMapLayoutSlice | undefined;
  /** The stored lines from display number 0, in display order (the poll sorts them). */
  lines: Record<string, unknown>[];
  reachability_message: string | undefined;
  /** The whole poll answer as text, so the page's own words can be searched for. */
  raw_answer_text: string;
};

/** One poll with the run tab open on one kept attempt, reading its whole record from display number 0. */
async function poll_the_run_tab_for_one_attempt(world: WorkbenchProgramAddress, recording_key: string): Promise<RunTabAnswer> {
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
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
      laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  if (answer.status !== 200) {
    throw new Error(`The run tab poll for ${recording_key} answered status ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  const parsed = JSON.parse(answer.text) as {
    per_tab_new_watch_lines?: Record<string, { new_dev_log_lines?: Record<string, unknown>[] }>;
    run_strip_screen_slice?: RunStripScreenSlice;
    run_map_layout_slice?: RunMapLayoutSlice;
    reachability?: { reachability_message_for_page?: string };
  };
  return {
    strip: parsed.run_strip_screen_slice,
    map: parsed.run_map_layout_slice,
    lines: parsed.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? [],
    reachability_message: parsed.reachability?.reachability_message_for_page,
    raw_answer_text: answer.text,
  };
}

/** An empty run-tab answer, used before the first look has come back. */
function an_empty_run_tab_answer(): RunTabAnswer {
  return { strip: undefined, map: undefined, lines: [], reachability_message: undefined, raw_answer_text: "" };
}

type RunTabWatch = {
  latest: RunTabAnswer;
  /** The first time this check read each line, by its program and number. */
  first_seen_at_ms_by_line_key: Map<string, number>;
  reads: number;
  last_problem: string;
};

/** The key of one line: its program and its number (numbers have no gaps among the lines made, DL39). */
function line_key(line: Record<string, unknown>): string {
  return `${String(line.program ?? "")}#${String(line.number ?? "")}`;
}

/**
 * Polls the run tab every MILLISECONDS_BETWEEN_RUN_TAB_LOOKS (from display 0 each time), records
 * the first time each line was read, and stops when `until` holds or the deadline passes. A failed
 * look is remembered and looked past: the caller judges the last good answer.
 */
async function watch_the_run_tab_until(
  world: CurlTabWorld,
  recording_key: string,
  until: (watch: RunTabWatch) => boolean,
  deadline_at_ms: number,
): Promise<RunTabWatch> {
  const watch: RunTabWatch = {
    latest: an_empty_run_tab_answer(),
    first_seen_at_ms_by_line_key: new Map(),
    reads: 0,
    last_problem: "",
  };
  for (;;) {
    try {
      watch.latest = await poll_the_run_tab_for_one_attempt(world, recording_key);
      watch.reads += 1;
      const seen_at_ms = Date.now();
      for (const line of watch.latest.lines) {
        const key = line_key(line);
        if (!watch.first_seen_at_ms_by_line_key.has(key)) {
          watch.first_seen_at_ms_by_line_key.set(key, seen_at_ms);
        }
      }
    } catch (error) {
      watch.last_problem = error instanceof Error ? error.message : String(error);
    }
    if (until(watch) || Date.now() >= deadline_at_ms) {
      return watch;
    }
    await sleep_for_milliseconds(MILLISECONDS_BETWEEN_RUN_TAB_LOOKS);
  }
}

/* ---------------------------------------------------------------------------------------------
 * Reading the stored lines: which calls are still open, in display order.
 * ------------------------------------------------------------------------------------------- */

type OpenCall = {
  call_id: string;
  went_in_line: Record<string, unknown>;
  went_in_display: number;
};

/**
 * The calls that went in and have no coming out in these lines, in display order. A call's ending
 * is its `function_came_out` or `outside_call_came_out` line (by error too); a `threw` inside a
 * call does not end it, because the call's own ending line still follows.
 */
function open_calls_in(lines: readonly Record<string, unknown>[]): OpenCall[] {
  const open = new Map<string, { line: Record<string, unknown>; display: number }>();
  for (const line of lines) {
    const moment = String(line.moment ?? "");
    const call_id = String(line.call ?? "");
    if (!call_id) {
      continue;
    }
    if (moment === "function_went_in" || moment === "outside_call_went_in") {
      if (!open.has(call_id)) {
        open.set(call_id, { line, display: Number(line.display_line_number ?? 0) });
      }
    } else if (moment === "function_came_out" || moment === "outside_call_came_out") {
      open.delete(call_id);
    }
  }
  return [...open]
    .map(([call_id, found]) => ({ call_id, went_in_line: found.line, went_in_display: found.display }))
    .sort((left, right) => left.went_in_display - right.went_in_display);
}

/** The `function_went_in` lines in display order: the first is function 1, the third function 3. */
function function_went_in_lines_in_display_order(lines: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  return lines
    .filter((line) => String(line.moment ?? "") === "function_went_in")
    .sort((left, right) => Number(left.display_line_number ?? 0) - Number(right.display_line_number ?? 0));
}

/** Every stored `run ended` line. */
function run_ended_lines_of(lines: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  return lines.filter((line) => String(line.moment ?? "") === "run ended");
}

/** A line's data, whether the store answered it as an object or as JSON text. */
function data_of_line(line: Record<string, unknown>): Record<string, unknown> | null {
  const data = line.data;
  if (data && typeof data === "object") {
    return data as Record<string, unknown>;
  }
  if (typeof data === "string" && data.trim()) {
    try {
      const parsed: unknown = JSON.parse(data);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** The outcome a `run ended` line carries: its data.outcome, or the row's own outcome field. */
function outcome_of_a_run_ended_line(line: Record<string, unknown>): string {
  const data = data_of_line(line);
  return String(data?.outcome ?? line.outcome ?? "no outcome");
}

/** The name of the box that holds this call, from the map the poll drew. */
function function_name_of_call_in_the_map(map: RunMapLayoutSlice | undefined, call_id: string): string {
  for (const box of map?.layout.boxes ?? []) {
    if (box.member_call_ids.includes(call_id)) {
      return box.function_name;
    }
  }
  return "not in the map";
}

/* ---------------------------------------------------------------------------------------------
 * The story command: node runs workbench/scripts/run_registrar_story_from_terminal.ts directly,
 * in its own group. The process this script signals is then the one that has the script's SIGINT
 * handler: `npm run registrar-story` is only a wrapper around it, and npm dies of SIGINT itself.
 * ------------------------------------------------------------------------------------------- */

type StoryCommandFromTheTerminal = {
  command_in_words: string;
  /** The process group id: the node running the story script is the group leader. */
  process_id: number;
  send_interrupt_to_the_whole_group: () => void;
  wait_for_exit: (milliseconds: number) => Promise<{ exit_code: number | null; whether_it_timed_out: boolean }>;
  stdout_so_far: () => string;
  stderr_so_far: () => string;
};

/**
 * Starts the story command once, in its own process group (like a terminal's foreground group),
 * and keeps its output. `wait_for_exit` gives up after the time given: it sends SIGINT, then
 * SIGKILL, so a stuck command never survives the row that started it.
 */
function start_the_story_command(workbench_port: number): StoryCommandFromTheTerminal {
  const story_script = "workbench/scripts/run_registrar_story_from_terminal.ts";
  const command_in_words = `node --import tsx ${story_script} --workbench-port ${workbench_port}`;
  const child = spawn(
    process.execPath,
    ["--import", "tsx", story_script, "--workbench-port", String(workbench_port)],
    {
      cwd: REPOSITORY_ROOT_ABSOLUTE,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );
  if (!child.pid) {
    throw new Error(`Could not start ${command_in_words}: the process did not get a process id.`);
  }
  const process_id = child.pid;
  remember_the_process_group_started_by_this_script(process_id);
  const stdout_chunks: Buffer[] = [];
  const stderr_chunks: Buffer[] = [];
  child.stdout?.on("data", (chunk: Buffer) => stdout_chunks.push(chunk));
  child.stderr?.on("data", (chunk: Buffer) => stderr_chunks.push(chunk));
  const closed = new Promise<number | null>((resolve) => {
    child.once("close", (code) => resolve(code));
    child.once("error", () => resolve(null));
  });
  void closed.then(() => forget_the_process_group_started_by_this_script(process_id));
  return {
    command_in_words,
    process_id,
    send_interrupt_to_the_whole_group: () => {
      try {
        process.kill(-process_id, "SIGINT");
      } catch {
        /* it ended between the check and the signal */
      }
    },
    wait_for_exit: async (milliseconds) => {
      const ending = await Promise.race([
        closed.then((exit_code) => ({ exit_code, whether_it_timed_out: false })),
        sleep_for_milliseconds(milliseconds).then(() => ({ exit_code: null, whether_it_timed_out: true })),
      ]);
      if (ending.whether_it_timed_out) {
        try {
          process.kill(-process_id, "SIGINT");
        } catch {
          /* it ended between the check and the signal */
        }
        await sleep_for_milliseconds(2_000);
        try {
          process.kill(-process_id, "SIGKILL");
        } catch {
          /* it ended between the check and the signal */
        }
        await Promise.race([closed, sleep_for_milliseconds(2_000)]);
      }
      return ending;
    },
    stdout_so_far: () => Buffer.concat(stdout_chunks).toString("utf8"),
    stderr_so_far: () => Buffer.concat(stderr_chunks).toString("utf8"),
  };
}

/** The command's own output, as lines for the report. */
function command_output_lines(story: StoryCommandFromTheTerminal): string[] {
  return [
    `${story.command_in_words} stdout so far:\n${story.stdout_so_far().trimEnd() || "(empty)"}`,
    `${story.command_in_words} stderr so far:\n${story.stderr_so_far().trimEnd() || "(empty)"}`,
  ];
}

/** Whether a process group still has a live process. */
function whether_the_process_group_is_alive(group_id: number): boolean {
  try {
    process.kill(-group_id, 0);
    return true;
  } catch {
    return false;
  }
}

/** Stops a process group this check started, SIGINT first and SIGKILL if it does not go. */
async function stop_the_story_command_group_if_alive(group_id: number): Promise<string> {
  if (!whether_the_process_group_is_alive(group_id)) {
    return `story command process group ${group_id}: already stopped.`;
  }
  try {
    process.kill(-group_id, "SIGINT");
  } catch {
    /* it ended between the check and the signal */
  }
  for (let waited = 0; waited < 5_000 && whether_the_process_group_is_alive(group_id); waited += 200) {
    await sleep_for_milliseconds(200);
  }
  if (whether_the_process_group_is_alive(group_id)) {
    try {
      process.kill(-group_id, "SIGKILL");
    } catch {
      /* it ended between the check and the signal */
    }
    return `story command process group ${group_id}: did not go after SIGINT, so it was killed.`;
  }
  return `story command process group ${group_id}: stopped after SIGINT.`;
}

/* ---------------------------------------------------------------------------------------------
 * Freezing the registrar: its open call can never answer, and throws nothing.
 * ------------------------------------------------------------------------------------------- */

/** Stops the registrar's whole process group (wrangler and its workerd): SIGSTOP cannot be caught. */
function freeze_the_registrar_by_process_id(world: CurlTabWorld): string {
  try {
    process.kill(-world.registrar.process_id, "SIGSTOP");
  } catch {
    return `registrar process group ${world.registrar.process_id}: could not be stopped; it had already gone.`;
  }
  return `registrar process group ${world.registrar.process_id}: SIGSTOP sent, so whatever call is open now can never answer.`;
}

/** Lets the stopped registrar run again, so it can be stopped for real afterwards. */
function resume_the_registrar_by_process_id(world: CurlTabWorld): string {
  try {
    process.kill(-world.registrar.process_id, "SIGCONT");
  } catch {
    return `registrar process group ${world.registrar.process_id}: SIGCONT sent or the group had already gone.`;
  }
  return `registrar process group ${world.registrar.process_id}: SIGCONT sent.`;
}

/* ---------------------------------------------------------------------------------------------
 * S1, S10 and S2: one stuck story - polled while it waits, left for ten real minutes, then
 * stopped with Ctrl+C from its own terminal.
 * ------------------------------------------------------------------------------------------- */

async function run_the_rows_for_a_stuck_story(world: CurlTabWorld): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  const s2_row_in_words =
    "S2: Ctrl+C on S1 after S10's ten real minutes: one run ended: stopped is stored, the command prints stopped · attempt N · waiting in <function> and exits 1";
  const highest_before = await highest_attempt_number_on_home(world);
  const story = start_the_story_command(PRIVATE_PORTS.workbench_program.port);
  let whether_the_registrar_is_frozen = false;
  try {
    const attempt = await wait_for_a_new_attempt_on_home(world, highest_before, 15_000);
    if (!attempt) {
      results.push({
        row_in_words:
          "S1: while the stuck story waits, function_went_in of the open function is stored within 1 s and the run is running",
        passed: false,
        seen_lines: ["Home never showed the story's attempt within 15 seconds.", ...command_output_lines(story)],
      });
      results.push({
        row_in_words: "S10: after ten real minutes the stuck run is still running",
        passed: false,
        seen_lines: ["S1 never started, so there was no stuck run to leave for ten minutes."],
      });
      results.push({
        row_in_words: s2_row_in_words,
        passed: false,
        seen_lines: ["S1 never started, so there was no waiting terminal to stop."],
      });
      return results;
    }

    /* S1: look for an open call while the registrar runs, and only freeze the call that was
       chosen. A frozen program cannot run the 500 ms timer DL43 sends with, so freezing before
       the send would count the freeze time as delay; measured while running, the first read of
       the went_in line is the law's own 1 s question. Once chosen, the call can never answer
       (a stopped program answers nothing and throws nothing), which is what S10 needs. */
    const first_seen_line_by_key = new Map<string, Record<string, unknown>>();
    let latest_run_tab_answer = an_empty_run_tab_answer();
    let run_tab_reads = 0;
    let freeze_cycles = 0;
    let chosen: OpenCall | undefined;
    let third_call_id = "";
    let freeze_line = "";
    const merge_the_run_tab_answer = (answer: RunTabAnswer): void => {
      run_tab_reads += 1;
      latest_run_tab_answer = answer;
      for (const line of answer.lines) {
        const key = line_key(line);
        if (!first_seen_line_by_key.has(key)) {
          first_seen_line_by_key.set(key, line);
        }
      }
    };
    const look_for_an_open_call = (): OpenCall | undefined => {
      const open_now = open_calls_in(latest_run_tab_answer.lines);
      const third_function_line = function_went_in_lines_in_display_order(latest_run_tab_answer.lines)[2];
      third_call_id = String(third_function_line?.call ?? "");
      return open_now.find((call) => call.call_id === third_call_id) ?? open_now[open_now.length - 1];
    };
    const looking_deadline_at_ms = Date.now() + 30_000;
    while (!chosen && Date.now() < looking_deadline_at_ms) {
      try {
        merge_the_run_tab_answer(await poll_the_run_tab_for_one_attempt(world, attempt.recording_key));
      } catch {
        /* the run store may not answer yet; the next look tries again */
      }
      const open_now = look_for_an_open_call();
      if (!open_now) {
        /* Nothing open yet: let the story run on and look again, at the page's own cadence
           (RS4, :431), so this check's reads do not delay the appends it times. */
        await sleep_for_milliseconds(MILLISECONDS_BETWEEN_RUN_TAB_LOOKS_WHILE_MEASURING_S1);
        continue;
      }
      /* Chosen while it ran: freeze now, then read once more. If the call came out just as the
         freeze landed, it is not measured: the story runs again and another open call is looked
         for. */
      freeze_line = freeze_the_registrar_by_process_id(world);
      whether_the_registrar_is_frozen = true;
      freeze_cycles += 1;
      try {
        merge_the_run_tab_answer(await poll_the_run_tab_for_one_attempt(world, attempt.recording_key));
      } catch {
        /* the run store may not answer; the call is judged on what is stored */
      }
      if (open_calls_in(latest_run_tab_answer.lines).some((call) => call.call_id === open_now.call_id)) {
        chosen = open_now;
      } else {
        resume_the_registrar_by_process_id(world);
        whether_the_registrar_is_frozen = false;
      }
    }
    if (!chosen) {
      results.push({
        row_in_words:
          "S1: while the stuck story waits, function_went_in of the open function is stored within 1 s and the run is running",
        passed: false,
        seen_lines: [
          freeze_line
            ? `${freeze_line} No call stayed open after ${freeze_cycles} freeze(s) and ${run_tab_reads} run-tab read(s) in 30 seconds.`
            : `No call was open after ${run_tab_reads} run-tab read(s) in 30 seconds, so the registrar was never frozen.`,
          ...command_output_lines(story),
        ],
      });
      results.push({
        row_in_words: "S10: after ten real minutes the stuck run is still running",
        passed: false,
        seen_lines: ["No call was open, so nothing could be frozen and left."],
      });
      results.push({
        row_in_words: s2_row_in_words,
        passed: false,
        seen_lines: ["No call was open, so the story was not certainly waiting and the terminal was not sent Ctrl+C."],
      });
      return results;
    }
    const open_in_the_frozen_read = open_calls_in(latest_run_tab_answer.lines);
    /* The delay the law bounds is the storage delay: the store's own commit stamp of the line
       minus the moment the line was made. The poll only found the line; its own latency is not
       added to the bound. A line without a stamp (an old saved run) cannot be measured. */
    const first_seen_line = first_seen_line_by_key.get(line_key(chosen.went_in_line));
    const stored_at_epoch_ms = Number(first_seen_line?.stored_at_epoch_ms);
    const made_at_ms = Number(chosen.went_in_line.time);
    const stored_within_ms =
      first_seen_line !== undefined &&
      Number.isFinite(stored_at_epoch_ms) &&
      stored_at_epoch_ms > 0 &&
      Number.isFinite(made_at_ms) &&
      made_at_ms > 0
        ? stored_at_epoch_ms - made_at_ms
        : Number.NaN;
    const function_name = function_name_of_call_in_the_map(latest_run_tab_answer.map, chosen.call_id);
    const whether_it_is_the_third = chosen.call_id === third_call_id;
    results.push({
      row_in_words:
        "S1: while the stuck story waits, function_went_in of the open function is stored within 1 s and the run is running",
      passed:
        Number.isFinite(stored_within_ms) &&
        stored_within_ms >= 0 &&
        stored_within_ms <= MILLISECONDS_THE_WENT_IN_MUST_BE_STORED_WITHIN &&
        latest_run_tab_answer.strip?.state_word === "running",
      seen_lines: [
        `The open function that can never answer now: ${function_name} (call ${chosen.call_id}; ${
          whether_it_is_the_third
            ? "the third function in display order"
            : `not the third function, which had already come out; it is open call ${open_in_the_frozen_read.indexOf(chosen) + 1} of ${open_in_the_frozen_read.length}`
        }).`,
        first_seen_line !== undefined && !(Number.isFinite(stored_at_epoch_ms) && stored_at_epoch_ms > 0)
          ? `Its function_went_in line (display number ${String(chosen.went_in_line.display_line_number ?? "?")}) carries no stored time stamp: it is a run saved before the store kept one, so this row cannot measure its storage delay.`
          : `Its function_went_in line: display number ${String(chosen.went_in_line.display_line_number ?? "?")}, made at ${made_at_ms} ms since 1970, stored at ${stored_at_epoch_ms} ms: ${stored_within_ms} ms after it was made (the law allows ${MILLISECONDS_THE_WENT_IN_MUST_BE_STORED_WITHIN} ms; DL43 sends at most 500 ms after the wait).`,
        `Run strip: state ${JSON.stringify(latest_run_tab_answer.strip?.state_word ?? null)}; map live: ${String(latest_run_tab_answer.map?.whether_run_is_live)}; ${open_in_the_frozen_read.length} call(s) open in the frozen read.`,
        `${freeze_line} It was frozen ${freeze_cycles} time(s) after ${run_tab_reads} run-tab read(s).`,
      ],
    });

    /* S10: the run is left alone for ten real minutes. No clock may end it. */
    await sleep_for_milliseconds(TEN_REAL_MINUTES_IN_MILLISECONDS);
    const after_the_wait = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    const endings_after_the_wait = run_ended_lines_of(after_the_wait.lines).length;
    const still_open_after_the_wait = open_calls_in(after_the_wait.lines).some((call) => call.call_id === chosen.call_id);
    const tile_after_the_wait = await tile_of_attempt_on_home(world, attempt.recording_key);
    results.push({
      row_in_words: `S10: after leaving the stuck run for ten real minutes (${TEN_REAL_MINUTES_IN_MILLISECONDS / 60_000} minutes, the named constant), the run is still running and the open call still never came out`,
      passed:
        after_the_wait.strip?.state_word === "running" &&
        still_open_after_the_wait &&
        endings_after_the_wait === 0 &&
        tile_after_the_wait?.whether_running === true,
      seen_lines: [
        `Waited ${TEN_REAL_MINUTES_IN_MILLISECONDS} ms: ten real minutes, with the registrar frozen.`,
        `Run strip after the wait: state ${JSON.stringify(after_the_wait.strip?.state_word ?? null)}; run ended lines stored: ${endings_after_the_wait}; the open call ${chosen.call_id} is still open: ${still_open_after_the_wait}.`,
        `Home tile after the wait: running ${String(tile_after_the_wait?.whether_running)}, ending word ${JSON.stringify(tile_after_the_wait?.outcome_word ?? null)}.`,
      ],
    });

    /* S2: Ctrl+C on S1, after S10's ten real minutes (:412, S2 :1422). The terminal has been
       waiting for longer than a five-minute request timeout, and it must still be the one that
       stops the story: the stop goes to the workbench program, which writes the ending without
       the registrar (still frozen here), exactly as the law says. */
    const s2_seen_lines: string[] = [
      `Attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}) has now been waited on for ${TEN_REAL_MINUTES_IN_MILLISECONDS / 60_000} real minutes; SIGINT is sent to the story command's process group ${story.process_id} (the registrar is still frozen).`,
    ];
    story.send_interrupt_to_the_whole_group();
    const s2_ending = await story.wait_for_exit(MILLISECONDS_A_STOPPED_STORY_COMMAND_GETS_TO_EXIT);
    s2_seen_lines.push(`The command ended: exit code ${s2_ending.exit_code}, timed out ${s2_ending.whether_it_timed_out}.`);
    const s2_after_the_stop = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    const s2_endings = run_ended_lines_of(s2_after_the_stop.lines);
    const s2_outcomes = s2_endings.map(outcome_of_a_run_ended_line);
    const s2_printed_stop_line = /stopped · attempt (\d+) · waiting in ([^\n]+)/.exec(story.stdout_so_far());
    const s2_printed_function_name = s2_printed_stop_line?.[2]?.trim() ?? "";
    const s2_printed_the_law_line =
      s2_printed_stop_line !== null &&
      Number(s2_printed_stop_line[1]) === attempt.attempt_number_for_thing &&
      s2_printed_function_name !== "" &&
      s2_printed_function_name !== "(no open call)";
    s2_seen_lines.push(
      `The law's printed line: ${s2_printed_stop_line ? JSON.stringify(s2_printed_stop_line[0]) : "not printed"}.`,
      ...command_output_lines(story),
      `Run tab after the stop: state ${JSON.stringify(s2_after_the_stop.strip?.state_word ?? null)}; ${s2_endings.length} run ended line(s), outcomes ${JSON.stringify(s2_outcomes)}.`,
    );
    results.push({
      row_in_words: s2_row_in_words,
      passed:
        !s2_ending.whether_it_timed_out &&
        s2_ending.exit_code === 1 &&
        s2_endings.length === 1 &&
        s2_outcomes[0] === "stopped" &&
        s2_printed_the_law_line,
      seen_lines: s2_seen_lines,
    });

    return results;
  } finally {
    const stop_line = await stop_the_story_command_group_if_alive(story.process_id);
    if (whether_the_registrar_is_frozen) {
      console.log(resume_the_registrar_by_process_id(world));
      /* A moment for the registrar to settle the call it was left in before the next row starts. */
      await sleep_for_milliseconds(500);
    }
    console.log(stop_line);
  }
}

/* ---------------------------------------------------------------------------------------------
 * S3: Stop from the page while a terminal waits. The story is made to wait by the same freeze as
 * S1 (S3 is Stop on S1); the page's stop (POST /workbench/stop_story_run with the recording key)
 * ends the run without the registrar, and the terminal waiting on the story must return in 2 s.
 * ------------------------------------------------------------------------------------------- */

async function run_row_s3_stop_from_the_page_while_the_terminal_waits(world: CurlTabWorld): Promise<LiveRowResult> {
  const row_in_words =
    "S3: Stop from the page on the stuck story while a terminal waits: one run ended: stopped is stored, and the terminal prints stopped from the page and exits 1 within 2 s";
  const seen_lines: string[] = [];
  const highest_before = await highest_attempt_number_on_home(world);
  const story = start_the_story_command(PRIVATE_PORTS.workbench_program.port);
  let whether_the_registrar_is_frozen = false;
  try {
    const attempt = await wait_for_a_new_attempt_on_home(world, highest_before, 15_000);
    if (!attempt) {
      return {
        row_in_words,
        passed: false,
        seen_lines: ["Home never showed the story's attempt within 15 seconds.", ...command_output_lines(story)],
      };
    }
    seen_lines.push(`Attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}) is on Home.`);
    /* The same freeze as S1: a stopped registrar answers nothing, so the terminal is certainly
       waiting when the page's stop comes, and the stop ends the run without needing the registrar. */
    seen_lines.push(freeze_the_registrar_by_process_id(world));
    whether_the_registrar_is_frozen = true;

    const sent_at_ms = Date.now();
    const stop_answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/stop_story_run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recording_key: attempt.recording_key }),
    });
    seen_lines.push(
      `POST /workbench/stop_story_run with recording_key ${attempt.recording_key} (what the page's Stop sends) answered ${stop_answer.status} after ${Date.now() - sent_at_ms} ms: ${stop_answer.text.slice(0, 300)}`,
    );

    /* The law's 2 s count from the page's stop, not from after its answer: the stop itself waits a
       second before it writes the ending. */
    const milliseconds_left = MILLISECONDS_A_PAGE_STOPPED_TERMINAL_GETS_TO_EXIT - (Date.now() - sent_at_ms);
    const ending = await story.wait_for_exit(Math.max(0, milliseconds_left));
    const milliseconds_to_exit = Date.now() - sent_at_ms;
    const terminal_output = `${story.stdout_so_far()}\n${story.stderr_so_far()}`;
    const printed_the_page_line = terminal_output.includes("stopped from the page");
    seen_lines.push(
      `The terminal ended ${milliseconds_to_exit} ms after the stop was sent (the law allows ${MILLISECONDS_A_PAGE_STOPPED_TERMINAL_GETS_TO_EXIT} ms): exit code ${ending.exit_code}, timed out ${ending.whether_it_timed_out}; it printed "stopped from the page": ${printed_the_page_line}.`,
      ...command_output_lines(story),
    );

    let watch: RunTabWatch;
    try {
      watch = await watch_the_run_tab_until(
        world,
        attempt.recording_key,
        (look) => run_ended_lines_of(look.latest.lines).length > 0,
        Date.now() + 10_000,
      );
    } catch (error) {
      return {
        row_in_words,
        passed: false,
        seen_lines: [...seen_lines, `The run tab could not be read: ${error instanceof Error ? error.message : String(error)}`],
      };
    }
    const endings = run_ended_lines_of(watch.latest.lines);
    const outcomes = endings.map(outcome_of_a_run_ended_line);
    seen_lines.push(
      `Run tab after ${watch.reads} read(s): state ${JSON.stringify(watch.latest.strip?.state_word ?? null)}; ${endings.length} run ended line(s), outcomes ${JSON.stringify(outcomes)}.`,
    );
    return {
      row_in_words,
      passed:
        printed_the_page_line &&
        !ending.whether_it_timed_out &&
        ending.exit_code === 1 &&
        endings.length === 1 &&
        outcomes[0] === "stopped",
      seen_lines,
    };
  } finally {
    await stop_the_story_command_group_if_alive(story.process_id);
    if (whether_the_registrar_is_frozen) {
      console.log(resume_the_registrar_by_process_id(world));
      /* A moment for the registrar to settle the call it was left in before the next row starts. */
      await sleep_for_milliseconds(500);
    }
  }
}

/* ---------------------------------------------------------------------------------------------
 * S9: Ctrl+C before the attempt opens. A holding proxy keeps the start request in flight until
 * the terminal's stop request has gone through.
 * ------------------------------------------------------------------------------------------- */

type HoldingProxyOnTheLiveCheckPort = {
  port: number;
  the_start_request_arrived: Promise<void>;
  the_stop_request_arrived: Promise<void>;
  close: () => Promise<void>;
};

/**
 * A small HTTP proxy on a live-check port in this process. `POST /workbench/run_component_story`
 * is held for MILLISECONDS_THE_START_REQUEST_IS_HELD_FOR_S9 (and at least until the stop request
 * has arrived); every other request, the stop included, is forwarded to the workbench program at
 * once. So the stop is handled before the attempt opens: the law's case, made exact.
 */
function start_the_holding_proxy_for_the_start_request(options: {
  port: number;
  target_port: number;
}): Promise<HoldingProxyOnTheLiveCheckPort> {
  let say_the_start_arrived: () => void = () => {};
  let say_the_stop_arrived: () => void = () => {};
  const the_start_request_arrived = new Promise<void>((resolve) => {
    say_the_start_arrived = resolve;
  });
  const the_stop_request_arrived = new Promise<void>((resolve) => {
    say_the_stop_arrived = resolve;
  });

  const forward = (request: http.IncomingMessage, response: http.ServerResponse, body: Buffer): void => {
    /* The client may have gone (the story command was stopped): its writes are dropped, never thrown. */
    response.on("error", () => {
      /* the client went away */
    });
    const upstream = http.request(
      {
        hostname: "127.0.0.1",
        port: options.target_port,
        path: request.url,
        method: request.method,
        headers: { ...request.headers, host: `127.0.0.1:${options.target_port}` },
      },
      (upstream_answer) => {
        response.writeHead(upstream_answer.statusCode ?? 502, upstream_answer.headers);
        upstream_answer.pipe(response);
      },
    );
    upstream.on("error", (error: Error) => {
      if (!response.headersSent) {
        response.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      }
      response.end(`The holding proxy could not reach the workbench program: ${error.message}`);
    });
    upstream.end(body);
  };

  const server = http.createServer((request, response) => {
    request.on("error", () => {
      /* the client went away */
    });
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks);
      const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
      if (pathname === "/workbench/stop_story_run") {
        say_the_stop_arrived();
      }
      if (request.method === "POST" && pathname === "/workbench/run_component_story") {
        say_the_start_arrived();
        void (async () => {
          await sleep_for_milliseconds(MILLISECONDS_THE_START_REQUEST_IS_HELD_FOR_S9);
          /* Never hold the start longer than a few more seconds for a stop that never comes. */
          await Promise.race([the_stop_request_arrived, sleep_for_milliseconds(5_000)]);
          forward(request, response, body);
        })();
        return;
      }
      forward(request, response, body);
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, () => {
      resolve({
        port: options.port,
        the_start_request_arrived,
        the_stop_request_arrived,
        close: () =>
          new Promise<void>((close_resolve) => {
            server.close(() => close_resolve());
            server.closeAllConnections();
          }),
      });
    });
  });
}

async function run_row_s9_ctrl_c_before_the_attempt_opens_ends_it_stopped(world: CurlTabWorld): Promise<LiveRowResult> {
  const row_in_words = "S9: Ctrl+C before the attempt opens: the attempt ends as stopped once it opens";
  const seen_lines: string[] = [];
  const highest_before = await highest_attempt_number_on_home(world);
  const proxy = await start_the_holding_proxy_for_the_start_request({
    port: PRIVATE_PORTS.tee_probe.port,
    target_port: PRIVATE_PORTS.workbench_program.port,
  });
  seen_lines.push(
    `Holding proxy listening on the live-check port ${proxy.port}; it holds POST /workbench/run_component_story and forwards every other request at once.`,
  );
  const story = start_the_story_command(proxy.port);
  try {
    const whether_the_start_arrived = await Promise.race([
      proxy.the_start_request_arrived.then(() => true),
      sleep_for_milliseconds(30_000).then(() => false),
    ]);
    seen_lines.push(`The story command's start request reached the proxy: ${whether_the_start_arrived}`);
    if (!whether_the_start_arrived) {
      return {
        row_in_words,
        passed: false,
        seen_lines: [...seen_lines, "The story command never sent its start request, so Ctrl+C could not come after it.", ...command_output_lines(story)],
      };
    }
    await sleep_for_milliseconds(300);
    story.send_interrupt_to_the_whole_group();
    seen_lines.push(`SIGINT sent to the story command's process group ${story.process_id} while the start request was held.`);
    const ending = await story.wait_for_exit(MILLISECONDS_A_STOPPED_STORY_COMMAND_GETS_TO_EXIT);
    seen_lines.push(`The story command ended: exit code ${ending.exit_code}, timed out ${ending.whether_it_timed_out}.`, ...command_output_lines(story));
    const attempt = await wait_for_a_new_attempt_on_home(world, highest_before, 15_000);
    if (!attempt) {
      return {
        row_in_words,
        passed: false,
        seen_lines: [...seen_lines, "Home never showed a new attempt of the story within 15 seconds, so there was no ending to read once it opened."],
      };
    }
    seen_lines.push(`Home shows the new attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}).`);
    const read = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    const endings = run_ended_lines_of(read.lines);
    const outcomes = endings.map(outcome_of_a_run_ended_line);
    seen_lines.push(
      `Run tab: state ${JSON.stringify(read.strip?.state_word ?? null)}; ${endings.length} run ended line(s), outcomes ${JSON.stringify(outcomes)}; ${read.lines.length} stored line(s).`,
    );
    return { row_in_words, passed: endings.length === 1 && outcomes[0] === "stopped", seen_lines };
  } finally {
    await stop_the_story_command_group_if_alive(story.process_id);
    await proxy.close();
  }
}

/* ---------------------------------------------------------------------------------------------
 * The missing-lines row (DL39): the tee probe in front of the real dev log service is armed to
 * omit one middle line of a story batch that holds one program's consecutive line numbers; the
 * real run store, poll and page must count that gap from the run's own lowest and highest stored
 * numbers, name exactly how many lines of the run were not saved, and never read as nothing ran.
 * ------------------------------------------------------------------------------------------- */

/** The page's locked words for missing lines, with the number they name (:279), read from the page. */
function missing_lines_words_in(page_words: string): { count: number; sentence: string } | undefined {
  const match = /(\d+)\s+lines of this run were not saved/.exec(page_words);
  return match ? { count: Number(match[1]), sentence: match[0] } : undefined;
}

/**
 * The number of lines missing by the gaps in each program's numbers (:279): numbers run 1, 2, 3…
 * with no gaps among the lines made, so for each program the highest number minus how many are
 * stored is how many are missing (a dropped first delivery shows as numbers starting above 1).
 * The lines must be the run's whole record, never one poll batch: a batch would count a gap at
 * its own start.
 */
function count_the_number_gaps_in_stored_lines(lines: readonly Record<string, unknown>[]): {
  gaps: number;
  per_program: string[];
} {
  const numbers_by_program = new Map<string, Set<number>>();
  for (const line of lines) {
    const number = Number(line.number);
    if (!Number.isFinite(number)) {
      continue;
    }
    const program = String(line.program ?? "");
    const numbers = numbers_by_program.get(program) ?? new Set<number>();
    numbers.add(number);
    numbers_by_program.set(program, numbers);
  }
  let gaps = 0;
  const per_program: string[] = [];
  for (const [program, numbers] of numbers_by_program) {
    const highest = Math.max(...numbers);
    const lowest = Math.min(...numbers);
    const missing = Math.max(0, highest - lowest + 1 - numbers.size);
    gaps += missing;
    per_program.push(`program ${JSON.stringify(program)}: numbers ${lowest} to ${highest}, ${numbers.size} stored, ${missing} missing`);
  }
  return { gaps, per_program };
}

/**
 * The reachability words the page shows after it applies this poll answer. The page composes the
 * missing-lines sentence (apply_poll_tick_json_to_screen), so the raw answer holds only the
 * number: the answer is applied to a minimal whiteboard document and the words read from it,
 * as memory_full_and_the_unsent_lines.spec.ts reads the page.
 */
function the_pages_reachability_words_after_applying(answer_text: string): string {
  create_empty_whiteboard_client_session();
  const document_stand_in = create_minimal_whiteboard_document();
  apply_poll_tick_json_to_screen(document_stand_in, JSON.parse(answer_text) as PollTickJsonForScreen);
  return document_stand_in.getElementById("whiteboard-reachability")?.textContent ?? "";
}

/** The keys of the poll answer, for a report where the page's words were not found. */
function top_level_keys_of_the_answer(answer_text: string): string {
  try {
    const parsed = JSON.parse(answer_text) as Record<string, unknown>;
    return Object.keys(parsed).join(", ") || "none";
  } catch {
    return "the answer is not JSON";
  }
}

export async function run_row_dl39_missing_lines_are_named(world: TeeProbeWorld): Promise<LiveRowResult> {
  const row_in_words =
    "DL39: when one line of a story's delivery is lost, the page names how many lines of the run were not saved, and never draws an empty screen";
  const seen_lines: string[] = [];
  const highest_before = await highest_attempt_number_on_home(world);
  const armed_answer = await fetch_text_and_status(`http://localhost:${PRIVATE_PORTS.tee_probe.port}/probe/lose_one_line_in_a_consecutive_batch`, {
    method: "POST",
  });
  if (armed_answer.status !== 200) {
    return {
      row_in_words,
      passed: false,
      seen_lines: [`The tee probe could not arm its one-line loss: status ${armed_answer.status} ${armed_answer.text.slice(0, 200)}`],
    };
  }
  const story = start_the_story_command(PRIVATE_PORTS.workbench_program.port);
  try {
    const attempt = await wait_for_a_new_attempt_on_home(world, highest_before, 15_000);
    if (!attempt) {
      return {
        row_in_words,
        passed: false,
        seen_lines: ["Home never showed the story's attempt within 15 seconds, so there was no run to read."],
      };
    }
    seen_lines.push(`Attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}) is on Home; the tee probe will omit one middle line of one consecutive story batch.`);
    const ending = await story.wait_for_exit(MILLISECONDS_BEFORE_A_SHORT_STORY_COMMAND_GIVES_UP);
    seen_lines.push(
      `The story command ended: exit code ${ending.exit_code}, timed out ${ending.whether_it_timed_out}.`,
      ...command_output_lines(story),
    );
    const lost_answer = await fetch_text_and_status(`http://localhost:${PRIVATE_PORTS.tee_probe.port}/probe/lost_line`, {});
    seen_lines.push(`The tee probe's lost-line report: ${lost_answer.text.slice(0, 300)}`);

    /* One read of the whole record from display 0: the gaps are counted over the run, never over
       one poll batch. A failed read is tried again; a successful one is kept as it is. */
    let whole: RunTabAnswer | undefined;
    let last_problem = "";
    for (let tries = 0; tries < 20 && !whole; tries += 1) {
      try {
        whole = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
      } catch (error) {
        last_problem = error instanceof Error ? error.message : String(error);
        await sleep_for_milliseconds(500);
      }
    }
    if (!whole) {
      return {
        row_in_words,
        passed: false,
        seen_lines: [...seen_lines, `The run tab could not be read after 20 tries: ${last_problem}`],
      };
    }
    const gaps = count_the_number_gaps_in_stored_lines(whole.lines);
    const page_words = the_pages_reachability_words_after_applying(whole.raw_answer_text);
    const said = missing_lines_words_in(page_words);
    const box_count = whole.map?.layout.boxes.length ?? 0;
    const strip = whole.strip;
    const whether_the_answer_reads_as_nothing_ran =
      whole.lines.length === 0 || strip === undefined || strip.state_word === "";
    seen_lines.push(
      `The page's reachability words after applying the answer: ${JSON.stringify(page_words)}`,
      `The page's missing-lines words: ${said ? JSON.stringify(said.sentence) : "none found"}`,
      `The answer's top-level keys: ${top_level_keys_of_the_answer(whole.raw_answer_text)}`,
      `The stored numbers: ${gaps.per_program.join("; ") || "no lines"} => ${gaps.gaps} line(s) missing by the gaps.`,
      `Run tab: ${strip ? `strip state ${JSON.stringify(strip.state_word)}, attempt ${strip.attempt_number_for_thing}` : "no strip"}; ${box_count} box(es); ${whole.lines.length} stored line(s); reachability ${JSON.stringify(whole.reachability_message ?? null)}.`,
      `The map has ${box_count} box(es) for ${whole.lines.length} stored line(s).`,
      `The answer reads as nothing ran: ${whether_the_answer_reads_as_nothing_ran}.`,
    );
    const passed =
      gaps.gaps > 0 &&
      said !== undefined &&
      said.count > 0 &&
      said.count === gaps.gaps &&
      !whether_the_answer_reads_as_nothing_ran;
    return { row_in_words, passed, seen_lines };
  } finally {
    await stop_the_story_command_group_if_alive(story.process_id);
  }
}

/* ---------------------------------------------------------------------------------------------
 * S1 only, repeated: one fresh story per repeat, the same measurement as S1, no S10 and no S2.
 * Run it with `--s1-only <repeats>`; the programs are started once and every story is fresh.
 * ------------------------------------------------------------------------------------------- */

type S1RepeatOutcome = {
  passed: boolean;
  made_at_ms: number;
  /** The store's own commit stamp of the line, as a poll first carried it (0 when it has none). */
  stored_at_epoch_ms: number;
  delay_ms: number;
  reads: number;
  seen_lines: string[];
};

/**
 * One S1 measurement: start a fresh story, look for an open call while the registrar runs, freeze
 * that call, read once more, and judge `function_went_in` by its first read. The delay is the
 * storage delay the law bounds - the store's commit stamp of the line minus the moment it was
 * made - never the poll's own latency. S10 and S2 are not part of it: the frozen registrar is
 * resumed and the story command stopped before it returns.
 */
async function run_one_s1_story_and_measure_its_went_in(world: CurlTabWorld): Promise<S1RepeatOutcome> {
  const highest_before = await highest_attempt_number_on_home(world);
  const story = start_the_story_command(PRIVATE_PORTS.workbench_program.port);
  let whether_the_registrar_is_frozen = false;
  try {
    const attempt = await wait_for_a_new_attempt_on_home(world, highest_before, 15_000);
    if (!attempt) {
      return {
        passed: false,
        made_at_ms: 0,
        stored_at_epoch_ms: 0,
        delay_ms: Number.NaN,
        reads: 0,
        seen_lines: ["Home never showed the story's attempt within 15 seconds.", ...command_output_lines(story)],
      };
    }
    const first_seen_line_by_key = new Map<string, Record<string, unknown>>();
    let latest_run_tab_answer = an_empty_run_tab_answer();
    let run_tab_reads = 0;
    let chosen: OpenCall | undefined;
    let third_call_id = "";
    let freeze_line = "";
    const merge_the_run_tab_answer = (answer: RunTabAnswer): void => {
      run_tab_reads += 1;
      latest_run_tab_answer = answer;
      for (const line of answer.lines) {
        const key = line_key(line);
        if (!first_seen_line_by_key.has(key)) {
          first_seen_line_by_key.set(key, line);
        }
      }
    };
    const look_for_an_open_call = (): OpenCall | undefined => {
      const open_now = open_calls_in(latest_run_tab_answer.lines);
      const third_function_line = function_went_in_lines_in_display_order(latest_run_tab_answer.lines)[2];
      third_call_id = String(third_function_line?.call ?? "");
      return open_now.find((call) => call.call_id === third_call_id) ?? open_now[open_now.length - 1];
    };
    const looking_deadline_at_ms = Date.now() + 30_000;
    while (!chosen && Date.now() < looking_deadline_at_ms) {
      try {
        merge_the_run_tab_answer(await poll_the_run_tab_for_one_attempt(world, attempt.recording_key));
      } catch {
        /* the run store may not answer yet; the next look tries again */
      }
      const open_now = look_for_an_open_call();
      if (!open_now) {
        await sleep_for_milliseconds(MILLISECONDS_BETWEEN_RUN_TAB_LOOKS_WHILE_MEASURING_S1);
        continue;
      }
      freeze_line = freeze_the_registrar_by_process_id(world);
      whether_the_registrar_is_frozen = true;
      try {
        merge_the_run_tab_answer(await poll_the_run_tab_for_one_attempt(world, attempt.recording_key));
      } catch {
        /* the run store may not answer; the call is judged on what is stored */
      }
      if (open_calls_in(latest_run_tab_answer.lines).some((call) => call.call_id === open_now.call_id)) {
        chosen = open_now;
      } else {
        resume_the_registrar_by_process_id(world);
        whether_the_registrar_is_frozen = false;
      }
    }
    if (!chosen) {
      return {
        passed: false,
        made_at_ms: 0,
        stored_at_epoch_ms: 0,
        delay_ms: Number.NaN,
        reads: run_tab_reads,
        seen_lines: [`No call stayed open after ${run_tab_reads} run-tab read(s) in 30 seconds.`, ...command_output_lines(story)],
      };
    }
    /* The law bounds the storage delay, so it is the store's own commit stamp of the line
       minus the moment the line was made; the poll only found the line. */
    const first_seen_line = first_seen_line_by_key.get(line_key(chosen.went_in_line));
    const stored_at_epoch_ms = Number(first_seen_line?.stored_at_epoch_ms ?? 0);
    const made_at_ms = Number(chosen.went_in_line.time);
    const whether_the_line_has_a_stamp =
      first_seen_line !== undefined && Number.isFinite(stored_at_epoch_ms) && stored_at_epoch_ms > 0;
    const delay_ms = whether_the_line_has_a_stamp ? stored_at_epoch_ms - made_at_ms : Number.NaN;
    const passed =
      Number.isFinite(delay_ms) &&
      delay_ms >= 0 &&
      delay_ms <= MILLISECONDS_THE_WENT_IN_MUST_BE_STORED_WITHIN &&
      latest_run_tab_answer.strip?.state_word === "running";
    const function_name = function_name_of_call_in_the_map(latest_run_tab_answer.map, chosen.call_id);
    return {
      passed,
      made_at_ms,
      stored_at_epoch_ms,
      delay_ms,
      reads: run_tab_reads,
      seen_lines: [
        `The open function: ${function_name} (call ${chosen.call_id}).`,
        whether_the_line_has_a_stamp
          ? `function_went_in display ${String(chosen.went_in_line.display_line_number ?? "?")}, made at ${made_at_ms}, stored at ${stored_at_epoch_ms}: ${delay_ms} ms after it was made (the law allows ${MILLISECONDS_THE_WENT_IN_MUST_BE_STORED_WITHIN} ms).`
          : `function_went_in display ${String(chosen.went_in_line.display_line_number ?? "?")}, made at ${made_at_ms}: it carries no stored time stamp (a run saved before the store kept one), so this row cannot measure its storage delay rather than guessing it.`,
        `Run strip state ${JSON.stringify(latest_run_tab_answer.strip?.state_word ?? null)}; ${run_tab_reads} run-tab read(s).`,
        freeze_line,
      ],
    };
  } finally {
    await stop_the_story_command_group_if_alive(story.process_id);
    if (whether_the_registrar_is_frozen) {
      console.log(resume_the_registrar_by_process_id(world));
      await sleep_for_milliseconds(500);
    }
  }
}

/** The repeat count from `--s1-only N` (8 when N is missing), or undefined when the script runs all its rows. */
function read_the_s1_only_repeat_count_from_arguments(): number | undefined {
  const index = process.argv.indexOf("--s1-only");
  if (index === -1) {
    return undefined;
  }
  const count = Number(process.argv[index + 1]);
  return Number.isInteger(count) && count > 0 ? count : 8;
}

/** Runs the S1 measurement repeatedly in one world and prints each repeat's numbers and verdict. */
async function run_the_s1_row_repeatedly(repeats: number): Promise<{ code: number; run_folder_absolute: string }> {
  const world = await start_the_three_programs_for_the_curl_tab_rows();
  console.log(`Run folder: ${world.check_folder_absolute}`);
  console.log(`Logs: ${world.logs_folder_absolute}`);
  console.log(
    `Process ids started: workbench program ${world.workbench_program.process_id}, dev log service ${world.dev_log_service.process_id}, registrar process group ${world.registrar.process_id}`,
  );
  const outcomes: S1RepeatOutcome[] = [];
  let error: unknown;
  try {
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      const outcome = await run_one_s1_story_and_measure_its_went_in(world);
      outcomes.push(outcome);
      console.log(
        `\nS1 repeat ${repeat} of ${repeats}: ${outcome.passed ? "PASS" : "FAIL"} made=${outcome.made_at_ms} stored_at=${outcome.stored_at_epoch_ms} delay_ms=${outcome.delay_ms} reads=${outcome.reads}`,
      );
      for (const line of outcome.seen_lines) {
        console.log(`  ${line}`);
      }
      /* A moment between repeats: the stopped story's own work may still be finishing. */
      await sleep_for_milliseconds(2_000);
    }
  } catch (caught) {
    error = caught;
  }
  const groups_to_prove = process_groups_started_by_this_script_that_are_alive();
  const stop_lines = await stop_the_three_programs_by_process_id(world);
  for (const line of stop_lines) {
    console.log(line);
  }
  print_the_ps_proof_for_the_process_groups(groups_to_prove);
  for (const port of [PRIVATE_PORTS.workbench_program.port, PRIVATE_PORTS.dev_log_service.port, PRIVATE_PORTS.registrar_copy.port]) {
    console.log(`Port ${port} answers nothing after the check: ${await whether_nothing_answers_on_port(port)}`);
  }
  if (error) {
    console.log(`\nThe check stopped with an error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
  const failures = outcomes.filter((outcome) => !outcome.passed).length;
  console.log(`\nS1 only: ${outcomes.length - failures} passed, ${failures} failed, of ${repeats} repeat(s).`);
  console.log(`The run folder is kept for its logs: ${world.check_folder_absolute}`);
  return {
    code: !error && outcomes.length === repeats && failures === 0 ? 0 : 1,
    run_folder_absolute: world.check_folder_absolute,
  };
}

/* ---------------------------------------------------------------------------------------------
 * All the rows, in the order the law's situation needs: S1, S10 and S2 on the same stuck run (S2 is
 * the law's Ctrl+C on S1, after ten real minutes), then S3 stopping another one from the page
 * while its terminal waits, then S9 and the missing-lines row.
 * ------------------------------------------------------------------------------------------- */

export async function run_the_s_rows_for_stopping_and_missing_lines(world: CurlTabWorld): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  results.push(...(await run_the_rows_for_a_stuck_story(world)));
  results.push(await run_row_s3_stop_from_the_page_while_the_terminal_waits(world));
  results.push(await run_row_s9_ctrl_c_before_the_attempt_opens_ends_it_stopped(world));
  /* The missing-lines row needs the tee probe in front of the registrar copy so it can omit one
     line of a real delivery; the first world spent port 18790 on S9's holding proxy. Stop it,
     open the tee-probe world on the same private ports, run the row, and remove its folders. */
  for (const line of await stop_the_three_programs_by_process_id(world)) {
    console.log(line);
  }
  const tee_world = await start_the_private_programs_around_a_temporary_registrar_copy({
    whether_to_start_the_registrar_copy: true,
  });
  let missing_lines_row: LiveRowResult | undefined;
  let stopped_by_dl39: string[] = [];
  try {
    const registrar_copy_up = await wait_until_url_answers_with_status(
      `http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`,
      200,
      90_000,
    );
    if (!registrar_copy_up.answered) {
      throw new Error(`The registrar copy for the missing-lines row did not answer /health on port ${PRIVATE_PORTS.registrar_copy.port}: ${registrar_copy_up.last_status_or_error}`);
    }
    console.log(`Tee-probe run folder for DL39: ${tee_world.check_folder_absolute}`);
    missing_lines_row = await run_row_dl39_missing_lines_are_named(tee_world);
  } finally {
    stopped_by_dl39 = await stop_every_program_this_check_started(tee_world);
  }
  for (const line of stopped_by_dl39) {
    console.log(line);
  }
  if (missing_lines_row) {
    missing_lines_row.seen_lines.push(...stopped_by_dl39);
    results.push(missing_lines_row);
  }
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: run_folders_of_this_private_world(tee_world),
    whether_the_run_ended_well: missing_lines_row?.passed === true,
  });
  return results;
}

/* ---------------------------------------------------------------------------------------------
 * Main: only when this file is the one that was started.
 * ------------------------------------------------------------------------------------------- */

/** The ps proof for the process groups this run started: an empty listing is the proof. */
function print_the_ps_proof_for_the_process_groups(group_ids: number[]): void {
  if (group_ids.length === 0) {
    console.log("ps: no process group this run started is tracked as alive.");
    return;
  }
  const listing = spawnSync("ps", ["-o", "pid,pgid,stat,cmd", "-g", group_ids.join(",")], { encoding: "utf8" });
  const rows = (listing.stdout ?? "")
    .split("\n")
    .filter((line) => line.trim() !== "" && !line.trim().startsWith("PID"));
  console.log(
    rows.length === 0
      ? `ps: no process of the process group(s) ${group_ids.join(", ")} this run started is alive.`
      : `ps: STILL ALIVE after the stop:\n${listing.stdout}`,
  );
}

async function run_everything_and_print_it(): Promise<{ code: number; run_folder_absolute: string }> {
  const world = await start_the_three_programs_for_the_curl_tab_rows();
  console.log(`Run folder: ${world.check_folder_absolute}`);
  console.log(
    `Process ids started: workbench program ${world.workbench_program.process_id}, dev log service ${world.dev_log_service.process_id}, registrar process group ${world.registrar.process_id}`,
  );
  let results: LiveRowResult[] = [];
  let error: unknown;
  try {
    results = await run_the_s_rows_for_stopping_and_missing_lines(world);
  } catch (caught) {
    error = caught;
  }
  /* The groups alive right now, before the stops forget them, so the ps proof names the real ones. */
  const groups_to_prove = process_groups_started_by_this_script_that_are_alive();
  const stop_lines = await stop_the_three_programs_by_process_id(world);
  for (const line of stop_lines) {
    console.log(line);
  }
  print_the_ps_proof_for_the_process_groups(groups_to_prove);
  for (const port of [PRIVATE_PORTS.workbench_program.port, PRIVATE_PORTS.dev_log_service.port, PRIVATE_PORTS.registrar_copy.port]) {
    console.log(`Port ${port} answers nothing after the check: ${await whether_nothing_answers_on_port(port)}`);
  }
  for (const row of results) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  if (error) {
    console.log(`\nThe check stopped with an error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
  return {
    code: !error && results.length > 0 && results.every((row) => row.passed) ? 0 : 1,
    run_folder_absolute: world.check_folder_absolute,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s1_only_repeats = read_the_s1_only_repeat_count_from_arguments();
  if (s1_only_repeats !== undefined) {
    const run = await run_the_s1_row_repeatedly(s1_only_repeats);
    // The exit proof may have found a surviving process group; then the run fails whatever the repeats said.
    const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
    process.exit(final_code);
  }
  const run = await run_everything_and_print_it();
  // The exit proof may have found a surviving process group; then the run fails whatever the rows said.
  const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [run.run_folder_absolute],
    whether_the_run_ended_well: final_code === 0,
  });
  process.exit(final_code);
}
