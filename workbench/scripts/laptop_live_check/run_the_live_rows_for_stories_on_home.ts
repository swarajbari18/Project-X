/**
 * Live rows for stories on Home: the 10.3 live run.
 *
 * It reuses the world of run_the_live_rows_for_the_curl_tab.ts: the three real programs on the
 * live-check ports, each with its own --persist-to folder and WRANGLER_REGISTRY_PATH. On a fresh
 * storage folder it runs, in this order:
 *
 *   LW12  Before any story has run, Home has no row whose thing name is the story id.
 *   LW10  `npm run registrar-story -- --workbench-port <port>` twice: both exit 0, Home holds one
 *         row for the story with attempts 1, 2, 3 and 4 and four recording keys. Story attempts
 *         1 and 3 are finished, each map holds handle_registrar_watched_request,
 *         accept_situation_write, one function of each of write_checks, situation_save and
 *         save_path_freshness, and the step that stores the owed notice and sets the alarm; each
 *         story attempt's alarm line opens its alarm kept run (attempts 2 and 4). Each alarm kept
 *         run holds the notice_delivery functions, its `run ended` joins to story attempt 1 or 3,
 *         its strip says `set by attempt 1` or `set by attempt 3`, and its Home tile reads
 *         `alarm run of attempt 1` (attempt 2, small tile) or `alarm run of attempt 3` (attempt 4,
 *         large latest tile); story attempt tiles 1 and 3 carry no alarm-run marker.
 *   LW11  For each of the four attempts, the line with the highest display_line_number is
 *         `run ended`.
 *   the merged-call count: every one of the four attempts has function_went_in lines and no
 *         call id holds two function_went_in lines.
 *   LW13  With the registrar stopped, `npm run registrar-story` exits 1 and the attempt ends as
 *         error whose message names `npm run registrar-on-laptop`. The registrar is then started
 *         again on the same port, persist folder and registry, so the rows after it have one.
 *   10.3-run-again  Run again on the story's Home row (POST /workbench/run_again) starts a new
 *         attempt with a new recording key, running when Home first shows it.
 *   10.3-seed-runs-end  The seed route makes attempt 1 of each seed story: each shows its ending
 *         (finished, never running), and each stored run's last line is `run ended` with outcome
 *         `finished`, so the starter was never given `stopped`.
 *   10.3-story-keeps-every-call  For every story attempt that recorded calls: each crossing into
 *         another program hangs under a watched call open at that moment (never under call 0,
 *         except the call that starts the story), no two calls share a call id, and the map's
 *         boxes cover the call ids in the store exactly once.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_stories_on_home.ts
 *
 * Every program it starts is stopped by process id, and the exit proof prints the ps line.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { RunMapBox } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type {
  HomeRowForPage,
  HomeScreenSlice,
  HomeTileForPage,
  RunMapLayoutSlice,
  RunStripScreenSlice,
} from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { HomeRowFilterOnWhiteboard } from "../../workbench_program/home_day_line_for_poll_and_home_screen";
import {
  create_empty_whiteboard_client_session,
  set_home_row_filter_on_whiteboard_session,
  set_shown_calendar_day_on_whiteboard_session,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  home_screen_html,
  render_home_rows_from_tick_payload,
} from "../../whiteboard/render_home_rows_from_tick_payload";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import { list_function_names_declared_in_registrar_folder } from "./rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl";
import {
  poll_the_workbench_program_with_no_tab_open,
  start_one_npm_script_program_in_its_own_process_group,
  start_the_three_programs_for_the_curl_tab_rows,
  stop_the_three_programs_by_process_id,
  whether_nothing_answers_on_port,
  type CurlTabWorld,
  type RunningNpmScriptProgram,
} from "./run_the_live_rows_for_the_curl_tab";
import {
  fetch_text_and_status,
  sleep_for_milliseconds,
  wait_for_something_to_appear,
  type LiveRowResult,
} from "./small_helpers_for_live_rows";
import {
  exit_code_for_a_run_that_may_have_left_a_process,
  PRIVATE_PORTS,
  wait_until_url_answers_with_status,
} from "./start_and_stop_wrangler_programs_on_private_ports";
import { REPOSITORY_ROOT_ABSOLUTE } from "./start_the_private_programs_around_a_temporary_registrar_copy";

/** The default story id: the Bloom write story that checks, saves, checks freshness and starts delivery. */
const BLOOM_WRITE_STORY_ID = "bloom_write_story_checks_save_freshness_then_starts_delivery";

/** LW10: the map of each attempt must hold these functions by name. */
const FUNCTIONS_THE_MAP_MUST_HOLD = [
  "handle_registrar_watched_request",
  "accept_situation_write",
  // The step that stores the owed notice and sets the alarm, as the registrar's code names it.
  "build_and_write_pending_notice_rows",
  "arm_retry_alarm",
] as const;

/** LW10: at least one function declared in each of these registrar folders must be in the map. */
const FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION = ["write_checks", "situation_save", "save_path_freshness"] as const;

/** LW10: the alarm's joined run must hold the functions of this folder. */
const THE_ALARM_RUN_FOLDER = "notice_delivery" as const;

/** One story run gets this long before its process group is stopped and the row fails. */
const MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP = 120_000;

/* ---------------------------------------------------------------------------------------------
 * Reading Home and one attempt's run tab through the workbench program's poll.
 * ------------------------------------------------------------------------------------------- */

type AttemptOnHome = {
  attempt_number_for_thing: number;
  recording_key: string;
};

type HomeAnswer = {
  rows: HomeRowForPage[];
  slice: HomeScreenSlice;
  reachability_message: string | undefined;
};

/**
 * Home's rows, from a poll with no tab open. A missing home_screen_slice is an error, never an
 * empty Home: an answer that did not build the screen cannot say "no row".
 */
async function poll_home(world: CurlTabWorld): Promise<HomeAnswer> {
  const answer = await poll_the_workbench_program_with_no_tab_open(world, {});
  const home = answer.raw_answer.home_screen_slice as HomeScreenSlice | undefined;
  if (!home) {
    throw new Error("The Home poll answer has no home_screen_slice.");
  }
  const reachability = answer.raw_answer.reachability as
    | { reachability_message_for_page?: string }
    | undefined;
  return {
    rows: home.rows,
    slice: home,
    reachability_message: reachability?.reachability_message_for_page,
  };
}

/** Every attempt tile the row shows: the latest one, then the older small ones. */
function home_tiles_of_row(row: HomeRowForPage): HomeTileForPage[] {
  return [...(row.latest_tile ? [row.latest_tile] : []), ...row.small_tiles];
}

/** Runtime-safe read of the alarm-run marker field while the product may not carry it. */
function alarm_run_of_attempt_number_of_tile(tile: HomeTileForPage): number | null {
  return (
    (tile as HomeTileForPage & { alarm_run_of_attempt_number?: number | null })
      .alarm_run_of_attempt_number ?? null
  );
}

/** True when the poll's tile carries the alarm-run marker field itself, even as null. */
function whether_tile_carries_alarm_run_of_attempt_number_field(
  tile: HomeTileForPage,
): boolean {
  return Object.prototype.hasOwnProperty.call(tile, "alarm_run_of_attempt_number");
}

/** The HTML segment of one drawn Home tile, found by its data-key attribute. */
function html_of_one_home_tile(html: string, recording_key: string): string {
  const marker = `data-key="tile-${recording_key}"`;
  const at = html.indexOf(marker);
  if (at === -1) {
    return "";
  }
  const element_start = html.lastIndexOf("<div", at);
  const element_end = html.indexOf("</div>", at);
  if (element_start === -1 || element_end === -1) {
    return "";
  }
  return html.slice(element_start, element_end + "</div>".length);
}

/**
 * Draw one Home answer's slice through the real renderer and minimal DOM, as the gate rows'
 * `draw_home_html` does, and return the whole Home screen HTML.
 */
function draw_home_html_from_slice(slice: HomeScreenSlice): string {
  const active_filter = slice.filter_choices.find((choice) => choice.whether_on)?.filter_key;
  const which_home_row_filter_is_on: HomeRowFilterOnWhiteboard =
    active_filter === "all_stories" || active_filter === "other_tests"
      ? active_filter
      : "what_ran_this_day";
  create_empty_whiteboard_client_session();
  set_shown_calendar_day_on_whiteboard_session(slice.shown_day_key);
  set_home_row_filter_on_whiteboard_session(which_home_row_filter_is_on);
  const document_stand_in = create_minimal_whiteboard_document();
  render_home_rows_from_tick_payload(document_stand_in, slice);
  return home_screen_html();
}

type RunTabAnswer = {
  strip: RunStripScreenSlice | undefined;
  map: RunMapLayoutSlice | undefined;
  /** The stored lines from display number 0, in display order (the poll sorts them). */
  lines: Record<string, unknown>[];
  reachability_message: string | undefined;
  /** How many lines of this run were not saved, as the run store counted them. */
  how_many_lines_of_the_run_were_not_saved: number | null;
};

/** One poll with the run tab open on one kept attempt, reading its whole record from display number 0. */
async function poll_the_run_tab_for_one_attempt(
  world: CurlTabWorld,
  recording_key: string,
): Promise<RunTabAnswer> {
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
    how_many_lines_of_the_run_were_not_saved?: number;
  };
  return {
    strip: parsed.run_strip_screen_slice,
    map: parsed.run_map_layout_slice,
    lines: parsed.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? [],
    reachability_message: parsed.reachability?.reachability_message_for_page,
    how_many_lines_of_the_run_were_not_saved:
      typeof parsed.how_many_lines_of_the_run_were_not_saved === "number"
        ? parsed.how_many_lines_of_the_run_were_not_saved
        : null,
  };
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

/**
 * A box shows a function by its function_name (card_full_name is accepted only when it is exactly
 * the name, never a path that happens to contain it).
 */
function box_shows_the_function(box: RunMapBox, function_name: string): boolean {
  return box.function_name === function_name || box.card_full_name === function_name;
}

/**
 * A box belongs to a registrar folder when it holds one of the functions that folder's files
 * declare, or when the folder path is in the card's full name or where words. `part` is not used:
 * it names the component (such as situation_registrar), not a folder.
 */
function box_shows_a_function_of_folder(
  box: RunMapBox,
  folder: string,
  function_names_declared_in_the_folder: string[],
): boolean {
  return (
    function_names_declared_in_the_folder.includes(box.function_name) ||
    box.card_full_name.includes(`${folder}/`) ||
    box.card_where_words.includes(`${folder}/`)
  );
}

/* ---------------------------------------------------------------------------------------------
 * Running the story from the terminal: `npm run registrar-story -- --workbench-port <port>`.
 * ------------------------------------------------------------------------------------------- */

type StoryRunFromTheTerminal = {
  command_in_words: string;
  exit_code: number | null;
  whether_it_timed_out: boolean;
  stdout: string;
  stderr: string;
};

/**
 * Runs the story command once from the repository root and waits for it to exit, at most
 * MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP. It runs in its own process group, so giving up stops
 * npm and everything below it.
 */
async function run_the_story_command_once(workbench_port: number): Promise<StoryRunFromTheTerminal> {
  const command_in_words = `npm run registrar-story -- --workbench-port ${workbench_port}`;
  const child = spawn("npm", ["run", "registrar-story", "--", "--workbench-port", String(workbench_port)], {
    cwd: REPOSITORY_ROOT_ABSOLUTE,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const stdout_chunks: Buffer[] = [];
  const stderr_chunks: Buffer[] = [];
  child.stdout?.on("data", (chunk: Buffer) => stdout_chunks.push(chunk));
  child.stderr?.on("data", (chunk: Buffer) => stderr_chunks.push(chunk));
  const ending = await new Promise<{ exit_code: number | null; whether_it_timed_out: boolean }>((resolve) => {
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const settle = (value: { exit_code: number | null; whether_it_timed_out: boolean }): void => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      resolve(value);
    };
    timer = setTimeout(async () => {
      if (child.pid !== undefined) {
        try {
          process.kill(-child.pid, "SIGINT");
        } catch {
          /* it ended between the check and the signal */
        }
        await sleep_for_milliseconds(2_000);
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          /* it ended between the check and the signal */
        }
      }
      settle({ exit_code: null, whether_it_timed_out: true });
    }, MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP);
    child.once("close", (code) => settle({ exit_code: code, whether_it_timed_out: false }));
    child.once("error", () => settle({ exit_code: null, whether_it_timed_out: false }));
  });
  return {
    command_in_words,
    exit_code: ending.exit_code,
    whether_it_timed_out: ending.whether_it_timed_out,
    stdout: Buffer.concat(stdout_chunks).toString("utf8"),
    stderr: Buffer.concat(stderr_chunks).toString("utf8"),
  };
}

/* ---------------------------------------------------------------------------------------------
 * LW12: before any story has run, Home has no row for the story.
 * ------------------------------------------------------------------------------------------- */

async function run_row_lw12_home_has_no_story_row_before_any_story_ran(world: CurlTabWorld): Promise<LiveRowResult> {
  const home = await poll_home(world);
  const thing_names = home.rows.map((row) => row.thing_name);
  const story_rows = home.rows.filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID);
  return {
    row_in_words: `LW12: before any story has run, Home has no row whose thing name is ${BLOOM_WRITE_STORY_ID}`,
    passed: story_rows.length === 0,
    seen_lines: [
      `Home has ${home.rows.length} row(s); thing names: ${thing_names.join(", ") || "none"}; rows for the story: ${story_rows.length}`,
      ...(home.reachability_message ? [`Reachability: ${home.reachability_message}`] : []),
    ],
  };
}

/* ---------------------------------------------------------------------------------------------
 * LW10: run the story twice; Home holds one row with attempts 1, 2, 3 and 4 and four keys.
 * ------------------------------------------------------------------------------------------- */

async function run_row_lw10_running_the_story_twice_gives_one_home_row_with_attempts_one_two_three_and_four(
  world: CurlTabWorld,
): Promise<{ row: LiveRowResult; attempts: AttemptOnHome[] }> {
  const seen_lines: string[] = [];
  let both_runs_exited_zero = true;

  const run_once_and_wait_for_its_story_attempt_and_alarm_kept_run = async (
    expected_story_attempt_number: number,
    expected_alarm_attempt_number: number,
  ): Promise<void> => {
    const run = await run_the_story_command_once(PRIVATE_PORTS.workbench_program.port);
    if (run.exit_code !== 0 || run.whether_it_timed_out) {
      both_runs_exited_zero = false;
    }
    seen_lines.push(
      `${run.command_in_words}: exit code ${run.exit_code}, timed out ${run.whether_it_timed_out}`,
      `stdout:\n${run.stdout.trimEnd() || "(empty)"}`,
      `stderr:\n${run.stderr.trimEnd() || "(empty)"}`,
    );
    let last_problem = "";
    const found = await wait_for_something_to_appear(async () => {
      try {
        const home = await poll_home(world);
        const story_rows = home.rows.filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID);
        const tiles = story_rows.flatMap(home_tiles_of_row);
        const story_tile = tiles.find((tile) => tile.attempt_number_for_thing === expected_story_attempt_number);
        const alarm_tile = tiles.find((tile) => tile.attempt_number_for_thing === expected_alarm_attempt_number);
        if (!story_tile || !alarm_tile) {
          return undefined;
        }
        const story_read = await poll_the_run_tab_for_one_attempt(world, story_tile.recording_key);
        const alarm_line = (story_read.strip?.late_alarm_lines ?? [])[0];
        if (alarm_line?.alarm_recording_key !== alarm_tile.recording_key) {
          return undefined;
        }
        const alarm_read = await poll_the_run_tab_for_one_attempt(world, alarm_tile.recording_key);
        const ending = alarm_read.lines.find((line) => String(line.moment ?? "") === "run ended");
        const join = ending ? data_of_line(ending) : null;
        if (String(join?.joined_to_recording_key ?? "") !== story_tile.recording_key) {
          return undefined;
        }
        if (Number(join?.joined_to_attempt_number ?? 0) !== expected_story_attempt_number) {
          return undefined;
        }
        return { story_tile, alarm_tile, row_count: story_rows.length };
      } catch (error) {
        last_problem = error instanceof Error ? error.message : String(error);
        return undefined;
      }
    });
    if (!found) {
      seen_lines.push(
        `Home never showed story attempt ${expected_story_attempt_number} of ${BLOOM_WRITE_STORY_ID} and its joined alarm kept run attempt ${expected_alarm_attempt_number} within 10 seconds${last_problem ? `; last poll problem: ${last_problem}` : ""}.`,
      );
      return;
    }
    seen_lines.push(
      `Home showed story attempt ${expected_story_attempt_number}: recording key ${found.story_tile.recording_key}, running ${found.story_tile.whether_running}, ending word ${JSON.stringify(found.story_tile.outcome_word)}; its alarm kept run attempt ${expected_alarm_attempt_number}: recording key ${found.alarm_tile.recording_key}, joined to story attempt ${expected_story_attempt_number}, in ${found.row_count} row(s) for the story.`,
    );
  };

  await run_once_and_wait_for_its_story_attempt_and_alarm_kept_run(1, 2);
  await run_once_and_wait_for_its_story_attempt_and_alarm_kept_run(3, 4);

  const home = await poll_home(world);
  const story_rows = home.rows.filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID);
  const tiles = story_rows.flatMap(home_tiles_of_row);
  const attempts = tiles
    .map((tile) => ({
      attempt_number_for_thing: tile.attempt_number_for_thing,
      recording_key: tile.recording_key,
    }))
    .sort((left, right) => left.attempt_number_for_thing - right.attempt_number_for_thing);
  const attempt_numbers = attempts.map((attempt) => attempt.attempt_number_for_thing);
  const recording_keys = [...new Set(tiles.map((tile) => tile.recording_key))];
  seen_lines.push(
    `Home now has ${story_rows.length} row(s) for ${BLOOM_WRITE_STORY_ID}; attempts [${attempt_numbers.join(", ")}]; ${recording_keys.length} different recording key(s): ${recording_keys.join(", ") || "none"}`,
  );
  return {
    row: {
      row_in_words:
        "LW10: running the Bloom story twice exits 0 both times, and Home holds one row for the story with attempts 1, 2, 3 and 4 and four different recording keys",
      passed:
        both_runs_exited_zero &&
        story_rows.length === 1 &&
        attempt_numbers.join(",") === "1,2,3,4" &&
        recording_keys.length === 4,
      seen_lines,
    },
    attempts,
  };
}

/* ---------------------------------------------------------------------------------------------
 * LW10, one attempt: the map holds the LW5 functions, and the attempt is finished.
 * ------------------------------------------------------------------------------------------- */

async function run_row_lw10_one_attempt_draws_the_registrar_functions_and_is_finished(
  world: CurlTabWorld,
  attempt: AttemptOnHome,
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const read = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
  const boxes = read.map?.layout.boxes ?? [];
  const names_by_folder = Object.fromEntries(
    FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION.map((folder) => [folder, list_function_names_declared_in_registrar_folder(folder)]),
  );

  const missing: string[] = [];
  for (const required of FUNCTIONS_THE_MAP_MUST_HOLD) {
    if (!boxes.some((box) => box_shows_the_function(box, required))) {
      missing.push(required);
    }
  }
  for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
    if (!boxes.some((box) => box_shows_a_function_of_folder(box, folder, names_by_folder[folder]!))) {
      missing.push(`(any function of ${folder}/)`);
    }
  }

  seen_lines.push(
    `Run strip: key ${read.strip?.recording_key ?? "none"}; attempt ${read.strip?.attempt_number_for_thing ?? "none"}; state ${read.strip?.state_word ?? "none"}; map live ${String(read.map?.whether_run_is_live)}; ${boxes.length} box(es)`,
    `Boxes (function_name [part]): ${boxes.map((box) => `${box.function_name} [${box.part}]`).join(", ") || "none"}`,
  );
  for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
    seen_lines.push(`Functions declared in ${folder}/ (read from the original sources): ${names_by_folder[folder]!.length}`);
  }
  if (missing.length > 0) {
    seen_lines.push(`Not in the map within this answer: ${missing.join(", ")}`);
  }

  const run_ended_lines = read.lines.filter((line) => String(line.moment ?? "") === "run ended");
  const data_outcomes = run_ended_lines.map((line) => {
    const data = data_of_line(line);
    return data && "outcome" in data ? String(data.outcome) : "no data.outcome";
  });
  seen_lines.push(
    `Run ended line(s): ${
      run_ended_lines
        .map((line, index) => `display ${String(line.display_line_number ?? "?")}, data.outcome ${data_outcomes[index]}, row.outcome ${String(line.outcome ?? "null")}`)
        .join(" | ") || "none"
    }`,
  );

  let last_problem = "";
  const tile = await wait_for_something_to_appear(async () => {
    try {
      const home = await poll_home(world);
      const found = home.rows.flatMap(home_tiles_of_row).find((t) => t.recording_key === attempt.recording_key);
      return found && !found.whether_running ? found : undefined;
    } catch (error) {
      last_problem = error instanceof Error ? error.message : String(error);
      return undefined;
    }
  });
  seen_lines.push(
    tile
      ? `Home tile for ${attempt.recording_key}: not running, ending word ${JSON.stringify(tile.outcome_word)}`
      : `Home never showed ${attempt.recording_key} as not running within 10 seconds${last_problem ? `; last poll problem: ${last_problem}` : ""}.`,
  );

  /* LW10: the alarm the attempt set rings afterwards in its own kept run. The product's route to
     that run is the alarm line on the finished attempt's strip; the join fields are on the alarm
     run's `run ended`. Its Home tile and the story attempt's Home tile are read from Home. */
  const alarm_line = await wait_for_something_to_appear(async () => {
    const fresh = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    return (fresh.strip?.late_alarm_lines ?? [])[0];
  });
  let alarm_run_holds_notice_delivery = false;
  let alarm_join_names_the_attempt = false;
  let alarm_strip_says_set_by_the_attempt = false;
  let alarm_home_tile_reads_the_alarm_run = false;
  let story_home_tile_reads_no_alarm_run = false;
  let home_row_has_the_alarm_and_story_tiles_in_their_places = false;
  if (alarm_line === undefined) {
    seen_lines.push(
      `The alarm line never appeared on the strip of ${attempt.recording_key} within 10 seconds, so the alarm's joined run was not read.`,
    );
  } else {
    seen_lines.push(`Alarm line on ${attempt.recording_key}: ${JSON.stringify(alarm_line.words)}; it opens ${alarm_line.alarm_recording_key}`);
    let alarm_read: RunTabAnswer | undefined;
    const alarm_ending = await wait_for_something_to_appear(async () => {
      const one = await poll_the_run_tab_for_one_attempt(world, alarm_line.alarm_recording_key);
      const ending = one.lines.find((line) => String(line.moment ?? "") === "run ended");
      if (ending === undefined) {
        return undefined;
      }
      alarm_read = one;
      return ending;
    });
    const notice_delivery_names = list_function_names_declared_in_registrar_folder(THE_ALARM_RUN_FOLDER);
    const notice_delivery_shown = [
      ...new Set(
        (alarm_read?.map?.layout.boxes ?? [])
          .filter((box) => box_shows_a_function_of_folder(box, THE_ALARM_RUN_FOLDER, notice_delivery_names))
          .map((box) => box.function_name),
      ),
    ];
    alarm_run_holds_notice_delivery = notice_delivery_shown.length > 0;
    const join = alarm_ending === undefined ? null : data_of_line(alarm_ending);
    alarm_join_names_the_attempt =
      String(join?.joined_to_recording_key ?? "") === attempt.recording_key &&
      Number(join?.joined_to_attempt_number ?? 0) === attempt.attempt_number_for_thing;
    const expected_set_by_words = `set by attempt ${attempt.attempt_number_for_thing}`;
    const alarm_set_by_words = alarm_read?.strip?.set_by_words ?? null;
    alarm_strip_says_set_by_the_attempt =
      alarm_ending !== undefined && alarm_set_by_words === expected_set_by_words;
    seen_lines.push(
      alarm_ending === undefined
        ? `The alarm's kept run ${alarm_line.alarm_recording_key} never showed a run ended line within 10 seconds.`
        : `The alarm's kept run ${alarm_line.alarm_recording_key} ended; its map shows from ${THE_ALARM_RUN_FOLDER}/: ${notice_delivery_shown.join(", ") || "none"}; its run ended joins to ${JSON.stringify(join?.joined_to_recording_key)} as attempt ${JSON.stringify(join?.joined_to_attempt_number)}; its strip says ${JSON.stringify(alarm_set_by_words)}`,
    );

    const home = await poll_home(world);
    const story_row = home.rows.find((row) => row.thing_name === BLOOM_WRITE_STORY_ID);
    const home_tiles = story_row ? home_tiles_of_row(story_row) : [];
    const story_tile = home_tiles.find((candidate) => candidate.recording_key === attempt.recording_key);
    const alarm_tile = home_tiles.find((candidate) => candidate.recording_key === alarm_line.alarm_recording_key);
    const drawn_home_html = draw_home_html_from_slice(home.slice);
    const expected_alarm_run_words = `alarm run of attempt ${attempt.attempt_number_for_thing}`;
    const expected_alarm_attempt_number = attempt.attempt_number_for_thing + 1;
    const story_tile_html = story_tile ? html_of_one_home_tile(drawn_home_html, story_tile.recording_key) : "";
    const alarm_tile_html = alarm_tile ? html_of_one_home_tile(drawn_home_html, alarm_tile.recording_key) : "";
    const story_tile_field = story_tile ? alarm_run_of_attempt_number_of_tile(story_tile) : null;
    const alarm_tile_field = alarm_tile ? alarm_run_of_attempt_number_of_tile(alarm_tile) : null;
    const story_tile_field_present = story_tile
      ? whether_tile_carries_alarm_run_of_attempt_number_field(story_tile)
      : false;
    const alarm_tile_field_present = alarm_tile
      ? whether_tile_carries_alarm_run_of_attempt_number_field(alarm_tile)
      : false;
    const alarm_tile_is_latest =
      alarm_tile !== undefined && story_row?.latest_tile?.recording_key === alarm_tile.recording_key;
    const alarm_tile_is_small =
      alarm_tile !== undefined &&
      story_row !== undefined &&
      story_row.small_tiles.some((candidate) => candidate.recording_key === alarm_tile.recording_key);
    const story_tile_is_small =
      story_tile !== undefined &&
      story_row !== undefined &&
      story_row.small_tiles.some((candidate) => candidate.recording_key === story_tile.recording_key);
    const expected_alarm_tile_is_large = expected_alarm_attempt_number === 4;
    home_row_has_the_alarm_and_story_tiles_in_their_places =
      story_tile !== undefined &&
      alarm_tile !== undefined &&
      story_tile.attempt_number_for_thing === attempt.attempt_number_for_thing &&
      alarm_tile.attempt_number_for_thing === expected_alarm_attempt_number &&
      story_tile_is_small &&
      (expected_alarm_tile_is_large
        ? alarm_tile_is_latest
        : alarm_tile_is_small && !alarm_tile_is_latest);
    alarm_home_tile_reads_the_alarm_run =
      alarm_tile !== undefined &&
      alarm_tile_field_present &&
      alarm_tile_field === attempt.attempt_number_for_thing &&
      alarm_tile_html.includes(expected_alarm_run_words);
    story_home_tile_reads_no_alarm_run =
      story_tile !== undefined &&
      story_tile_field_present &&
      story_tile_field === null &&
      !story_tile_html.includes("alarm run of attempt");
    seen_lines.push(
      `Home tile for story attempt ${attempt.attempt_number_for_thing} (${story_tile?.recording_key ?? attempt.recording_key}): field present ${story_tile_field_present}, alarm_run_of_attempt_number ${JSON.stringify(story_tile_field)}, large tile ${story_row?.latest_tile?.recording_key === story_tile?.recording_key}, marker words present ${story_tile_html.includes("alarm run of attempt")}`,
      `Home tile for alarm kept run attempt ${expected_alarm_attempt_number} (${alarm_tile?.recording_key ?? alarm_line.alarm_recording_key}): field present ${alarm_tile_field_present}, alarm_run_of_attempt_number ${JSON.stringify(alarm_tile_field)}, large tile ${alarm_tile_is_latest}, small tile ${alarm_tile_is_small}, marker words present ${alarm_tile_html.includes(expected_alarm_run_words)}; required marker words ${JSON.stringify(expected_alarm_run_words)}`,
    );
  }

  return {
    row_in_words: `LW10 story attempt ${attempt.attempt_number_for_thing}: the map holds handle_registrar_watched_request, accept_situation_write, one function of each of write_checks, situation_save and save_path_freshness; the attempt is finished; its alarm kept run holds the notice_delivery functions, joins to this attempt, says set by attempt ${attempt.attempt_number_for_thing}, and its Home tile reads alarm run of attempt ${attempt.attempt_number_for_thing}`,
    passed:
      missing.length === 0 &&
      tile !== undefined &&
      tile.outcome_word === null &&
      run_ended_lines.length > 0 &&
      data_outcomes.every((outcome) => outcome === "finished") &&
      alarm_run_holds_notice_delivery &&
      alarm_join_names_the_attempt &&
      alarm_strip_says_set_by_the_attempt &&
      home_row_has_the_alarm_and_story_tiles_in_their_places &&
      alarm_home_tile_reads_the_alarm_run &&
      story_home_tile_reads_no_alarm_run,
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * LW11: for each attempt, the line with the highest display line number is `run ended`.
 * ------------------------------------------------------------------------------------------- */

async function run_row_lw11_the_highest_display_line_of_one_attempt_is_run_ended(
  world: CurlTabWorld,
  attempt: AttemptOnHome,
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const read = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
  const in_display_order = [...read.lines].sort(
    (left, right) => Number(left.display_line_number ?? 0) - Number(right.display_line_number ?? 0),
  );
  const highest =
    in_display_order.length === 0 ? undefined : Number(in_display_order[in_display_order.length - 1]!.display_line_number ?? 0);
  const lines_at_the_highest = in_display_order.filter((line) => Number(line.display_line_number ?? 0) === highest);
  const moments_at_the_highest = lines_at_the_highest.map((line) => String(line.moment ?? ""));
  seen_lines.push(
    `${in_display_order.length} line(s) read from display number 0; the highest display line number is ${highest ?? "none"}; its moment(s): ${moments_at_the_highest.join(", ") || "none"}`,
    `Last three in display order: ${
      in_display_order
        .slice(-3)
        .map((line) => `${String(line.display_line_number ?? "?")} ${String(line.moment ?? "")}`)
        .join(" | ") || "none"
    }`,
  );
  return {
    row_in_words: `LW11 attempt ${attempt.attempt_number_for_thing}: the line with the highest display line number is run ended`,
    passed: moments_at_the_highest.length > 0 && moments_at_the_highest.every((moment) => moment === "run ended"),
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * 10.7-no-false-missing-lines: a later story attempt in the same alive worker continues the
 * program's numbering, and the page must say 0 lines were not saved.
 * ------------------------------------------------------------------------------------------- */

async function run_row_no_false_missing_lines_warning(
  world: CurlTabWorld,
  attempts: AttemptOnHome[],
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const story_attempts = attempts.filter(
    (attempt) => attempt.attempt_number_for_thing === 1 || attempt.attempt_number_for_thing === 3,
  );
  let passed = story_attempts.length === 2;
  for (const attempt of story_attempts) {
    const read = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    seen_lines.push(
      `Story attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}): ${read.lines.length} stored line(s); how_many_lines_of_the_run_were_not_saved = ${String(read.how_many_lines_of_the_run_were_not_saved)}`,
    );
    if (read.how_many_lines_of_the_run_were_not_saved !== 0) {
      passed = false;
    }
  }
  return {
    row_in_words:
      "10.7-no-false-missing-lines: two consecutive story attempts in the same alive worker both report 0 lines not saved, never the other run's numbering",
    passed,
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * The merged-call count: no call id holds two function_went_in lines.
 * ------------------------------------------------------------------------------------------- */

async function run_row_the_merged_call_count_is_zero(
  world: CurlTabWorld,
  attempts: AttemptOnHome[],
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  let passed = attempts.length === 4;
  if (attempts.length !== 4) {
    seen_lines.push(
      `Only ${attempts.length} attempt(s) of the story (story and alarm kept runs) were on Home; the count is read for what exists and the row fails.`,
    );
  }
  for (const attempt of attempts) {
    const read = await poll_the_run_tab_for_one_attempt(world, attempt.recording_key);
    const went_in_lines = read.lines.filter((line) => String(line.moment ?? "") === "function_went_in");
    const count_by_call = new Map<string, number>();
    for (const line of went_in_lines) {
      const call = String(line.call ?? "");
      count_by_call.set(call, (count_by_call.get(call) ?? 0) + 1);
    }
    const calls_with_more_than_one = [...count_by_call].filter(([, count]) => count > 1);
    seen_lines.push(
      `Attempt ${attempt.attempt_number_for_thing} (${attempt.recording_key}): ${went_in_lines.length} function_went_in line(s); ${count_by_call.size} different call id(s); call ids with more than one: ${
        calls_with_more_than_one.length === 0
          ? "none"
          : calls_with_more_than_one.map(([call, count]) => `${call} (${count})`).join(", ")
      }`,
    );
    if (went_in_lines.length === 0 || calls_with_more_than_one.length > 0) {
      passed = false;
    }
  }
  return {
    row_in_words:
      "The merged-call count is 0: no call id of any of the four attempts (story attempts 1 and 3, alarm kept runs 2 and 4) holds two function_went_in lines, and each has function_went_in lines",
    passed,
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * LW13: with the registrar stopped, the story ends as an error naming npm run registrar-on-laptop.
 * ------------------------------------------------------------------------------------------- */

/** The registrar's inspector port in this check: none (the world's start function passes 0). */
const NO_INSPECTOR_PORT = 0;

/** Every attempt tile of the Bloom story on Home, read through the poll. */
async function read_the_story_tiles_on_home(world: CurlTabWorld): Promise<HomeTileForPage[]> {
  const home = await poll_home(world);
  return home.rows.filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID).flatMap(home_tiles_of_row);
}

/**
 * Starts the registrar again on the same port, persist folder and registry the world's start
 * function used, then waits for /health. The world keeps the new program, so the final stop
 * stops it by its process id as well.
 */
async function start_the_registrar_again_on_the_same_port_and_folders(
  world: CurlTabWorld,
): Promise<RunningNpmScriptProgram> {
  const restarted = start_one_npm_script_program_in_its_own_process_group({
    name_in_words: "registrar (npm run registrar-on-laptop, started again after LW13)",
    npm_arguments: [
      "run",
      "registrar-on-laptop",
      "--",
      "--port",
      String(PRIVATE_PORTS.registrar_copy.port),
      "--inspector-port",
      String(NO_INSPECTOR_PORT),
      "--persist-to",
      world.persist_folders_absolute.registrar,
      "--show-interactive-dev-session=false",
    ],
    port: PRIVATE_PORTS.registrar_copy.port,
    registry_folder_absolute: world.registry_folder_absolute,
    log_file_absolute: path.join(world.logs_folder_absolute, "registrar_second_start.log"),
    process_id_record_file_absolute: world.process_id_record_file_absolute,
  });
  world.registrar = restarted;
  const up = await wait_until_url_answers_with_status(`${world.base_urls.registrar}/health`, 200, 90_000);
  if (!up.answered) {
    throw new Error(
      `The registrar started again did not answer /health on port ${PRIVATE_PORTS.registrar_copy.port} within 90 seconds: ${up.last_status_or_error}. Log: ${restarted.log_file_absolute}`,
    );
  }
  return restarted;
}

/**
 * LW13: stop the registrar, run the story, and read Home and the run tab: the command exits 1 and
 * the new attempt ends as error whose message names npm run registrar-on-laptop. The registrar is
 * started again in every case, so the rows after this one have one.
 */
async function run_row_lw13_a_stopped_registrar_ends_the_story_as_error_naming_registrar_on_laptop(
  world: CurlTabWorld,
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const numbers_before = (await read_the_story_tiles_on_home(world))
    .map((tile) => tile.attempt_number_for_thing)
    .sort((left, right) => left - right);
  const highest_before = numbers_before.length === 0 ? 0 : Math.max(...numbers_before);
  seen_lines.push(`Story attempts on Home before LW13: [${numbers_before.join(", ")}]`);
  try {
    seen_lines.push(await world.registrar.stop_whole_group_with_interrupt_first());
    const run = await run_the_story_command_once(PRIVATE_PORTS.workbench_program.port);
    seen_lines.push(
      `${run.command_in_words}: exit code ${run.exit_code}, timed out ${run.whether_it_timed_out}`,
      `stdout:\n${run.stdout.trimEnd() || "(empty)"}`,
      `stderr:\n${run.stderr.trimEnd() || "(empty)"}`,
    );
    let last_problem = "";
    const new_tile = await wait_for_something_to_appear(async () => {
      try {
        const fresh = (await read_the_story_tiles_on_home(world))
          .filter((tile) => tile.attempt_number_for_thing > highest_before)
          .sort((left, right) => left.attempt_number_for_thing - right.attempt_number_for_thing);
        return fresh[0];
      } catch (error) {
        last_problem = error instanceof Error ? error.message : String(error);
        return undefined;
      }
    });
    seen_lines.push(
      new_tile
        ? `Home shows the new attempt ${new_tile.attempt_number_for_thing}: recording key ${new_tile.recording_key}, running ${new_tile.whether_running}, ending word ${JSON.stringify(new_tile.outcome_word)}`
        : `Home never showed a new attempt of the story within 10 seconds${last_problem ? `; last poll problem: ${last_problem}` : ""}.`,
    );
    let strip_state = "not read";
    let strip_error_message = "";
    if (new_tile) {
      const read = await poll_the_run_tab_for_one_attempt(world, new_tile.recording_key);
      strip_state = read.strip?.state_word ?? "none";
      strip_error_message = read.strip?.error_message ?? "";
      seen_lines.push(
        `Run tab of ${new_tile.recording_key}: state ${strip_state}; error message: ${JSON.stringify(strip_error_message || null)}`,
      );
    }
    return {
      row_in_words:
        "LW13: with the registrar stopped, npm run registrar-story exits 1 and the attempt ends as error whose message names npm run registrar-on-laptop",
      passed:
        run.exit_code === 1 &&
        !run.whether_it_timed_out &&
        new_tile !== undefined &&
        !new_tile.whether_running &&
        new_tile.outcome_word === "error" &&
        strip_state === "error" &&
        strip_error_message.includes("npm run registrar-on-laptop"),
      seen_lines,
    };
  } finally {
    const restarted = await start_the_registrar_again_on_the_same_port_and_folders(world);
    seen_lines.push(
      `Registrar started again: process group ${restarted.process_id}; /health answered 200 on port ${PRIVATE_PORTS.registrar_copy.port}.`,
    );
  }
}

/* ---------------------------------------------------------------------------------------------
 * 10.3-run-again: Run again on the story's Home row starts a new running attempt with a new key.
 * ------------------------------------------------------------------------------------------- */

async function run_row_10_3_run_again_starts_a_new_running_attempt_with_a_new_recording_key(
  world: CurlTabWorld,
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const home_before = await poll_home(world);
  const story_row_before = home_before.rows.find((row) => row.thing_name === BLOOM_WRITE_STORY_ID);
  const tiles_before = story_row_before ? home_tiles_of_row(story_row_before) : [];
  const numbers_before = tiles_before.map((tile) => tile.attempt_number_for_thing).sort((left, right) => left - right);
  const keys_before = new Set(tiles_before.map((tile) => tile.recording_key));
  const highest_before = numbers_before.length === 0 ? 0 : Math.max(...numbers_before);
  seen_lines.push(
    `Before Run again: ${numbers_before.length} attempt tile(s) [${numbers_before.join(", ")}]; Run again shown on the story row: ${story_row_before?.whether_run_again_shown === true}`,
  );

  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/run_again`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ thing_name: BLOOM_WRITE_STORY_ID }),
  });
  let answer_body: {
    started?: boolean;
    recording_key?: string;
    attempt_number_for_thing?: number;
    reason_plain_text?: string;
  } = {};
  try {
    answer_body = JSON.parse(answer.text) as typeof answer_body;
  } catch {
    /* the raw text is printed below */
  }
  seen_lines.push(
    `POST /workbench/run_again {thing_name: ${BLOOM_WRITE_STORY_ID}} answered ${answer.status}: ${answer.text.slice(0, 300)}`,
  );

  let last_problem = "";
  const new_tile = await wait_for_something_to_appear(async () => {
    try {
      const fresh = (await read_the_story_tiles_on_home(world))
        .filter((tile) => tile.attempt_number_for_thing > highest_before)
        .sort((left, right) => left.attempt_number_for_thing - right.attempt_number_for_thing);
      return fresh[0];
    } catch (error) {
      last_problem = error instanceof Error ? error.message : String(error);
      return undefined;
    }
  });
  seen_lines.push(
    new_tile
      ? `Home shows the new attempt ${new_tile.attempt_number_for_thing}: recording key ${new_tile.recording_key}, running ${new_tile.whether_running}, ending word ${JSON.stringify(new_tile.outcome_word)}`
      : `Home never showed a new attempt of the story within 10 seconds${last_problem ? `; last poll problem: ${last_problem}` : ""}.`,
  );
  let strip_state = "not read";
  if (new_tile) {
    const read = await poll_the_run_tab_for_one_attempt(world, new_tile.recording_key);
    strip_state = read.strip?.state_word ?? "none";
    seen_lines.push(
      `Run tab of ${new_tile.recording_key}: attempt ${read.strip?.attempt_number_for_thing ?? "none"}; state ${strip_state}; ${read.lines.length} line(s) so far`,
    );
    report_any_merged_calls(seen_lines, `attempt ${new_tile.attempt_number_for_thing}`, read.lines);
  }
  return {
    row_in_words:
      "10.3-run-again: pressing Run again on the story's Home row starts a new attempt, running when Home first shows it, with a new recording key",
    passed:
      answer.status === 200 &&
      answer_body.started === true &&
      story_row_before?.whether_run_again_shown === true &&
      new_tile !== undefined &&
      new_tile.whether_running &&
      new_tile.recording_key === answer_body.recording_key &&
      !keys_before.has(new_tile.recording_key) &&
      (answer_body.attempt_number_for_thing === undefined ||
        new_tile.attempt_number_for_thing === answer_body.attempt_number_for_thing) &&
      (strip_state === "running" || strip_state === "finished"),
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * 10.3-seed-runs-end: each seed story's attempt ends finished, through the run store it is
 * delivered to, never stopped.
 * ------------------------------------------------------------------------------------------- */

/** Reports a call id held by two function_went_in lines; never repairs it (the 10.2 Group M rule). */
function report_any_merged_calls(
  seen_lines: string[],
  label: string,
  lines: readonly Record<string, unknown>[],
): void {
  const count_by_call = new Map<string, number>();
  for (const line of lines) {
    if (String(line.moment ?? "") !== "function_went_in") {
      continue;
    }
    const call = String(line.call ?? "");
    count_by_call.set(call, (count_by_call.get(call) ?? 0) + 1);
  }
  const merged = [...count_by_call].filter(([, count]) => count > 1);
  seen_lines.push(
    merged.length === 0
      ? `${label}: no call id holds two function_went_in lines`
      : `${label}: MERGED CALLS FOUND (reported, not repaired here): ${merged.map(([call, count]) => `${call} (${count})`).join(", ")}`,
  );
}

async function run_row_10_3_seed_runs_end(world: CurlTabWorld): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const problems: string[] = [];
  const names_before = new Set((await poll_home(world)).rows.map((row) => row.thing_name));
  const seed = await fetch_text_and_status(
    `${world.base_urls.workbench_program}/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual`,
    { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
  );
  let seed_answer: { thing_name?: string; recording_key?: string; attempt_number_for_thing?: number } = {};
  try {
    seed_answer = JSON.parse(seed.text) as typeof seed_answer;
  } catch {
    /* the raw text is printed below */
  }
  seen_lines.push(`Seed route answered ${seed.status}: ${seed.text.slice(0, 300)}`);

  const home = await poll_home(world);
  const seed_rows = home.rows.filter((row) => !names_before.has(row.thing_name));
  if (seed_rows.length === 0) {
    problems.push("Home shows no new row after the seed.");
  }
  if (seed_answer.thing_name && !seed_rows.some((row) => row.thing_name === seed_answer.thing_name)) {
    problems.push(`The seed's answer names ${seed_answer.thing_name}, which is not one of Home's new rows.`);
  }
  const all_tiles = seed_rows.flatMap(home_tiles_of_row);
  if (seed_answer.recording_key && !all_tiles.some((tile) => tile.recording_key === seed_answer.recording_key)) {
    problems.push(`The seed's answer key ${seed_answer.recording_key} is not on Home.`);
  }

  for (const row of seed_rows) {
    const tiles = home_tiles_of_row(row);
    if (tiles.length === 0) {
      problems.push(`${row.thing_name}: Home shows no attempt tile.`);
      continue;
    }
    for (const tile of tiles) {
      seen_lines.push(
        `${row.thing_name} attempt ${tile.attempt_number_for_thing} (${tile.recording_key}): running ${tile.whether_running}, ending word ${JSON.stringify(tile.outcome_word)}`,
      );
      if (tile.whether_running) {
        problems.push(`${row.thing_name} attempt ${tile.attempt_number_for_thing} shows running.`);
      }
      if (tile.outcome_word !== null) {
        problems.push(
          `${row.thing_name} attempt ${tile.attempt_number_for_thing} shows the ending word ${JSON.stringify(tile.outcome_word)}; a seed attempt ends finished, and a finished attempt shows no word about its ending (screen §3.27).`,
        );
      }
      const read = await poll_the_run_tab_for_one_attempt(world, tile.recording_key);
      const in_display_order = [...read.lines].sort(
        (left, right) => Number(left.display_line_number ?? 0) - Number(right.display_line_number ?? 0),
      );
      const last = in_display_order[in_display_order.length - 1];
      const last_data = last ? data_of_line(last) : null;
      const last_outcome = last_data?.outcome ?? last?.outcome ?? null;
      seen_lines.push(
        `  Run tab: state ${read.strip?.state_word ?? "none"}; ${in_display_order.length} line(s) read back under the recording key from the run store the dev log service owns; last line ${last ? String(last.moment) : "none"} with outcome ${JSON.stringify(last_outcome)}`,
        `  A stored outcome of finished is the proof the starter was never given stopped.`,
      );
      if (read.strip?.state_word !== "finished") {
        problems.push(
          `${row.thing_name} attempt ${tile.attempt_number_for_thing}: the run tab shows ${JSON.stringify(read.strip?.state_word)}; a finished run shows finished (screen §6.1).`,
        );
      }
      if (!last || String(last.moment) !== "run ended") {
        problems.push(
          `${row.thing_name} attempt ${tile.attempt_number_for_thing}: the stored run's last line is ${last ? JSON.stringify(String(last.moment)) : "nothing"}; it must be run ended.`,
        );
      } else if (last_outcome !== "finished") {
        problems.push(
          `${row.thing_name} attempt ${tile.attempt_number_for_thing}: the stored run ended with outcome ${JSON.stringify(last_outcome)}; it must be finished, because the starter was never given stopped.`,
        );
      }
      report_any_merged_calls(seen_lines, `${row.thing_name} attempt ${tile.attempt_number_for_thing}`, read.lines);
    }
  }
  for (const problem of problems) {
    seen_lines.push(`Problem: ${problem}`);
  }
  return {
    row_in_words:
      "10.3-seed-runs-end: each seed story's attempt shows its ending (finished), never running, and each stored run's last line is run ended with outcome finished",
    passed: problems.length === 0,
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * 10.3-story-keeps-every-call: one tree, every call once, every call in the map.
 * ------------------------------------------------------------------------------------------- */

type CallAsStored = {
  call_id: string;
  called_by: string;
  program: string;
  went_in_display: number;
  came_out_display: number | null;
};

/** Waits until Home shows the attempt as not running, then returns its tile (or undefined on timeout). */
async function wait_until_the_attempt_is_not_running(
  world: CurlTabWorld,
  recording_key: string,
  milliseconds: number,
): Promise<HomeTileForPage | undefined> {
  const started_at = Date.now();
  for (;;) {
    const home = await poll_home(world);
    const tile = home.rows.flatMap(home_tiles_of_row).find((one) => one.recording_key === recording_key);
    if (tile && !tile.whether_running) {
      return tile;
    }
    if (Date.now() - started_at >= milliseconds) {
      return undefined;
    }
    await sleep_for_milliseconds(500);
  }
}

/**
 * Reads one attempt's stored lines and drawn map: every crossing into another program hangs under
 * a call that is open when it goes in, the only call under call 0 is the story's starting call,
 * no call id is held twice, and the boxes cover the store's call ids exactly once.
 */
function audit_the_calls_and_the_map_of_one_attempt(
  attempt_number: number,
  recording_key: string,
  read: RunTabAnswer,
): { lines: string[]; problems: string[] } {
  const lines: string[] = [];
  const problems: string[] = [];
  const by_call_id = new Map<string, CallAsStored>();
  const opening_count_by_call = new Map<string, number>();

  for (const line of read.lines) {
    const moment = String(line.moment ?? "");
    const call_id = String(line.call ?? "");
    if (!call_id || call_id === "0") {
      continue;
    }
    const display = Number(line.display_line_number ?? 0);
    if (moment === "function_went_in" || moment === "outside_call_went_in") {
      opening_count_by_call.set(call_id, (opening_count_by_call.get(call_id) ?? 0) + 1);
      if (by_call_id.has(call_id)) {
        continue;
      }
      by_call_id.set(call_id, {
        call_id,
        called_by: String(line.called_by ?? ""),
        program: String(line.program ?? ""),
        went_in_display: display,
        came_out_display: null,
      });
    } else if (moment === "function_came_out" || moment === "outside_call_came_out" || moment === "threw") {
      const call = by_call_id.get(call_id);
      if (call && call.came_out_display === null) {
        call.came_out_display = display;
      }
    }
  }

  const calls = [...by_call_id.values()].sort((left, right) => left.went_in_display - right.went_in_display);
  lines.push(
    `${calls.length} call(s) in the store; ${new Set(calls.map((call) => call.program)).size} different program prefix(es); ${read.lines.length} line(s) read from display 0`,
  );

  const repeated = [...opening_count_by_call].filter(([, count]) => count > 1);
  lines.push(
    repeated.length === 0
      ? "No call id is held by two calls."
      : `REPEATED CALL IDS (two calls share one id): ${repeated.map(([call, count]) => `${call} (${count})`).join(", ")}`,
  );
  if (repeated.length > 0) {
    problems.push(`${repeated.length} call id(s) are held by more than one call.`);
  }

  const boxes = read.map?.layout.boxes ?? [];
  if (read.map !== undefined && read.map.recording_key !== recording_key) {
    problems.push(`The map's recording key is ${read.map.recording_key}, not ${recording_key}.`);
  }
  const under_zero = calls.filter((call) => call.called_by === "" || call.called_by === "0");
  const root_box = boxes.find((box) => box.call_number === 1);
  lines.push(
    `Call(s) hanging under call 0: ${under_zero.map((call) => `${call.call_id} (${call.program})`).join(", ") || "none"}`,
  );
  if (under_zero.length !== 1) {
    problems.push(`Exactly one call may hang under call 0 (the call that starts the story); found ${under_zero.length}.`);
  } else if (
    calls[0]?.call_id !== under_zero[0]!.call_id ||
    !(root_box?.member_call_ids ?? []).includes(under_zero[0]!.call_id)
  ) {
    problems.push(
      `The call under call 0 (${under_zero[0]!.call_id}) is not the recording's first call in the map's root box.`,
    );
  }

  let crossing_count = 0;
  for (const call of calls) {
    if (!call.called_by || call.called_by === "0") {
      continue;
    }
    const parent = by_call_id.get(call.called_by);
    if (!parent) {
      problems.push(`Call ${call.call_id} names ${call.called_by} as its caller, and no call with that id went in.`);
      continue;
    }
    if (parent.program === call.program) {
      continue;
    }
    crossing_count += 1;
    const open_at_entry =
      parent.went_in_display < call.went_in_display &&
      (parent.came_out_display === null || parent.came_out_display > call.went_in_display);
    lines.push(
      `Crossing ${call.call_id} (${call.program}) hangs under ${parent.call_id} (${parent.program}) at display ${call.went_in_display}; the caller is ${open_at_entry ? "open" : "NOT open"} then (went in ${parent.went_in_display}, came out ${parent.came_out_display ?? "not yet"})`,
    );
    if (!open_at_entry) {
      problems.push(`The crossing call ${call.call_id} hangs under ${parent.call_id}, which is not open when it goes in.`);
    }
  }
  lines.push(`${crossing_count} crossing(s) into another program.`);

  const members_of_each_id = new Map<string, string[]>();
  for (const box of boxes) {
    for (const member of box.member_call_ids) {
      const places = members_of_each_id.get(member) ?? [];
      places.push(box.box_id);
      members_of_each_id.set(member, places);
    }
  }
  const call_ids_in_the_store = new Set(calls.map((call) => call.call_id));
  const not_in_any_box = [...call_ids_in_the_store].filter((call) => !members_of_each_id.has(call));
  const in_boxes_but_not_in_the_store = [...members_of_each_id.keys()].filter((call) => !call_ids_in_the_store.has(call));
  const in_two_boxes = [...members_of_each_id].filter(([, places]) => places.length > 1);
  lines.push(
    `${boxes.length} box(es), ${boxes.filter((box) => box.whether_pile).length} of them pile(s), ${members_of_each_id.size} member id(s); store ids not in any box: ${not_in_any_box.join(", ") || "none"}; box ids not in the store: ${in_boxes_but_not_in_the_store.join(", ") || "none"}; ids in two boxes: ${in_two_boxes.map(([call, places]) => `${call} (${places.join(", ")})`).join(", ") || "none"}`,
  );
  if (not_in_any_box.length > 0) {
    problems.push(`The map draws no box, or place in a pile, for ${not_in_any_box.length} call(s) in the store.`);
  }
  if (in_boxes_but_not_in_the_store.length > 0) {
    problems.push(`The map draws ${in_boxes_but_not_in_the_store.length} id(s) the store does not hold.`);
  }
  if (in_two_boxes.length > 0) {
    problems.push(`${in_two_boxes.length} call id(s) are drawn in two boxes.`);
  }
  lines.push(`Attempt ${attempt_number}: ${problems.length === 0 ? "every check holds" : `${problems.length} problem(s)`}`);
  return { lines, problems };
}

async function run_row_10_3_story_keeps_every_call(world: CurlTabWorld): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const problems: string[] = [];
  const home = await poll_home(world);
  const tiles = home.rows
    .filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID)
    .flatMap(home_tiles_of_row)
    .sort((left, right) => left.attempt_number_for_thing - right.attempt_number_for_thing);
  seen_lines.push(`Story attempts on Home: [${tiles.map((tile) => tile.attempt_number_for_thing).join(", ")}]`);
  let audited = 0;
  for (const tile of tiles) {
    const ended = tile.whether_running
      ? await wait_until_the_attempt_is_not_running(world, tile.recording_key, MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP)
      : tile;
    if (!ended) {
      problems.push(
        `Attempt ${tile.attempt_number_for_thing} (${tile.recording_key}) was still running after ${MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP / 1000} seconds.`,
      );
      continue;
    }
    const read = await poll_the_run_tab_for_one_attempt(world, ended.recording_key);
    const opening_lines = read.lines.filter((line) =>
      ["function_went_in", "outside_call_went_in"].includes(String(line.moment ?? "")),
    ).length;
    if (opening_lines === 0) {
      seen_lines.push(
        `Attempt ${ended.attempt_number_for_thing} (${ended.recording_key}): no call was recorded (the registrar never ran it), so there is no tree to keep; the run tab says ${JSON.stringify(read.strip?.state_word ?? "none")}.`,
      );
      continue;
    }
    audited += 1;
    if (read.strip === undefined) {
      problems.push(`Attempt ${ended.attempt_number_for_thing}: the run tab drew no strip.`);
    } else if (read.strip.state_word !== "finished") {
      problems.push(
        `Attempt ${ended.attempt_number_for_thing}: the run ended ${JSON.stringify(read.strip.state_word)}, not finished.`,
      );
    }
    const audit = audit_the_calls_and_the_map_of_one_attempt(ended.attempt_number_for_thing, ended.recording_key, read);
    seen_lines.push(...audit.lines.map((line) => `Attempt ${ended.attempt_number_for_thing}: ${line}`));
    problems.push(...audit.problems.map((problem) => `Attempt ${ended.attempt_number_for_thing}: ${problem}`));
  }
  if (audited === 0) {
    problems.push("No story attempt with recorded calls was on Home to audit.");
  }
  for (const problem of problems) {
    seen_lines.push(`Problem: ${problem}`);
  }
  return {
    row_in_words:
      "10.3-story-keeps-every-call: every crossing into another program hangs under an open watched call (never under call 0, except the call that starts the story), no two calls share a call id, and the map's boxes cover every call in the store exactly once",
    passed: problems.length === 0,
    seen_lines,
  };
}

/* ---------------------------------------------------------------------------------------------
 * The world: the three programs running, the L1 rows in order, always stopped afterwards.
 * ------------------------------------------------------------------------------------------- */

/** Runs the L1 rows on a started world, in the plan's order. The later 10.3 rows extend this. */
export async function run_the_l1_rows_for_stories_on_home(world: CurlTabWorld): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  results.push(await run_row_lw12_home_has_no_story_row_before_any_story_ran(world));
  const twice = await run_row_lw10_running_the_story_twice_gives_one_home_row_with_attempts_one_two_three_and_four(world);
  results.push(twice.row);
  for (const expected_story_attempt of [1, 3]) {
    const attempt = twice.attempts.find((one) => one.attempt_number_for_thing === expected_story_attempt);
    results.push(
      attempt
        ? await run_row_lw10_one_attempt_draws_the_registrar_functions_and_is_finished(world, attempt)
        : {
            row_in_words: `LW10 story attempt ${expected_story_attempt}: the map holds the registrar functions, the alarm's joined run holds the notice_delivery functions, and the attempt and its alarm run are finished with the Home marker words`,
            passed: false,
            seen_lines: [`Story attempt ${expected_story_attempt} never appeared on Home, so its run tab could not be read.`],
          },
    );
  }
  for (const expected_attempt of [1, 2, 3, 4]) {
    const attempt = twice.attempts.find((one) => one.attempt_number_for_thing === expected_attempt);
    results.push(
      attempt
        ? await run_row_lw11_the_highest_display_line_of_one_attempt_is_run_ended(world, attempt)
        : {
            row_in_words: `LW11 attempt ${expected_attempt}: the line with the highest display line number is run ended`,
            passed: false,
            seen_lines: [`Attempt ${expected_attempt} never appeared on Home, so its lines could not be read.`],
          },
    );
  }
  results.push(await run_row_no_false_missing_lines_warning(world, twice.attempts));
  results.push(await run_row_the_merged_call_count_is_zero(world, twice.attempts));
  return results;
}

/**
 * Runs the later 10.3 rows on the same world after the L1 rows, in the law's run order: LW13,
 * 10.3-run-again, 10.3-seed-runs-end, 10.3-story-keeps-every-call. Each row is appended as it
 * finishes, so a row that throws keeps the rows before it.
 */
export async function add_the_later_rows_for_stories_on_home(
  world: CurlTabWorld,
  results: LiveRowResult[],
): Promise<void> {
  results.push(await run_row_lw13_a_stopped_registrar_ends_the_story_as_error_naming_registrar_on_laptop(world));
  results.push(await run_row_10_3_run_again_starts_a_new_running_attempt_with_a_new_recording_key(world));
  results.push(await run_row_10_3_seed_runs_end(world));
  results.push(await run_row_10_3_story_keeps_every_call(world));
}

/* ---------------------------------------------------------------------------------------------
 * Main: only when this file is the one that was started.
 * ------------------------------------------------------------------------------------------- */

async function run_everything_and_print_it(): Promise<{ code: number; run_folder_absolute: string }> {
  const world = await start_the_three_programs_for_the_curl_tab_rows();
  console.log(`Run folder: ${world.check_folder_absolute}`);
  console.log(
    `Process ids started: workbench program ${world.workbench_program.process_id}, dev log service ${world.dev_log_service.process_id}, registrar process group ${world.registrar.process_id}`,
  );
  let results: LiveRowResult[] = [];
  let error: unknown;
  try {
    results = await run_the_l1_rows_for_stories_on_home(world);
    await add_the_later_rows_for_stories_on_home(world, results);
  } catch (caught) {
    error = caught;
  }
  // Whether the rows passed, threw or were interrupted, every program started here is stopped by
  // process id, and the stop lines are printed.
  const stop_lines = await stop_the_three_programs_by_process_id(world);
  for (const line of stop_lines) {
    console.log(line);
  }
  for (const row of results) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  for (const port of [PRIVATE_PORTS.workbench_program.port, PRIVATE_PORTS.dev_log_service.port, PRIVATE_PORTS.registrar_copy.port]) {
    console.log(`Port ${port} answers nothing after the check: ${await whether_nothing_answers_on_port(port)}`);
  }
  if (error) {
    console.log(`\nThe check stopped with an error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
  console.log(`\nProcess ids written to ${world.process_id_record_file_absolute}:`);
  console.log(fs.readFileSync(world.process_id_record_file_absolute, "utf8"));
  return {
    code: !error && results.length > 0 && results.every((row) => row.passed) ? 0 : 1,
    run_folder_absolute: world.check_folder_absolute,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = await run_everything_and_print_it();
  // The exit proof may have found a surviving process group; then the run fails whatever the rows said.
  const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [run.run_folder_absolute],
    whether_the_run_ended_well: final_code === 0,
  });
  process.exit(final_code);
}
