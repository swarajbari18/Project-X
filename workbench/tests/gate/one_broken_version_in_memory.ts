/**
 * GT3: with an expected value deliberately made wrong, the test must fail.
 *
 * The broken version is made in memory, while the row loads the product: one named piece of
 * one product file's text is replaced by the wrong one, for that run only. Nothing on disk
 * changes, no copy of the project is made, and no saved copy of old code is read.
 *
 * A row is two different things in the code: a preparation part and its own expectation.
 * When a broken version is active, only a failure of the row's own expectation counts.
 * Every other error (a busy port, a missing file, a TypeError, a failed preparation) is
 * re-thrown raw, so the gate fails with its own message and never mistakes it for proof.
 *
 * This half of the helper runs inside the row, in the Workers pool or in plain tsx alike, so
 * it imports nothing of the file system. The loading half is
 * `load_one_broken_version_in_memory.ts`.
 */

export type OneBrokenVersionInMemory = {
  /** The product file, relative to the workbench folder. */
  file: string;
  /** The one named piece of its text that is replaced. It must occur exactly once in the file. */
  text: string;
  /** The wrong text that stands in its place for this run. */
  by: string;
  /**
   * How the piece sits in the file. An expression is wrapped so it still evaluates to itself;
   * a statement is kept a statement. Each form still proves that it ran.
   */
  piece: "expression" | "statement";
};

export const ENV_NAME_OF_THE_ONE_BROKEN_VERSION = "WB_ONE_BROKEN_VERSION_IN_MEMORY";

/** Printed by the replaced code itself, from whichever isolate it runs in. */
export const WORDS_PRINTED_WHEN_THE_REPLACED_CODE_RAN =
  "[one broken version] the replaced code RAN";

/** Printed only when the row's own expectation failed under the broken version. */
export const WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED =
  "[one broken version] THE ROW'S OWN EXPECTATION FAILED WITH:";

/** Printed when the row itself ran to its end, whatever it proved. */
export const WORDS_PRINTED_WHEN_THE_ROW_ENDED = "[one broken version] the row ended";

type GlobalWithTheBrokenVersionCounter = typeof globalThis & {
  __one_broken_version_runs?: number;
};

/**
 * The text the loader puts in place of the named piece. It counts its own running (so a
 * replaced piece that never ran can never look like a passing or a failing row), says so in
 * the output, and then is the wrong text the row names.
 */
export function the_text_that_stands_in(wanted: OneBrokenVersionInMemory): string {
  const count_it = `(globalThis as { __one_broken_version_runs?: number }).__one_broken_version_runs = ((globalThis as { __one_broken_version_runs?: number }).__one_broken_version_runs ?? 0) + 1`;
  const say_it = `console.log(${JSON.stringify(WORDS_PRINTED_WHEN_THE_REPLACED_CODE_RAN)})`;
  return wanted.piece === "expression"
    ? `(${count_it}, ${say_it}, (${wanted.by}))`
    : `${count_it}; ${say_it}; ${wanted.by}`;
}

export function read_the_one_broken_version_from_environment():
  | OneBrokenVersionInMemory
  | undefined {
  const raw =
    typeof process === "undefined"
      ? undefined
      : process.env[ENV_NAME_OF_THE_ONE_BROKEN_VERSION];
  if (!raw) {
    return undefined;
  }
  return JSON.parse(raw) as OneBrokenVersionInMemory;
}

export function is_a_broken_version_active(): boolean {
  return read_the_one_broken_version_from_environment() !== undefined;
}

function message_of(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs one row. Without a broken version, both parts must pass.
 *
 * With one, the preparation runs first and any failure of it is re-thrown raw. Then the row's
 * own expectation must fail; its words are printed. If it passes, that is an error: the broken
 * version proved nothing.
 *
 * `wanted` is handed in by the row: in plain tsx it reads the environment, and under the
 * Workers pool it reads the binding, because the host environment does not reach the pool.
 */
export async function run_one_row_with_its_broken_version(
  wanted: OneBrokenVersionInMemory | undefined,
  row: {
    prepare: () => Promise<void> | void;
    expect_the_row: () => Promise<void> | void;
  },
): Promise<void> {
  await row.prepare();
  if (!wanted) {
    await row.expect_the_row();
    console.log(WORDS_PRINTED_WHEN_THE_ROW_ENDED);
    return;
  }
  let failure: unknown;
  let whether_it_failed = false;
  try {
    await row.expect_the_row();
  } catch (error) {
    if (error instanceof TypeError) {
      // A TypeError is never the row's own words: it is a fault of the code, and the gate
      // fails with it raw.
      throw error;
    }
    whether_it_failed = true;
    failure = error;
  }
  if (!whether_it_failed) {
    console.log(WORDS_PRINTED_WHEN_THE_ROW_ENDED);
    throw new Error(
      `BROKEN VERSION DID NOT FAIL THE ROW: ${wanted.file} was replaced by ${JSON.stringify(wanted.by)}, and the row's own expectation still passed.`,
    );
  }
  console.log(
    `${WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED} ${message_of(failure)}`,
  );
  console.log(WORDS_PRINTED_WHEN_THE_ROW_ENDED);
}

/**
 * In a thread where the replaced code runs beside the row (plain tsx), the row can check the
 * count itself. Inside a Durable Object the count lives in another isolate; there the check
 * runner reads the printed RAN words instead.
 */
export function assert_the_replaced_code_ran_in_this_thread(
  wanted: OneBrokenVersionInMemory | undefined,
): void {
  if (!wanted) {
    return;
  }
  const runs = (globalThis as GlobalWithTheBrokenVersionCounter).__one_broken_version_runs ?? 0;
  if (runs === 0) {
    throw new Error(
      `BROKEN VERSION NEVER RAN: ${wanted.file} was loaded and its named piece was replaced, but the replaced code never ran, so the row proves nothing.`,
    );
  }
}

/**
 * What one child run of a row under its broken version proved, from its output alone.
 * This is how the Workers pool is read: it ends with exit code 0 even when the replaced code
 * never ran, so the printed RAN words, not the exit code, are the proof.
 */
export type WhatOneBrokenRunProved =
  | { kind: "the_row_passed_without_a_broken_version" }
  | { kind: "the_row_failed_by_its_own_expectation"; words_it_failed_with: string }
  | { kind: "the_broken_version_was_never_made"; raw_output: string }
  | { kind: "the_named_file_was_never_loaded"; raw_output: string }
  | { kind: "the_replaced_code_never_ran"; raw_output: string }
  | { kind: "the_broken_version_did_not_fail_the_row"; raw_output: string }
  | { kind: "the_gate_failed_with_its_own_raw_message"; raw_output: string };

const WORDS_OF_THE_LOADER_HAVING_REPLACED_THE_PIECE = "[one broken version] REPLACED once in";
const WORDS_OF_A_BROKEN_VERSION_THAT_WAS_NOT_MADE = "BROKEN VERSION NOT MADE";
const WORDS_OF_A_BROKEN_VERSION_THAT_DID_NOT_FAIL = "BROKEN VERSION DID NOT FAIL THE ROW";

/**
 * Every failure of a row's own expectation in the output, in the order printed. A spec with
 * several cases prints one per case, so the reader must pick the one its broken version belongs
 * to by the joint's words, never by taking the last or the first line of the file.
 */
export function every_rows_own_failure_words(output: string): string[] {
  return output
    .split("\n")
    .filter((line) => line.startsWith(WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED))
    .map((line) =>
      line.slice(WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED.length).trim(),
    );
}

export function decide_what_one_broken_run_proved(input: {
  exit_code: number | null;
  output: string;
  whether_a_broken_version_was_asked_for: boolean;
}): WhatOneBrokenRunProved {
  const { exit_code, output, whether_a_broken_version_was_asked_for } = input;
  const replaced = output.includes(WORDS_OF_THE_LOADER_HAVING_REPLACED_THE_PIECE);
  const ran = output.includes(WORDS_PRINTED_WHEN_THE_REPLACED_CODE_RAN);
  const rowsOwnFailure = output
    .split("\n")
    .find((line) => line.startsWith(WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED));
  if (output.includes(WORDS_OF_A_BROKEN_VERSION_THAT_WAS_NOT_MADE)) {
    return { kind: "the_broken_version_was_never_made", raw_output: output };
  }
  if (!whether_a_broken_version_was_asked_for) {
    return exit_code === 0
      ? { kind: "the_row_passed_without_a_broken_version" }
      : { kind: "the_gate_failed_with_its_own_raw_message", raw_output: output };
  }
  if (!replaced) {
    return output.includes(WORDS_PRINTED_WHEN_THE_ROW_ENDED)
      ? { kind: "the_named_file_was_never_loaded", raw_output: output }
      : { kind: "the_gate_failed_with_its_own_raw_message", raw_output: output };
  }
  if (!ran) {
    return { kind: "the_replaced_code_never_ran", raw_output: output };
  }
  if (rowsOwnFailure) {
    return {
      kind: "the_row_failed_by_its_own_expectation",
      words_it_failed_with: rowsOwnFailure
        .slice(WORDS_PRINTED_WHEN_THE_ROWS_OWN_EXPECTATION_FAILED.length)
        .trim(),
    };
  }
  if (exit_code === 0) {
    return { kind: "the_broken_version_did_not_fail_the_row", raw_output: output };
  }
  if (output.includes(WORDS_OF_A_BROKEN_VERSION_THAT_DID_NOT_FAIL)) {
    return { kind: "the_broken_version_did_not_fail_the_row", raw_output: output };
  }
  return { kind: "the_gate_failed_with_its_own_raw_message", raw_output: output };
}

/** One line for the report: what a run proved, in the helper's own words. */
export function words_of_what_one_broken_run_proved(proved: WhatOneBrokenRunProved): string {
  switch (proved.kind) {
    case "the_row_passed_without_a_broken_version":
      return "the row passed without a broken version";
    case "the_row_failed_by_its_own_expectation":
      return `the row failed by its own expectation: ${proved.words_it_failed_with}`;
    case "the_broken_version_was_never_made":
      return "the broken version was never made";
    case "the_named_file_was_never_loaded":
      return "the named file was never loaded";
    case "the_replaced_code_never_ran":
      return "the replaced code never ran";
    case "the_broken_version_did_not_fail_the_row":
      return "the broken version did not fail the row";
    case "the_gate_failed_with_its_own_raw_message":
      return "the gate failed with its own raw message";
  }
}

/**
 * A plain text as a vitest test-name pattern: every character a regex would read is escaped, so
 * `-t` matches exactly the text (a row id's `.` or `(` is a dot or a bracket, never a wildcard).
 */
export function escape_for_a_vitest_name_pattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
