/**
 * 10.4-card and 10.4-card-no-record: the code block of one call's card comes from the stored
 * code record of the attempt's build, never from the file as it is now; and a run saved before
 * piece 10.4 says exactly that its code was not kept, with no code block.
 *
 * Law, low_level_spec.md:
 *  - the poll request (:1107): `call_id_whose_card_is_shown` is "The call whose card is
 *    shown. When set, the answer carries `code_of_the_card_shown` for it (from piece 10.4)."
 *  - the poll answer (:1129): "Present only when the request sets `call_id_whose_card_is_shown`:
 *    `build`, `file`, the function's first and last line, the stored text of those lines each
 *    with its number, and the bands for that call's recorded moments, each band a line number
 *    and its words. A band's line number is its moment's place row's line; a kind adds no field
 *    of its own for it."
 *  - table 1.4 (:344-345): `function_went_in` carries `called_at_line`, "the line of the call
 *    expression in the caller's file, absent for the first call of a recording";
 *    `function_came_out` carries `left_from_line`, "the line of the return or throw that ran,
 *    or the function's last line when it ran off its end".
 *  - screen 11.11-12 (:1839-1840): "◂ calls N" sits on the called call's `called_at_line`,
 *    "◂ came out" on this call's `left_from_line`; and "A card whose run has no code record, as
 *    every run saved before piece 10.4, says exactly: This attempt ran before the workbench
 *    kept its code. It has no code block."
 *  - WB21 (:488): the card shows the source as it was when the attempt ran, from the code
 *    record of that build.
 * Piece rows: implementation_pieces.md :952-953.
 *
 * One kept attempt of the Bloom story is made the gate's own way (as 10.2-places-after-restart):
 * the Bloom story's place rows are stored with its lines, the code record of the build is kept
 * through the real dev log service into the gate's CODE_RECORD_OF_ONE_BUILD object, and the poll
 * draws the card of call 1. The file the record names is on disk in its edited text, one line of
 * it changed after the build (`tests/gate/card_of_one_call_sample.ts`): the card must hold the
 * stored build's text, not the text the file has now.
 *
 * Every fault switch is looked up at run time, so a row whose switch is not written yet fails
 * with its own words, never with a module-load crash.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import the_sample_file_text_on_disk from "./card_of_one_call_sample.ts?raw";

import type {
  DevLogBatchEnvelope,
  DevLogCodeRecordPart,
  DevLogLineRow,
  DevLogPlaceRow,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import * as the_map_layout_module from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import * as the_screen_payload_module from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import * as the_poll_module from "../../workbench_program/assemble_poll_tick_response_for_browser";
import workbenchProgram from "../../workbench_program/serve_workbench_program_worker";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";
import {
  a_delivery,
  a_line,
  append_a_delivery,
  record_a_marked_attempt_row,
  type GateEnvForSeeding,
} from "./harness_for_run_store_rows";

const gate_env = env as unknown as GateEnvForSeeding;

const THE_PART = "Situation Registrar";
const THE_PROGRAM = "gate-program-";
const THE_CALL = "1";
const THE_CHILD_CALL = "2";
const THE_FUNCTION = "handle_registrar_watched_request";
const THE_CLASS = "SituationRegistrar";
/** The one file of the build, relative to the workbench folder (the poll program's folder). */
const THE_FILE = "tests/gate/card_of_one_call_sample.ts";
const THE_FIRST_LINE = 10;
const THE_LAST_LINE = 24;
/** The line of the call to the child, read by the "◂ calls" band. */
const THE_CHILD_CALL_LINE = 14;
/** The line of the return that ran, read by the "◂ came out" band. */
const THE_CAME_OUT_LINE = 20;

/** Screen 11.12 (:1840), word for word. */
const THE_NO_RECORD_WORDS = "This attempt ran before the workbench kept its code.";

/* ---------- the file of the build, and the edited file on disk ----------------- */

function one_line_of_the_file(n: number, whether_edited: boolean): string {
  return n === THE_CHILD_CALL_LINE && whether_edited
    ? `export const line_${n} = "the file was edited after the build";`
    : `export const line_${n} = "the text of line ${n}";`;
}

/** The file as the build stored it, before the edit. */
function the_file_text(): string {
  return Array.from({ length: 30 }, (_, index) => one_line_of_the_file(index + 1, false)).join("\n") + "\n";
}

/* ---------- the place rows of the Bloom story attempt ------------------------- */

function a_place(place_number: number, line: number, name: string, kind_word: string): DevLogPlaceRow {
  return {
    place_number,
    file: THE_FILE,
    line,
    function_name: THE_FUNCTION,
    class_name: THE_CLASS,
    name,
    kind_word,
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  };
}

/**
 * Place 1 is where call 1 went in; place 2 is the call expression of call 2 inside call 1;
 * place 3 is the return of call 1. Each is a real place row of the build.
 */
const THE_PLACES: DevLogPlaceRow[] = [
  a_place(1, 11, THE_FUNCTION, "function_went_in"),
  a_place(2, THE_CHILD_CALL_LINE, "accept_situation_write", "function_went_in"),
  a_place(3, THE_CAME_OUT_LINE, "return", "function_came_out"),
];

/** The moments call 1 recorded: it went in, it called call 2, and it came out. */
function the_moments_of_call_1(): DevLogLineRow[] {
  return [
    a_line({
      number: 1,
      moment: "function_went_in",
      call: THE_CALL,
      called_by: "0",
      position: "0",
      place: 1,
      program: THE_PROGRAM,
      data: { given: "" },
    }),
    a_line({
      number: 2,
      moment: "function_went_in",
      call: THE_CHILD_CALL,
      called_by: THE_CALL,
      position: "1",
      place: 2,
      program: THE_PROGRAM,
      data: { given: "", called_at_line: THE_CHILD_CALL_LINE },
    }),
    a_line({
      number: 3,
      moment: "function_came_out",
      call: THE_CHILD_CALL,
      called_by: THE_CALL,
      position: "2",
      place: 2,
      program: THE_PROGRAM,
      data: { answer: "saved" },
    }),
    a_line({
      number: 4,
      moment: "function_came_out",
      call: THE_CALL,
      called_by: "0",
      position: "3",
      place: 3,
      program: THE_PROGRAM,
      data: { answer: "done", left_from_line: THE_CAME_OUT_LINE },
    }),
  ];
}

/* ---------- one kept attempt, and its build's code record --------------------- */

async function seed_one_kept_attempt(options: {
  row_id: string;
  thing_name: string;
  recording_key: string;
  build: string;
}): Promise<void> {
  await record_a_marked_attempt_row(gate_env, options.thing_name, options.recording_key);
  const appended = await append_a_delivery(
    gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(options.recording_key)),
    a_delivery(the_moments_of_call_1(), {
      recording_key: options.recording_key,
      program: THE_PROGRAM,
      part: THE_PART,
      build: options.build,
      places: THE_PLACES,
    }),
  );
  if (!appended.ok) {
    throw new Error(
      `${options.row_id}: seeding the kept attempt of the Bloom story failed (${appended.status}: ${await appended.text()}).`,
    );
  }
}

/**
 * Keeps the build's code record through the real dev log service, the way a watched run's
 * delivery does: one file text, the function's row with its end line, and the places.
 */
async function keep_the_code_record_of_the_build(options: {
  row_id: string;
  recording_key: string;
  build: string;
  file_text: string;
}): Promise<void> {
  const code_record: DevLogCodeRecordPart = {
    build: options.build,
    file: THE_FILE,
    file_text: options.file_text,
    file_text_piece: 0,
    file_text_pieces: 1,
    functions: [
      {
        file: THE_FILE,
        function_name: THE_FUNCTION,
        class_name: THE_CLASS,
        start_line: THE_FIRST_LINE,
        end_line: THE_LAST_LINE,
      },
    ],
    places: THE_PLACES,
    startup_values: [],
  };
  const envelope: DevLogBatchEnvelope = {
    wire_version: 2,
    recording: {
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: options.recording_key,
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: options.row_id,
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "gate",
      trigger_words_for_temporary_run: "",
    },
    build: options.build,
    part: THE_PART,
    program: THE_PROGRAM,
    places: THE_PLACES,
    hangs_under: { call: "0", position: 0 },
    delivery_number: 2,
    lines: [],
    values: [],
    code_record,
  };
  const service = (env as unknown as { DEV_LOG_SERVICE: { fetch: typeof fetch } }).DEV_LOG_SERVICE;
  const answer = await service.fetch(
    new Request("https://dev-log-service/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(envelope),
    }),
  );
  if (!answer.ok) {
    throw new Error(
      `${options.row_id}: the dev log service refused the code record of the build (${answer.status}: ${await answer.text()}).`,
    );
  }
  const kept = (await answer.json()) as { code_record_of_this_build_is_kept?: boolean };
  if (kept.code_record_of_this_build_is_kept !== true) {
    throw new Error(
      `${options.row_id}: the dev log service must keep the code record of the build it was sent; it answered ${JSON.stringify(kept)}.`,
    );
  }
}

/* ---------- the poll, and the card it answers --------------------------------- */

type CardShownForGate = {
  build?: string;
  file?: string;
  function_first_line?: number;
  function_last_line?: number;
  lines?: Array<{ line_number: number; text: string }>;
  bands?: Array<{ line_number: number; words: string }>;
  words?: string;
};

type CardBlockForGate = { heading?: string; text?: string };

type BoxForGate = { box_id?: string; card_blocks?: CardBlockForGate[] };

type PollAnswerForCard = {
  code_of_the_card_shown?: CardShownForGate;
  run_map_layout_slice?: { layout?: { boxes?: BoxForGate[] } };
};

/** One real poll through the workbench program's own handler, with call 1's card shown. */
async function poll_with_the_card_of_call_1(recording_key: string): Promise<PollAnswerForCard> {
  const response = await workbenchProgram.fetch(
    new Request("http://bench.test/workbench/poll_tick", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        poll_client_request_version: 1,
        which_screen_is_visible: "run_tab",
        whether_home_rows_are_frozen: false,
        laptop_time_zone_for_civil_day: "UTC",
        open_watch_tabs: [
          {
            which_watched_recording_tier: "tier_1",
            recording_key_for_tier_1: recording_key,
            display_line_number_after_which_to_read: 0,
            client_known_line_identities: [],
          },
        ],
        call_id_whose_card_is_shown: THE_CALL,
      }),
    }),
    env as never,
  );
  if (response.status !== 200) {
    throw new Error(
      `10.4-card: the poll with call_id_whose_card_is_shown must answer 200; it answered ${response.status}: ${await response.text()}.`,
    );
  }
  return (await response.json()) as PollAnswerForCard;
}

function the_boxes_of(answer: PollAnswerForCard): BoxForGate[] {
  return answer.run_map_layout_slice?.layout?.boxes ?? [];
}

function assert_the_card_of_call_1_holds_the_stored_build(
  answer: PollAnswerForCard,
  expected: { build: string; file_text: string },
): void {
  const boxes = the_boxes_of(answer);
  if (!boxes.some((box) => box.box_id === THE_CALL)) {
    throw new Error(
      `10.4-card: the poll must draw box 1 of the Bloom attempt; the boxes are ${JSON.stringify(boxes.map((box) => box.box_id ?? null))}.`,
    );
  }
  const card = answer.code_of_the_card_shown;
  if (!card || typeof card !== "object") {
    throw new Error(
      `10.4-card: the poll answer must carry code_of_the_card_shown when the request sets call_id_whose_card_is_shown (:1107, :1129); it has ${JSON.stringify(card ?? null)}.`,
    );
  }
  if (card.build !== expected.build) {
    throw new Error(
      `10.4-card: the card's build must be the attempt's build ${JSON.stringify(expected.build)}; it is ${JSON.stringify(card.build ?? null)}.`,
    );
  }
  if (card.file !== THE_FILE) {
    throw new Error(
      `10.4-card: the card's file must be the function's file ${JSON.stringify(THE_FILE)}; it is ${JSON.stringify(card.file ?? null)}.`,
    );
  }
  if (card.function_first_line !== THE_FIRST_LINE || card.function_last_line !== THE_LAST_LINE) {
    throw new Error(
      `10.4-card: the card's function first and last lines must be ${THE_FIRST_LINE} and ${THE_LAST_LINE}, the stored function row's lines; they are ${String(card.function_first_line)} and ${String(card.function_last_line)}.`,
    );
  }
  const the_stored_lines = expected.file_text
    .split("\n")
    .slice(THE_FIRST_LINE - 1, THE_LAST_LINE)
    .map((text, index) => ({ line_number: THE_FIRST_LINE + index, text }));
  if (JSON.stringify(card.lines) !== JSON.stringify(the_stored_lines)) {
    throw new Error(
      `10.4-card: the card's numbered lines must be every line of the function, in order, with the stored text of the build; it has ${JSON.stringify(card.lines ?? null)}.`,
    );
  }
  const the_expected_bands = [
    { line_number: THE_CHILD_CALL_LINE, words: `◂ calls ${THE_CHILD_CALL}` },
    { line_number: THE_CAME_OUT_LINE, words: "◂ came out" },
  ];
  const the_bands = [...(card.bands ?? [])].sort((left, right) => left.line_number - right.line_number);
  if (JSON.stringify(the_bands) !== JSON.stringify(the_expected_bands)) {
    throw new Error(
      `10.4-card: the card's bands must be one for each recorded moment of call 1, ${JSON.stringify(the_expected_bands)}; it has ${JSON.stringify(card.bands ?? null)}.`,
    );
  }
}

/**
 * The stored build against the edited file: the file on disk has changed one line of the
 * function since the build, so a card that reads it now cannot hold the stored text.
 */
async function the_card_holds_the_stored_build_not_the_edited_file(options: {
  recording_key: string;
  build: string;
  file_text: string;
}): Promise<void> {
  assert_the_card_of_call_1_holds_the_stored_build(await poll_with_the_card_of_call_1(options.recording_key), options);
  // The sample file as it stands on disk, read at build time by Vite's `?raw` import (the
  // Workers pool's node:fs is a stub): it is the edited file, so reading it now cannot be
  // told from the stored build.
  const on_disk = the_sample_file_text_on_disk.split("\n");
  const stored = options.file_text.split("\n");
  if (on_disk[THE_CHILD_CALL_LINE - 1] === stored[THE_CHILD_CALL_LINE - 1]) {
    throw new Error(
      `10.4-card: the file on disk must be the edited file, or reading it now cannot be told from the stored build; line ${THE_CHILD_CALL_LINE} is ${JSON.stringify(on_disk[THE_CHILD_CALL_LINE - 1])} in both.`,
    );
  }
  assert_the_card_of_call_1_holds_the_stored_build(await poll_with_the_card_of_call_1(options.recording_key), options);
}

/* ---------- a run saved before piece 10.4 ------------------------------------- */

function the_card_words_and_code_line_count(answer: PollAnswerForCard): {
  words: string[];
  code_line_count: number;
} {
  const words: string[] = [];
  let code_line_count = 0;
  const card = answer.code_of_the_card_shown;
  if (card) {
    for (const [key, value] of Object.entries(card as Record<string, unknown>)) {
      if (key === "build" || key === "file" || key === "lines" || key === "bands") {
        continue;
      }
      if (typeof value === "string") {
        words.push(value);
      }
    }
    code_line_count += card.lines?.length ?? 0;
    code_line_count += card.bands?.length ?? 0;
  }
  for (const block of the_boxes_of(answer).find((box) => box.box_id === THE_CALL)?.card_blocks ?? []) {
    words.push(String(block.heading ?? ""));
    words.push(String(block.text ?? ""));
  }
  return { words: words.map((one) => one.trim()), code_line_count };
}

function assert_the_card_says_the_code_was_not_kept(answer: PollAnswerForCard): void {
  const { words, code_line_count } = the_card_words_and_code_line_count(answer);
  const changed = words.filter((one) => one.includes("has changed since"));
  if (changed.length > 0) {
    throw new Error(
      `10.4-card-no-record: the card must not say the file has changed for a run saved before piece 10.4; it says ${JSON.stringify(changed)}.`,
    );
  }
  if (!words.includes(THE_NO_RECORD_WORDS)) {
    throw new Error(
      `10.4-card-no-record: the card must say exactly ${JSON.stringify(THE_NO_RECORD_WORDS)}; it says ${JSON.stringify(words)}.`,
    );
  }
  if (code_line_count > 0) {
    throw new Error(
      `10.4-card-no-record: the card must have no code block; it carries ${code_line_count} code line(s) or band(s).`,
    );
  }
  const code_heading = words.find((one) => one !== THE_NO_RECORD_WORDS && /code/i.test(one));
  if (code_heading !== undefined) {
    throw new Error(
      `10.4-card-no-record: the card must have no code block; it draws ${JSON.stringify(code_heading)}.`,
    );
  }
}

/* ---------- the product's fault switch, and the broken version ---------------- */

type CardFaultForOneGateRow =
  | "none"
  | "read_the_file_as_it_is_now"
  | "show_file_changed_or_empty_block";

/**
 * The fault switch the card code exports for one gate row. It is read by name at run time from
 * the modules the card is built in: while the product does not export it yet, the row says so in
 * its own words and fails, never at module load.
 */
function the_card_fault_switch(row_id: string): (fault: CardFaultForOneGateRow) => void {
  for (const module_of_the_product of [
    the_poll_module,
    the_screen_payload_module,
    the_map_layout_module,
  ]) {
    const found = (module_of_the_product as Record<string, unknown>)[
      "switch_the_card_fault_for_one_gate_row"
    ];
    if (typeof found === "function") {
      return found as (fault: CardFaultForOneGateRow) => void;
    }
  }
  throw new Error(
    `${row_id}: the product has no fault switch switch_the_card_fault_for_one_gate_row yet, so the row's broken version cannot be proved.`,
  );
}

/** Runs the check, then the same check with the fault on: it must fail by the row's own words. */
async function the_broken_version_must_fail_by_its_own_words(options: {
  switch_it: (fault: CardFaultForOneGateRow) => void;
  the_fault: CardFaultForOneGateRow;
  holds: () => Promise<void>;
  first_words_of_the_rows_own_failures: readonly string[];
  the_broken_version_in_words: string;
}): Promise<void> {
  options.switch_it(options.the_fault);
  let the_broken_version_failed = false;
  try {
    await options.holds();
  } catch (error) {
    count_the_broken_version_failed_only_by_the_rows_own_words(
      error,
      options.first_words_of_the_rows_own_failures,
    );
    the_broken_version_failed = true;
  } finally {
    options.switch_it("none");
  }
  if (!the_broken_version_failed) {
    throw new Error(
      `The broken version, ${options.the_broken_version_in_words}, passed, so the fault ${options.the_fault} is missing or does nothing and the check proves nothing.`,
    );
  }
}

/* ---------- the rows --------------------------------------------------------- */

describe("the code block of one call's card", () => {
  it("10.4-card: the card of call 1 holds the stored build's text and one band per recorded moment, also with the file edited", async () => {
    const recording_key = "card-of-one-call-with-record";
    const build = "build-of-one-bloom-attempt-kept";
    await seed_one_kept_attempt({ row_id: "10.4-card", thing_name: "10.4-card", recording_key, build });
    await keep_the_code_record_of_the_build({ row_id: "10.4-card", recording_key, build, file_text: the_file_text() });
    const the_check = () =>
      the_card_holds_the_stored_build_not_the_edited_file({ recording_key, build, file_text: the_file_text() });
    await the_check();
    await the_broken_version_must_fail_by_its_own_words({
      switch_it: the_card_fault_switch("10.4-card"),
      the_fault: "read_the_file_as_it_is_now",
      holds: the_check,
      first_words_of_the_rows_own_failures: [
        "10.4-card: the poll must draw box 1",
        "10.4-card: the poll answer must carry code_of_the_card_shown",
        "10.4-card: the card's build",
        "10.4-card: the card's file",
        "10.4-card: the card's function first and last lines",
        "10.4-card: the card's numbered lines",
        "10.4-card: the card's bands",
        "10.4-card: the file on disk must be the edited file",
      ],
      the_broken_version_in_words: "the card reading the file as it is now on disk instead of the stored build",
    });
  });

  it("10.4-card-no-record: a run saved before piece 10.4 says exactly that its code was not kept, with no code block", async () => {
    const recording_key = "card-of-one-call-before-10-4";
    const build = "build-of-an-attempt-saved-before-10-4";
    await seed_one_kept_attempt({ row_id: "10.4-card-no-record", thing_name: "10.4-card-no-record", recording_key, build });
    const the_check = async (): Promise<void> =>
      assert_the_card_says_the_code_was_not_kept(await poll_with_the_card_of_call_1(recording_key));
    await the_check();
    await the_broken_version_must_fail_by_its_own_words({
      switch_it: the_card_fault_switch("10.4-card-no-record"),
      the_fault: "show_file_changed_or_empty_block",
      holds: the_check,
      first_words_of_the_rows_own_failures: [
        "10.4-card-no-record: the card must not say the file has changed",
        "10.4-card-no-record: the card must say exactly",
        "10.4-card-no-record: the card must have no code block",
      ],
      the_broken_version_in_words:
        "the card showing the changed sentence or an empty code block for a run with no record",
    });
  });
});
