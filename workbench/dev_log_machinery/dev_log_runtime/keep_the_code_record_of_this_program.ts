import {
  copy_a_value_for_a_line,
  take_the_unsent_values_of_this_program,
} from "./copy_a_value_for_a_line";
import { program_prefix_of_this_isolate } from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import type {
  DevLogCodeRecordFunctionRow,
  DevLogPlaceRow,
  DevLogValuePiece,
} from "./types_for_dev_log_line_and_envelope";

/**
 * DL38: the code record of this build, held by the running program.
 *
 * Two things are held here, keyed as the stored rows are (:776):
 *
 * - the record the build step wrote into the copy as `THE_CODE_RECORD_OF_THIS_BUILD` (file
 *   texts, functions and places), handed over once by the entry copy;
 * - the start-up values: the names and values of each watched file's top-level variables, as
 *   they are when that file has finished loading. The mark step appends one call to
 *   `remember_the_startup_values_of_one_loaded_file` at the end of each watched file, after the
 *   file's own statements, so the file has loaded when it runs.
 *
 * The value is TAKEN at load and kept as it was taken; it is COPIED and hidden at send time,
 * inside the recording's secret-hiding scope, with the same copier and the same hiding a line
 * value gets (table 1.3, DL30) - field-name hiding and the program's own secret values need that
 * scope, which is open only while a recording runs. It is kept keyed (file, name), and stays
 * until the dev log service has kept it: the push sends it when an answer says the build's code
 * record is not kept, and marks it sent only when every piece of it was accepted.
 */

/** The code record of one build as the running program holds it. */
export type CodeRecordOfOneBuildHeldByTheProgram = {
  build: string;
  file_texts: Array<{ build: string; file: string; text: string }>;
  functions: Array<DevLogCodeRecordFunctionRow & { build: string }>;
  places: DevLogPlaceRow[];
};

/** One start-up value copied for sending: a top-level name of one file and its text. */
export type StartupValueOfOneFile = {
  file: string;
  name: string;
  text: string;
};

/**
 * The fault a gate row switches on to prove its check: the capture is the real one, with one
 * law broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type StartupValueFaultForOneGateRow = "none" | "capture_nothing";

let startup_value_fault_for_the_gate_row: StartupValueFaultForOneGateRow = "none";

export function switch_the_startup_value_fault_for_one_gate_row(
  fault: StartupValueFaultForOneGateRow,
): void {
  startup_value_fault_for_the_gate_row = fault;
}

let the_code_record_of_this_build: CodeRecordOfOneBuildHeldByTheProgram | undefined;

/** The start-up values not sent yet, keyed by file and name (one row each, :776). */
const startup_values_taken_at_load = new Map<
  string,
  { file: string; name: string; value: unknown }
>();

function key_of_one_startup_value(file: string, name: string): string {
  return `${file}\u0000${name}`;
}

/**
 * The entry copy hands the build's static record over, beside the place table's call. The
 * record is the build's: a later call changes nothing it holds (:776, first write wins).
 */
export function remember_the_code_record_of_this_program(
  record: CodeRecordOfOneBuildHeldByTheProgram,
): void {
  if (!the_code_record_of_this_build) {
    the_code_record_of_this_build = record;
  }
}

/* ---------- the texts of values already sent, so a mark still resolves ---------- */

/**
 * A line value that was stored and sent keeps its number in this run's copy state, so a later
 * copy of the same text is given that same number - and the number is no longer among the
 * unsent values. The texts of the values this isolate sends are kept here by number, for the
 * current program and run only, so such a mark still resolves to its text.
 */
let texts_of_values_sent: {
  program: string;
  run: string;
  text_by_value_number: Map<number, string>;
} = { program: "", run: "", text_by_value_number: new Map() };

/** The run the copy state is for, written as `copy_a_value_for_a_line` writes it. */
function run_key_of_this_recording(): string {
  const context = read_watched_recording_context();
  if (!context) {
    return "no-recording";
  }
  return context.which_watched_recording_tier === "tier_1"
    ? `tier1:${context.recording_key_for_tier_1}`
    : `tier2:${context.ephemeral_watch_key_for_tier_2}`;
}

function sent_value_texts_of_this_program_and_run(): Map<number, string> {
  const program = program_prefix_of_this_isolate();
  const run = run_key_of_this_recording();
  if (texts_of_values_sent.program !== program || texts_of_values_sent.run !== run) {
    texts_of_values_sent = { program, run, text_by_value_number: new Map() };
  }
  return texts_of_values_sent.text_by_value_number;
}

/**
 * The push calls this with the values of a delivery before it sends them: every value's text is
 * kept by its number, so a mark made later for the same text resolves even after the value was
 * marked sent.
 */
export function remember_the_texts_of_values_being_sent(
  pieces: readonly DevLogValuePiece[],
): void {
  const text_by_number = sent_value_texts_of_this_program_and_run();
  const pieces_by_number = new Map<number, DevLogValuePiece[]>();
  for (const piece of pieces) {
    pieces_by_number.set(piece.value_number, [
      ...(pieces_by_number.get(piece.value_number) ?? []),
      piece,
    ]);
  }
  for (const [value_number, its_pieces] of pieces_by_number) {
    text_by_number.set(
      value_number,
      [...its_pieces]
        .sort((left, right) => left.piece - right.piece)
        .map((piece) => piece.text)
        .join(""),
    );
  }
}

/**
 * A text as the copier made it, made whole. A text over the inline limit became a stored value
 * mark; the record store keeps the text itself, so the mark is read back to the whole text from
 * the values not sent yet, or from the texts of values already sent. A mark that cannot be
 * resolved stays as it is, never lost.
 */
function text_with_the_whole_value(text: string): string {
  const mark = /^\{"\$stored_value":(\d+)\}$/.exec(text);
  if (!mark) {
    return text;
  }
  const value_number = Number(mark[1]);
  const not_sent = take_the_unsent_values_of_this_program().find(
    (value) => value.value_number === value_number,
  );
  if (not_sent) {
    return not_sent.text;
  }
  return sent_value_texts_of_this_program_and_run().get(value_number) ?? text;
}

/**
 * The mark step's call at the end of one watched file: takes that file's top-level names and
 * values, once, after the file has loaded. A name already taken is not taken again (the first
 * capture of a row stands, :776). Under the gate fault nothing is taken.
 */
export function remember_the_startup_values_of_one_loaded_file(
  file: string,
  values: Record<string, unknown>,
): void {
  if (startup_value_fault_for_the_gate_row === "capture_nothing") {
    return;
  }
  for (const [name, value] of Object.entries(values)) {
    const key = key_of_one_startup_value(file, name);
    if (startup_values_taken_at_load.has(key)) {
      continue;
    }
    startup_values_taken_at_load.set(key, { file, name, value });
  }
}

/**
 * Copies the start-up values not sent yet, at send time: the same copier and the same hiding a
 * line value gets, inside the recording's secret-hiding scope. The value copied is the one taken
 * when the file finished loading; nothing is read from the file again.
 */
export function copy_the_startup_values_not_sent_yet(): StartupValueOfOneFile[] {
  const copied: StartupValueOfOneFile[] = [];
  for (const held of startup_values_taken_at_load.values()) {
    copied.push({
      file: held.file,
      name: held.name,
      text: text_with_the_whole_value(copy_a_value_for_a_line(held.value, held.name)),
    });
  }
  return copied;
}

/** The static record the entry copy handed over, or nothing when it has not run. */
export function read_the_code_record_of_this_program():
  | CodeRecordOfOneBuildHeldByTheProgram
  | undefined {
  return the_code_record_of_this_build;
}

/** Drops the start-up values whose every piece the dev log service accepted. */
export function mark_these_startup_values_sent(
  values: ReadonlyArray<{ file: string; name: string }>,
): void {
  for (const value of values) {
    startup_values_taken_at_load.delete(key_of_one_startup_value(value.file, value.name));
  }
}
