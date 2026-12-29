/**
 * The shapes that travel from a watched program to the dev log service, and from the dev log
 * service to the workbench program. One line is one moment of table 1.4. A line never holds a
 * value inline that is too large or too secret: it holds a stored value mark, and the values of
 * the delivery hold the text, cut into pieces.
 */

export type WhichWatchedRecordingTier = "tier_1" | "tier_2";

/**
 * One line of table 1.2: the fields every line holds. `program` is the sending program's prefix,
 * which carries the start id of its isolate. `number` counts the lines of that program from 1,
 * with no gaps among the numbers made. `place` is a number in the place table of its build, 0 for
 * machinery. `call` and `called_by` are call ids. `position` is DL11's order inside the call.
 * `data` holds the fields of table 1.4; a value too large to sit inline is a stored value mark.
 */
export type DevLogLineRow = {
  program: string;
  number: number;
  moment: string;
  place: number;
  call: string;
  called_by: string;
  position: string;
  time: number;
  data: Record<string, unknown>;
};

/**
 * What the runtime knows about the recording it is inside. It travels on every delivery so the
 * service can route the lines without asking a ledger. `trigger_words_for_temporary_run` is the
 * method and path of the request that opened a temporary run, such as `POST /situation/accept_write`,
 * or the component-declared alarm trigger words and situation id for a retry alarm that no story
 * started (fallback `alarm retry`); it is empty for a kept run.
 */
export type WatchedRecordingContextSnapshot = {
  which_watched_recording_tier: WhichWatchedRecordingTier;
  recording_key_for_tier_1: string;
  ephemeral_watch_key_for_tier_2: string;
  thing_name_for_home_row: string;
  attempt_number_for_thing: number;
  how_this_run_was_started_when_known: string;
  trigger_words_for_temporary_run: string;
};

/**
 * One place of a build's place table: where in the source a line was made, and what the source
 * said there. The build step numbers the places and writes the table into the copy.
 */
export type DevLogPlaceRow = {
  place_number: number;
  file: string;
  line: number;
  function_name: string;
  class_name: string;
  name: string;
  kind_word: string;
  source_text_of_the_test: string;
  written_types: string;
  written_inside: string;
  asks_an_ai_model: boolean;
};

/** One piece of one stored value's text (DL15). */
export type DevLogValuePiece = {
  program: string;
  value_number: number;
  piece: number;
  pieces: number;
  text: string;
};

/**
 * One function of one build's code record: keyed by its file, function name, class name and
 * start line, holding the line where it ends (low_level_spec.md :776).
 */
export type DevLogCodeRecordFunctionRow = {
  file: string;
  function_name: string;
  class_name: string;
  start_line: number;
  end_line: number;
};

/** One piece of one start-up value's text, copied by table 1.3 and hidden by DL30 (DL38). */
export type DevLogStartupValuePiece = {
  name: string;
  text: string;
  piece: number;
  pieces: number;
};

/**
 * The code record part one delivery carries: one file of one build (DL38, :776). The file text
 * and each start-up value travel in pieces of their own (`file_text_piece` of `file_text_pieces`
 * when it carries a file text; a start-up value names its own place), so a large text is never cut
 * inside a character and one delivery stays within 2 MiB (DL15).
 */
export type DevLogCodeRecordPart = {
  build: string;
  file: string;
  file_text: string;
  file_text_piece: number;
  file_text_pieces: number;
  functions: DevLogCodeRecordFunctionRow[];
  places: DevLogPlaceRow[];
  startup_values: DevLogStartupValuePiece[];
};

/**
 * One delivery to the dev log service. `wire_version` is 2 from piece 10.2. `recording` names the
 * run; `build`, `part` and `program` name the build and the sending isolate; `places` carries the
 * place rows this delivery's lines use; `hangs_under` is where this program's first call hangs
 * under the calling program; `delivery_number` counts deliveries in one program's run;
 * `values` carries each different stored value once per program, as pieces; `dropped_before`
 * says how many lines were dropped and why (DL39); `last` closes the run; `code_record` carries
 * one file of the build's code record when the service said it is not kept (DL38).
 */
export type DevLogBatchEnvelope = {
  wire_version: 2;
  recording: WatchedRecordingContextSnapshot;
  build: string;
  part: string;
  program: string;
  places: DevLogPlaceRow[];
  hangs_under: { call: string; position: number };
  delivery_number: number;
  lines: DevLogLineRow[];
  values: DevLogValuePiece[];
  dropped_before?: { how_many_lines: number; why: string };
  last?: { lines_made: number };
  code_record?: DevLogCodeRecordPart;
};

/** What the dev log service answers when it accepted a delivery. */
export type BatchAcceptanceBody = {
  accepted_line_count: number;
  which_watched_recording_tier: WhichWatchedRecordingTier;
  recording_key_for_tier_1?: string;
  ephemeral_watch_key?: string;
  /** True when the service holds the code record of the delivery's build (:756). */
  code_record_of_this_build_is_kept: boolean;
  warnings?: string[];
};

/**
 * The symbol key of the member the mark step adds inside a watched class: it hands the copier the
 * class's #private fields, which outside code cannot read otherwise. The member changes nothing
 * the class does.
 */
export const SYMBOL_KEY_OF_THE_PRIVATE_FIELDS_READER = "workbench.private.fields.of.an.object";

/** The one key of a stored value mark: `{ "$stored_value": 7 }`. */
export const KEY_OF_A_STORED_VALUE_MARK = "$stored_value";

export function stored_value_mark(value_number: number): {
  [KEY_OF_A_STORED_VALUE_MARK]: number;
} {
  return { [KEY_OF_A_STORED_VALUE_MARK]: value_number };
}

export function value_number_of_a_stored_value_mark(
  value: unknown,
): number | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 1) {
    return undefined;
  }
  const number = record[KEY_OF_A_STORED_VALUE_MARK];
  return typeof number === "number" ? number : undefined;
}
