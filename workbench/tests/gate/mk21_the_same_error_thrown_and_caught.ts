import path from "node:path";
import { fileURLToPath } from "node:url";

import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { register_the_one_broken_version_hooks_for_plain_tsx } from "./load_one_broken_version_in_memory";
import {
  assert_the_replaced_code_ran_in_this_thread,
  read_the_one_broken_version_from_environment,
  run_one_row_with_its_broken_version,
} from "./one_broken_version_in_memory";
import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/**
 * MK21 (low_level_spec.md:1390): the error is thrown on line 72 and caught on line 77; the row
 * reads the stored threw and caught rows: the same error `#1` in both.
 *
 * Table 1.4 (:360): "threw, caught | error". Both lines copy the same error object, and an
 * object keeps the number the copy gave it first (table 1.3), so both texts are equal and carry
 * the same `#1`. The sample's `CardError` is a class of its own, so its copy shows its class
 * and number beside the error's own text.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk21_the_same_error_thrown_and_caught.ts`) with the broken
 * version in `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product
 * with one named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/**
 * The sample: a class of error, and one function that throws it on line 72 and catches it on
 * line 77. The lines before the function are padding: comments make no moment, so nothing is
 * copied before the throw and the error is object #1.
 */
export const MK21_SAMPLE_SOURCE = `class CardError extends Error {
  readonly card: string;
  constructor(card: string) {
    super(\`card refused: \${card}\`);
    this.card = card;
  }
}

// The throw sits on line 72 and the catch on line 77, the lines the law names (:1390).
// The lines below are padding on purpose: a comment can make no moment and copy no
// object, so the error thrown is object #1, and the throw and the catch copy it under
// that same number.
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
//
export function use(cards: number): void {
  try {
    if (cards > 0) {
      throw new CardError("first card");
    }
    cards += 1;
    cards += 2;
  }
  catch (error) {
    cards = error instanceof CardError ? 1 : 2;
  }
}
`;

/** The line of a statement in the sample, counted from 1, for the row's own exactness check. */
export function line_of(sample_source: string, piece: string): number {
  return sample_source.split("\n").findIndex((text) => text.includes(piece)) + 1;
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_same_error_thrown_and_caught(
  rows: StoredRow[],
  places: ReadonlyArray<{ place_number: number; line: number }>,
): void {
  const throw_line = line_of(MK21_SAMPLE_SOURCE, "throw new CardError");
  const catch_line = line_of(MK21_SAMPLE_SOURCE, "catch (error)");
  if (throw_line !== 72 || catch_line !== 77) {
    throw new Error(
      `The sample: the law names the throw on line 72 and the catch on line 77; the sample has them on ${throw_line} and ${catch_line}.`,
    );
  }
  const threw_lines = rows.filter((row) => row.moment === "threw");
  if (threw_lines.length !== 1) {
    throw new Error(`The throw: exactly one threw line must be stored; got ${threw_lines.length}.`);
  }
  const caught_lines = rows.filter((row) => row.moment === "caught");
  if (caught_lines.length !== 1) {
    throw new Error(`The catch: exactly one caught line must be stored; got ${caught_lines.length}.`);
  }
  const line_of_a_place = (placeNumber: number): number =>
    places.find((place) => place.place_number === placeNumber)?.line ?? -1;
  const threw_at = line_of_a_place(threw_lines[0]!.place);
  if (threw_at !== 72) {
    throw new Error(
      `The throw line: the threw line's place must be the throw statement on line 72; got ${threw_at}.`,
    );
  }
  const caught_at = line_of_a_place(caught_lines[0]!.place);
  if (caught_at !== 77) {
    throw new Error(
      `The catch line: the caught line's place must be the catch clause on line 77; got ${caught_at}.`,
    );
  }
  const threw_error = String(threw_lines[0]!.data.error ?? "");
  const caught_error = String(caught_lines[0]!.data.error ?? "");
  if (threw_error === "" || caught_error === "") {
    throw new Error(
      `The error: both lines must hold the error; got threw ${JSON.stringify(threw_lines[0]!.data.error ?? null)} and caught ${JSON.stringify(caught_lines[0]!.data.error ?? null)}.`,
    );
  }
  if (!threw_error.includes("#1") || threw_error !== caught_error) {
    throw new Error(
      `The same error: both lines copied the same error object, so both texts must be equal and carry #1; got threw ${JSON.stringify(threw_error)} and caught ${JSON.stringify(caught_error)}.`,
    );
  }
  if (!threw_error.includes("card refused")) {
    throw new Error(
      `The message: the error's own message must be in its text; got ${JSON.stringify(threw_error)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_error_thrown_and_caught_row_in_order = [
  "The sample:",
  "The throw:",
  "The catch:",
  "The throw line:",
  "The catch line:",
  "The error:",
  "The same error:",
  "The message:",
];

/**
 * The law's broken version of this row (:1390) is "`caught` missing": the catch is not
 * recorded, so only the throw has a line. The named piece is the statement the catch marker puts
 * at the top of the catch block; the wrong text runs nothing that writes a caught line.
 */
export const the_broken_version_of_the_error_thrown_and_caught_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/caught/mark_this_kind_in_source.ts",
  text: "note_a_caught(place_number, binding.text, context)",
  by: 'factory.createIdentifier("undefined")',
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_error_thrown_and_caught_row: BrokenVersionOfThisRow[] = [
  {
    name: "the catch is missing",
    broken_version: the_broken_version_of_the_error_thrown_and_caught_row,
    the_words_the_row_fails_with: "The catch:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines and places. */
async function run_the_sample_and_read_the_rows_and_places(): Promise<{
  rows: StoredRow[];
  places: ReadonlyArray<{ place_number: number; line: number }>;
}> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "same_error_sample",
    MK21_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).use(1),
  );
  return { rows, places: support.places_of_the_sample() };
}

/**
 * The child's job: with the broken version named in the environment, replace that one piece of
 * product text in memory, run the row, and print what it proved in the helper's standard words.
 */
export async function run_this_row_under_its_broken_version(): Promise<void> {
  const wanted = read_the_one_broken_version_from_environment();
  await register_the_one_broken_version_hooks_for_plain_tsx(wanted);
  let rows: StoredRow[] = [];
  let places: ReadonlyArray<{ place_number: number; line: number }> = [];
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      const run = await run_the_sample_and_read_the_rows_and_places();
      rows = run.rows;
      places = run.places;
    },
    expect_the_row: async () => {
      assert_the_same_error_thrown_and_caught(rows, places);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
