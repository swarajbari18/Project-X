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
 * MK15 (low_level_spec.md:1384): the sample switches on `status` with `"new"`, which matches no
 * case, so the default is taken; the row reads the stored branch_taken row: way `default`.
 *
 * Table 1.4 (:353): "branch_taken | value, way, or the default used". The row is one line of
 * that kind, and its `way` says which way the switch went: the matched case, or `default`.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk15_the_branch_taken.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a switch with one case, entered with a value no case matches. */
export const MK15_SAMPLE_SOURCE = `export function pick(status: string): string {
  switch (status) {
    case "paid":
      return "receipt";
    default:
      return "waiting";
  }
}
export function use(): void {
  pick("new");
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_branch_taken_way(rows: StoredRow[]): void {
  const branch_lines = rows.filter((row) => row.moment === "branch_taken");
  if (branch_lines.length !== 1) {
    throw new Error(
      `The branch line: exactly one branch_taken line must be stored for the switch; got ${branch_lines.length}.`,
    );
  }
  const line = branch_lines[0]!;
  const way = String(line.data.way ?? "");
  if (way !== "default") {
    throw new Error(
      `The way: "new" matched no case, so the stored way must be default; got ${JSON.stringify(line.data.way ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_branch_taken_row_in_order = ["The branch line:", "The way:"];

/**
 * The law's broken version of this row (:1384) is "Way missing": the way the branch took is
 * not stored. The switch marker notes the first clause entered with the way's text; the named
 * piece is where that text is written into the `way` variable, and the wrong text writes an
 * empty way, so the stored line has no way it can be read as `default`.
 */
export const the_broken_version_of_the_branch_taken_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/branch_taken/mark_this_kind_in_source.ts",
  text: "factory.createStringLiteral(way_text),",
  by: 'factory.createStringLiteral(""),',
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_branch_taken_row: BrokenVersionOfThisRow[] = [
  {
    name: "the way is missing",
    broken_version: the_broken_version_of_the_branch_taken_row,
    the_words_the_row_fails_with: "The way:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "branch_taken_sample",
    MK15_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).use(),
  );
  return rows;
}

/**
 * The child's job: with the broken version named in the environment, replace that one piece of
 * product text in memory, run the row, and print what it proved in the helper's standard words.
 */
export async function run_this_row_under_its_broken_version(): Promise<void> {
  const wanted = read_the_one_broken_version_from_environment();
  await register_the_one_broken_version_hooks_for_plain_tsx(wanted);
  let rows: StoredRow[] = [];
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      rows = await run_the_sample_and_read_the_rows();
    },
    expect_the_row: async () => {
      assert_the_branch_taken_way(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
