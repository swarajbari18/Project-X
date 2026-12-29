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
 * MK17 (low_level_spec.md:1386): `greet()` is called with nothing, so its parameter takes its
 * default; the row reads the stored line of that call: default used: `"friend"`.
 *
 * "What a call's line holds" (:367): "`given` holds each input by name as `name value`, in the
 * order the function declares them, joined by `, `". The parameter took `"friend"` when the body
 * began, so the line holds `name "friend"`, copied by the one text rule (:369).
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk17_the_default_argument.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a function whose one parameter has a default, called with no argument. */
export const MK17_SAMPLE_SOURCE = `export function greet(name: string = "friend"): string {
  return \`hello \${name}\`;
}
export function use(): void {
  greet();
}
`;

/** The name of a place, from the place table of the sample. */
export function name_of_a_place(
  places: ReadonlyArray<{ place_number: number; function_name: string }>,
  place_number: number,
): string {
  return places.find((place) => place.place_number === place_number)?.function_name ?? "";
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_default_argument_is_logged(
  rows: StoredRow[],
  places: ReadonlyArray<{ place_number: number; function_name: string }>,
): void {
  const greet_lines = rows.filter(
    (row) => row.moment === "function_went_in" && name_of_a_place(places, row.place) === "greet",
  );
  if (greet_lines.length !== 1) {
    throw new Error(
      `The call line: exactly one function_went_in line must be stored for greet; got ${greet_lines.length}.`,
    );
  }
  const given = String(greet_lines[0]!.data.given ?? "");
  if (given !== `name "friend"`) {
    throw new Error(
      `The default: greet() was called with no argument, so given must hold the default name "friend"; got ${JSON.stringify(greet_lines[0]!.data.given ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_default_argument_row_in_order = ["The call line:", "The default:"];

/**
 * The law's broken version of this row (:1386) is "Not logged": the inputs are not put into
 * the call's `given` at all. The one named piece is the mark step's construction of the
 * `given` object; the wrong text makes it empty.
 */
export const the_broken_version_of_the_default_argument_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/function_went_in/mark_this_kind_in_source.ts",
  text: `  const given_object = factory.createArrayLiteralExpression(
    given_names.map((name) =>
      factory.createArrayLiteralExpression(
        [factory.createStringLiteral(name), factory.createIdentifier(name)],
        false,
      ),
    ),
    false,
  );`,
  by: `  const given_object = factory.createArrayLiteralExpression([], false);`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_default_argument_row: BrokenVersionOfThisRow[] = [
  {
    name: "the value the parameter took is not logged",
    broken_version: the_broken_version_of_the_default_argument_row,
    the_words_the_row_fails_with: "The default:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines and places. */
async function run_the_sample_and_read_the_rows_and_places(): Promise<{
  rows: StoredRow[];
  places: ReadonlyArray<{ place_number: number; function_name: string }>;
}> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "default_argument_sample",
    MK17_SAMPLE_SOURCE,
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
      const run = await run_the_sample_and_read_the_rows_and_places();
      rows = run.rows;
      places = run.places;
    },
    expect_the_row: async () => {
      assert_the_default_argument_is_logged(rows, places);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
