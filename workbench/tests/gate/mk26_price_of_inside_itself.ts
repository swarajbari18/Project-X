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
 * MK26 (low_level_spec.md:1395): `price_of` is called inside itself; the row reads the stored
 * function_went_in rows of that function: levels 1, 2 and 3.
 *
 * Table 1.4 (:344): "function_went_in | given; on for a method; level from 2 up, when it is
 * inside itself". The first call is level 1 and has no level field; the second is 2 and the
 * third is 3. "What a call's line holds" (:367): "level is a whole number written only when the
 * call is inside itself (2 or more)".
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk26_price_of_inside_itself.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a recursive function, three calls deep for a two-item list. */
export const MK26_SAMPLE_SOURCE = `export function price_of(items: number[], index: number): number {
  if (index >= items.length) {
    return 0;
  }
  return items[index]! + price_of(items, index + 1);
}
export function use(): void {
  price_of([1, 2], 0);
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_levels_of_a_call_inside_itself(
  rows: StoredRow[],
  places: ReadonlyArray<{ place_number: number; function_name: string }>,
): void {
  const priceLines = rows.filter(
    (row) =>
      row.moment === "function_went_in" &&
      (places.find((place) => place.place_number === row.place)?.function_name ?? "") ===
        "price_of",
  );
  if (priceLines.length !== 3) {
    throw new Error(
      `The calls: price_of calls itself until the list is used up, so three calls must be stored; got ${priceLines.length}.`,
    );
  }
  const levels = priceLines.map((line) => Number(line.data.level ?? 1));
  if (levels.join(",") !== "1,2,3") {
    throw new Error(
      `The level: the first call is level 1, the second 2 and the third 3; got ${levels.join(",")}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_levels_row_in_order = ["The calls:", "The level:"];

/**
 * The law's broken version of this row (:1395) is "No level": the level is never stored. The
 * one named piece is the line of function_went_in's maker that writes the level when the call
 * is inside itself; the wrong text drops it.
 */
export const the_broken_version_of_the_levels_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/function_went_in/make_this_line.ts",
  text: `  if (input.level >= 2) {
    data.level = input.level;
  }`,
  by: `  if (input.level >= 2) {
    void input.level;
  }`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_levels_row: BrokenVersionOfThisRow[] = [
  {
    name: "the level is never stored",
    broken_version: the_broken_version_of_the_levels_row,
    the_words_the_row_fails_with: "The level:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
export async function run_the_price_of_sample_and_read_the_rows(): Promise<{
  rows: StoredRow[];
  places: ReadonlyArray<{ place_number: number; function_name: string }>;
}> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "price_of_sample",
    MK26_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).use(),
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
  let places: ReadonlyArray<{ place_number: number; function_name: string }> = [];
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      const run = await run_the_price_of_sample_and_read_the_rows();
      rows = run.rows;
      places = run.places;
    },
    expect_the_row: async () => {
      assert_the_levels_of_a_call_inside_itself(rows, places);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
