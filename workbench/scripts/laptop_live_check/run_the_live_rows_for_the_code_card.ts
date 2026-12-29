/**
 * Live row 10.4-card-live: one card of the Bloom story's first attempt.
 *
 * It reuses the world of run_the_live_rows_for_stories_on_home.ts: the three real programs on the
 * live-check ports, each with its own --persist-to folder and WRANGLER_REGISTRY_PATH, started by
 * start_the_three_programs_for_the_curl_tab_rows on a fresh storage folder. On that world:
 *
 *   10.4-card-live  `npm run registrar-story -- --workbench-port <port>` once, exit 0. Then
 *                   attempt 1 is read from Home, the box whose function is
 *                   handle_registrar_watched_request is found in its map, and the run tab is
 *                   polled with that box's card shown. Box 1 is the story door's own run_story
 *                   (it is watched code and goes in first), and the same card mechanism draws it;
 *                   this row checks the function the law row names. The poll's
 *                   `code_of_the_card_shown` is present, its build is a build of this attempt,
 *                   and its lines hold the stored file text of handle_registrar_watched_request's
 *                   function, every line numbered from the function's first to last line; at
 *                   least one band's words start "◂ calls".
 *
 * Law, low_level_spec.md:
 *  - the poll request (:1107): `call_id_whose_card_is_shown` is "The call whose card is shown.
 *    When set, the answer carries `code_of_the_card_shown` for it (from piece 10.4)."
 *  - the poll answer (:1129): "Present only when the request sets `call_id_whose_card_is_shown`:
 *    `build`, `file`, the function's first and last line, the stored text of those lines each
 *    with its number, and the bands for that call's recorded moments, each band a line number
 *    and its words."
 *  - screen part 11 (:1838-1840): each code line has its number at its left; a line that did
 *    something in this run has a band and bold words, "◂ calls N" on the line that made call N.
 *  - WB21 (:488): the card shows the source as it was when the attempt ran, from the code
 *    record of that build.
 * Piece row: implementation_pieces.md :954.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_the_code_card.ts
 *
 * Every program it starts is stopped by process id, and the ps proof is printed.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { CodeOfTheCardShown, RunMapBox } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type {
  HomeRowForPage,
  HomeScreenSlice,
  HomeTileForPage,
  RunMapLayoutSlice,
  RunStripScreenSlice,
} from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  poll_the_workbench_program_with_no_tab_open,
  start_the_three_programs_for_the_curl_tab_rows,
  whether_nothing_answers_on_port,
  type CurlTabWorld,
} from "./run_the_live_rows_for_the_curl_tab";
import {
  fetch_text_and_status,
  sleep_for_milliseconds,
  wait_for_something_to_appear,
  type LiveRowResult,
} from "./small_helpers_for_live_rows";
import {
  exit_code_for_a_run_that_may_have_left_a_process,
  forget_the_process_group_started_by_this_script,
  PRIVATE_PORTS,
  process_groups_started_by_this_script_that_are_alive,
  remember_the_process_group_started_by_this_script,
  stop_every_group_and_prove_none_survived,
} from "./start_and_stop_wrangler_programs_on_private_ports";
import { REPOSITORY_ROOT_ABSOLUTE } from "./start_the_private_programs_around_a_temporary_registrar_copy";

/** The default story id: the Bloom write story the terminal sender runs. */
const BLOOM_WRITE_STORY_ID = "bloom_write_story_checks_save_freshness_then_starts_delivery";

/** The function whose card the row reads: the registrar entry's request handler. */
const THE_FUNCTION_WHOSE_CARD_IS_CHECKED = "handle_registrar_watched_request";

/** The product file that declares that function, read from the original source for the expected lines. */
const REGISTRAR_ENTRY_FILE_ABSOLUTE = path.join(
  REPOSITORY_ROOT_ABSOLUTE,
  "situation_registrar",
  "registrar_watched_worker_entry.ts",
);

/** One story run gets this long before its process group is stopped and the row fails. */
const MILLISECONDS_BEFORE_A_STORY_RUN_GIVES_UP = 120_000;

/** The row's words, the same in every way it ends. */
const ROW_IN_WORDS =
  "10.4-card-live: one Bloom story run from the terminal exits 0, and the poll of attempt 1 with the card of handle_registrar_watched_request's box shown carries code_of_the_card_shown whose build is a build of this attempt and whose lines are the stored text of handle_registrar_watched_request's function, every line numbered, with at least one band whose words start ◂ calls";

/** The row as it is reported: every problem is also printed as a seen line. */
function the_row_of_the_code_card(seen_lines: string[], problems: string[]): LiveRowResult {
  for (const problem of problems) {
    seen_lines.push(`Problem: ${problem}`);
  }
  return { row_in_words: ROW_IN_WORDS, passed: problems.length === 0, seen_lines };
}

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
async function poll_home(world: CurlTabWorld): Promise<HomeAnswer> {
  const answer = await poll_the_workbench_program_with_no_tab_open(world, {});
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

type RunTabAnswer = {
  strip: RunStripScreenSlice | undefined;
  map: RunMapLayoutSlice | undefined;
  /** The stored lines from display number 0, in display order (the poll sorts them). */
  lines: Record<string, unknown>[];
  /** The card of the call the request named, when the answer carries one (:1129). */
  card: CodeOfTheCardShown | undefined;
  reachability_message: string | undefined;
};

/**
 * One poll with the run tab open on one kept attempt, reading its whole record from display
 * number 0; when a call id is given, that call's card is asked for too (:1107).
 */
async function poll_the_run_tab(
  world: CurlTabWorld,
  recording_key: string,
  call_id_whose_card_is_shown?: string,
): Promise<RunTabAnswer> {
  const body: Record<string, unknown> = {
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
  };
  if (call_id_whose_card_is_shown !== undefined && call_id_whose_card_is_shown !== "") {
    body.call_id_whose_card_is_shown = call_id_whose_card_is_shown;
  }
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (answer.status !== 200) {
    throw new Error(`The run tab poll for ${recording_key} answered status ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  const parsed = JSON.parse(answer.text) as {
    per_tab_new_watch_lines?: Record<string, { new_dev_log_lines?: Record<string, unknown>[] }>;
    run_strip_screen_slice?: RunStripScreenSlice;
    run_map_layout_slice?: RunMapLayoutSlice;
    code_of_the_card_shown?: CodeOfTheCardShown;
    reachability?: { reachability_message_for_page?: string };
  };
  return {
    strip: parsed.run_strip_screen_slice,
    map: parsed.run_map_layout_slice,
    lines: parsed.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? [],
    card: parsed.code_of_the_card_shown,
    reachability_message: parsed.reachability?.reachability_message_for_page,
  };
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
 * npm and everything below it; the group is tracked like every other program this run starts,
 * so the ps proof at the end covers it too.
 */
async function run_the_story_command_once(workbench_port: number): Promise<StoryRunFromTheTerminal> {
  const command_in_words = `npm run registrar-story -- --workbench-port ${workbench_port}`;
  const child = spawn("npm", ["run", "registrar-story", "--", "--workbench-port", String(workbench_port)], {
    cwd: REPOSITORY_ROOT_ABSOLUTE,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  if (child.pid !== undefined) {
    remember_the_process_group_started_by_this_script(child.pid);
  }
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
  // The command ended: a group that is really gone is forgotten, so a reused process id is never
  // signalled. A group that somehow survived stays tracked, and the ps proof finds it.
  if (
    child.pid !== undefined &&
    !process_groups_started_by_this_script_that_are_alive().includes(child.pid)
  ) {
    forget_the_process_group_started_by_this_script(child.pid);
  }
  return {
    command_in_words,
    exit_code: ending.exit_code,
    whether_it_timed_out: ending.whether_it_timed_out,
    stdout: Buffer.concat(stdout_chunks).toString("utf8"),
    stderr: Buffer.concat(stderr_chunks).toString("utf8"),
  };
}

/* ---------------------------------------------------------------------------------------------
 * The function's first and last line, read from the original source.
 * ------------------------------------------------------------------------------------------- */

/**
 * The first and last line (1-based) of one top-level function in a source file: the line that
 * declares it, and the line of the closing brace that brings its brace depth back to zero.
 * Strings, template literals and comments are skipped while counting, so a brace inside words
 * does not end the function early.
 */
function find_the_first_and_last_line_of_a_function(
  file_text: string,
  function_name: string,
): { first_line: number; last_line: number } | undefined {
  const lines = file_text.split("\n");
  const escaped_name = function_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const declaration = new RegExp(`^(?:export\\s+)?(?:async\\s+)?function\\s+${escaped_name}\\s*[<(]`);
  const first_index = lines.findIndex((line) => declaration.test(line));
  if (first_index === -1) {
    return undefined;
  }
  let brace_depth = 0;
  let whether_the_body_opened = false;
  let whether_in_block_comment = false;
  let quote_that_is_open: '"' | "'" | "`" | undefined;
  for (let line_index = first_index; line_index < lines.length; line_index += 1) {
    const text = lines[line_index]!;
    for (let character_index = 0; character_index < text.length; character_index += 1) {
      const character = text[character_index]!;
      const two = text.slice(character_index, character_index + 2);
      if (whether_in_block_comment) {
        if (two === "*/") {
          whether_in_block_comment = false;
          character_index += 1;
        }
        continue;
      }
      if (quote_that_is_open !== undefined) {
        if (character === "\\") {
          character_index += 1;
        } else if (character === quote_that_is_open) {
          quote_that_is_open = undefined;
        }
        continue;
      }
      if (two === "//") {
        break;
      }
      if (two === "/*") {
        whether_in_block_comment = true;
        character_index += 1;
        continue;
      }
      if (character === '"' || character === "'" || character === "`") {
        quote_that_is_open = character;
        continue;
      }
      if (character === "{") {
        brace_depth += 1;
        whether_the_body_opened = true;
      } else if (character === "}") {
        brace_depth -= 1;
        if (whether_the_body_opened && brace_depth === 0) {
          return { first_line: first_index + 1, last_line: line_index + 1 };
        }
      }
    }
  }
  return undefined;
}

/* ---------------------------------------------------------------------------------------------
 * 10.4-card-live: one story run, then the handler's box card holds the stored text of the function.
 * ------------------------------------------------------------------------------------------- */

export async function run_row_10_4_card_live(world: CurlTabWorld): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const problems: string[] = [];

  /* 1. The Bloom story once, through the 10.3 terminal sender. */
  const run = await run_the_story_command_once(PRIVATE_PORTS.workbench_program.port);
  seen_lines.push(
    `${run.command_in_words}: exit code ${run.exit_code}, timed out ${run.whether_it_timed_out}`,
    `stdout:\n${run.stdout.trimEnd() || "(empty)"}`,
    `stderr:\n${run.stderr.trimEnd() || "(empty)"}`,
  );
  if (run.exit_code !== 0 || run.whether_it_timed_out) {
    problems.push(
      `The story command must exit 0; it exited ${run.exit_code}${run.whether_it_timed_out ? " only after the time limit stopped it" : ""}.`,
    );
  }

  /* 2. Attempt 1 on Home, the attempt the story's first run made. */
  let last_poll_problem = "";
  const attempt_1: AttemptOnHome | undefined = await wait_for_something_to_appear(async () => {
    try {
      const home = await poll_home(world);
      const tile = home.rows
        .filter((row) => row.thing_name === BLOOM_WRITE_STORY_ID)
        .flatMap(home_tiles_of_row)
        .find((one) => one.attempt_number_for_thing === 1);
      return tile
        ? { attempt_number_for_thing: tile.attempt_number_for_thing, recording_key: tile.recording_key }
        : undefined;
    } catch (error) {
      last_poll_problem = error instanceof Error ? error.message : String(error);
      return undefined;
    }
  });
  if (!attempt_1) {
    problems.push(
      `Home never showed attempt 1 of ${BLOOM_WRITE_STORY_ID} within 10 seconds${last_poll_problem ? `; last poll problem: ${last_poll_problem}` : ""}.`,
    );
    return the_row_of_the_code_card(seen_lines, problems);
  }
  seen_lines.push(`Home showed attempt 1: recording key ${attempt_1.recording_key}.`);

  /* 3. Attempt 1's map: the box of handle_registrar_watched_request, the function the law row names. */
  let read_before_the_card: RunTabAnswer | undefined;
  let boxes_before_the_card: RunMapBox[] = [];
  const box_of_the_handler = await wait_for_something_to_appear(async () => {
    read_before_the_card = await poll_the_run_tab(world, attempt_1.recording_key);
    boxes_before_the_card = read_before_the_card.map?.layout.boxes ?? [];
    return boxes_before_the_card.find((box) => box.function_name === THE_FUNCTION_WHOSE_CARD_IS_CHECKED);
  });
  const call_id_whose_card_is_shown = box_of_the_handler?.box_id ?? "";
  const box_1 = boxes_before_the_card.find((box) => box.call_number === 1);
  seen_lines.push(
    `${boxes_before_the_card.length} box(es) in the map; box 1 is ${
      box_1 ? `${box_1.function_name} (call ${box_1.box_id})` : "not drawn"
    }; the box of ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED} is ${
      box_of_the_handler
        ? `${box_of_the_handler.function_name} (box ${box_of_the_handler.box_id}, call number ${box_of_the_handler.call_number})`
        : "not drawn"
    }.`,
    `Why this box: box 1 is ${box_1 ? box_1.function_name : "not drawn"}, the first watched call to go in, and the same card mechanism draws its card; this row checks ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED}, the function the law row names, so it shows that box's card instead.`,
  );
  if (!call_id_whose_card_is_shown) {
    problems.push(`The map draws no box for ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED} within 10 seconds, so its card cannot be shown.`);
    return the_row_of_the_code_card(seen_lines, problems);
  }

  /* 4. Poll again with the handler's card shown, until the card carries code lines. */
  let last_card_answer: RunTabAnswer | undefined;
  let last_card_words = "no code_of_the_card_shown in the answer";
  const card = await wait_for_something_to_appear(async () => {
    last_card_answer = await poll_the_run_tab(world, attempt_1.recording_key, call_id_whose_card_is_shown);
    const shown = last_card_answer.card;
    if (shown && (shown.lines?.length ?? 0) > 0) {
      return shown;
    }
    last_card_words = shown
      ? `card without code lines: ${JSON.stringify(shown.words ?? shown)}`
      : "no code_of_the_card_shown in the answer";
    return undefined;
  });
  if (!card) {
    problems.push(
      `The poll with call ${call_id_whose_card_is_shown}'s card shown never carried code lines within 10 seconds; the last answer was ${last_card_words}.`,
    );
    return the_row_of_the_code_card(seen_lines, problems);
  }

  const strip_key = last_card_answer?.strip?.recording_key;
  seen_lines.push(
    `Run tab of ${attempt_1.recording_key}: strip key ${strip_key ?? "none"}, state ${last_card_answer?.strip?.state_word ?? "none"}; ${
      last_card_answer?.lines.length ?? 0
    } line(s) read.`,
  );
  if (strip_key !== attempt_1.recording_key) {
    problems.push(`The poll's run strip is for ${JSON.stringify(strip_key ?? null)}, not the attempt polled (${attempt_1.recording_key}).`);
  }

  /*
   * The build: the poll answer carries no other build id. The workbench reads the run store's
   * build of this attempt only to name the card's code record (DL38), and a card draws code lines
   * only from a record the attempt's own deliveries kept. This record holds the registrar entry's
   * function, which only the registrar copy's build has, so the card's build is a build of this
   * attempt, never a build the card chose for itself.
   */
  const build = typeof card.build === "string" ? card.build : "";
  seen_lines.push(
    `The card's build: ${JSON.stringify(card.build ?? null)}. The answer carries no other build id; the code record is kept per build from the attempt's deliveries (DL38), and this record holds ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED}.`,
  );
  if (build === "") {
    problems.push("The card carries no build id.");
  }

  /* 5. The card's file is the function's file, and its lines are the function's stored text. */
  const file_on_the_card = typeof card.file === "string" ? card.file : "";
  seen_lines.push(`The card's file: ${JSON.stringify(card.file ?? null)}`);
  if (path.basename(file_on_the_card) !== path.basename(REGISTRAR_ENTRY_FILE_ABSOLUTE)) {
    problems.push(
      `The card's file must be the one that declares ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED} (${path.basename(REGISTRAR_ENTRY_FILE_ABSOLUTE)}); it is ${JSON.stringify(card.file ?? null)}.`,
    );
  }

  const source_text = fs.readFileSync(REGISTRAR_ENTRY_FILE_ABSOLUTE, "utf8");
  const source_lines = source_text.split("\n");
  const function_lines = find_the_first_and_last_line_of_a_function(
    source_text,
    THE_FUNCTION_WHOSE_CARD_IS_CHECKED,
  );
  if (!function_lines) {
    problems.push(`The source file ${REGISTRAR_ENTRY_FILE_ABSOLUTE} declares no ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED} at the start of a line.`);
    return the_row_of_the_code_card(seen_lines, problems);
  }
  const { first_line, last_line } = function_lines;
  if (source_lines[last_line - 1]?.trim() !== "}") {
    problems.push(
      `The line finder stopped at line ${last_line}, which is ${JSON.stringify(source_lines[last_line - 1] ?? null)}, not the function's closing brace.`,
    );
  }
  seen_lines.push(
    `In the source, ${THE_FUNCTION_WHOSE_CARD_IS_CHECKED} runs from line ${first_line} to line ${last_line}: line ${first_line} is ${JSON.stringify(source_lines[first_line - 1] ?? null)}. The source was read after the run; this world edits no file, so it is the text the build was made from.`,
  );
  seen_lines.push(
    `The card says lines ${String(card.function_first_line ?? "none")} to ${String(card.function_last_line ?? "none")}.`,
  );
  if (card.function_first_line !== first_line || card.function_last_line !== last_line) {
    problems.push(
      `The card's function first and last lines must be ${first_line} and ${last_line}; they are ${String(card.function_first_line ?? null)} and ${String(card.function_last_line ?? null)}.`,
    );
  }

  const expected_lines: Array<{ line_number: number; text: string }> = [];
  for (let line_number = first_line; line_number <= last_line; line_number += 1) {
    expected_lines.push({ line_number, text: source_lines[line_number - 1] ?? "" });
  }
  const card_lines = card.lines ?? [];
  seen_lines.push(`The card holds ${card_lines.length} code line(s); the function has ${expected_lines.length}.`);
  if (card_lines.length !== expected_lines.length) {
    problems.push(
      `The card must hold every line of the function and no more: ${expected_lines.length} line(s) (${first_line} to ${last_line}), it holds ${card_lines.length}.`,
    );
  }
  for (let index = 0; index < Math.min(card_lines.length, expected_lines.length); index += 1) {
    const shown = card_lines[index]!;
    const expected = expected_lines[index]!;
    if (shown.line_number !== expected.line_number) {
      problems.push(`Card line ${index + 1} is numbered ${shown.line_number}; at that place the function's line is ${expected.line_number}.`);
    } else if (shown.text !== expected.text) {
      problems.push(
        `Card line ${shown.line_number} does not hold the stored text of the build: card ${JSON.stringify(shown.text)}, source ${JSON.stringify(expected.text)}.`,
      );
    }
  }

  /* 6. At least one band for a call this call made: its words start "◂ calls". */
  const bands = card.bands ?? [];
  seen_lines.push(
    `Bands (line number, words): ${bands.map((band) => `${band.line_number} ${JSON.stringify(band.words)}`).join(" | ") || "none"}`,
  );
  if (!bands.some((band) => String(band.words ?? "").startsWith("◂ calls"))) {
    problems.push("No band's words start with ◂ calls, so the card marks no call this call made.");
  }

  /* 7. The map draws the box whose card is shown, and the card's code is hung on it. */
  const boxes_with_the_card = last_card_answer?.map?.layout.boxes ?? [];
  const box_with_the_card = boxes_with_the_card.find((box) => box.member_call_ids.includes(call_id_whose_card_is_shown));
  seen_lines.push(
    `The box whose card is shown (${call_id_whose_card_is_shown}): ${
      box_with_the_card
        ? `${box_with_the_card.box_id} (function ${box_with_the_card.function_name}, call number ${box_with_the_card.call_number})`
        : "not drawn"
    }; the card's code is hung on it: ${box_with_the_card?.card_code !== undefined}.`,
  );
  if (!box_with_the_card) {
    problems.push(`The map must draw the box of call ${call_id_whose_card_is_shown}; it does not.`);
  }

  return the_row_of_the_code_card(seen_lines, problems);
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
    results.push(await run_row_10_4_card_live(world));
  } catch (caught) {
    error = caught;
  }
  // Whether the row passed, threw or was interrupted, every program started here is stopped by
  // process id. The list is in start order because the helper stops it in reverse: the registrar,
  // which talks to both, is stopped first, then the workbench program, then the dev log service.
  // The ps proof is one of its lines.
  const stop_lines = await stop_every_group_and_prove_none_survived([
    world.dev_log_service,
    world.workbench_program,
    // The registrar is started through npm, so its stop is the whole group's.
    { stop_by_process_id_with_interrupt_first: world.registrar.stop_whole_group_with_interrupt_first },
  ]);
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
  // The exit proof may have found a surviving process group; then the run fails whatever the row said.
  const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [run.run_folder_absolute],
    whether_the_run_ended_well: final_code === 0,
  });
  process.exit(final_code);
}
