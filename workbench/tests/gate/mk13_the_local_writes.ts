import path from "node:path";
import { fileURLToPath } from "node:url";

import { register_the_one_broken_version_hooks_for_plain_tsx } from "./load_one_broken_version_in_memory";
import {
  assert_the_replaced_code_ran_in_this_thread,
  read_the_one_broken_version_from_environment,
  run_one_row_with_its_broken_version,
} from "./one_broken_version_in_memory";
import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/**
 * MK13 (low_level_spec.md:1382): the sample sets `shown` to "red" and then changes it to
 * "red rose", and the row reads the stored local_changed rows: `"red"`; then
 * `"red"` -> `"red rose"`.
 *
 * Table 1.4 (:352): "local_changed | old (not the first time), new, belongs_to. One state per
 * open call per variable. Every write counts: let and var assignment, parameter reassignment,
 * loop update, catch binding and destructured name. \"First time\" is the first write of that
 * variable in that frame".
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk13_the_local_writes.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = {
  number: number;
  moment: string;
  call: string;
  called_by: string;
  data: Record<string, unknown>;
};

/** The sample: one local, set once and then changed. */
export const MK13_SAMPLE_SOURCE = `
export function set_and_change(): string {
  let shown = "red";
  shown = "red rose";
  return shown;
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_local_writes_carry_their_old_value(rows: StoredRow[]): void {
  const local_lines = rows.filter((row) => row.moment === "local_changed");
  if (local_lines.length !== 2) {
    throw new Error(
      `The first write: exactly two local_changed lines must be stored, one for each write of shown; got ${local_lines.length}.`,
    );
  }
  const [first, second] = local_lines as [StoredRow, StoredRow];
  if ("old" in first.data || String(first.data.new ?? "") !== '"red"') {
    throw new Error(
      `The first write: the first line must hold only new "red", the value it was set to; got old ${JSON.stringify(first.data.old ?? null)} and new ${JSON.stringify(first.data.new ?? null)}.`,
    );
  }
  if (String(second.data.new ?? "") !== '"red rose"') {
    throw new Error(
      `The second write: the second line's new must be "red rose"; got ${JSON.stringify(second.data.new ?? null)}.`,
    );
  }
  if (String(second.data.old ?? "") !== '"red"') {
    throw new Error(
      `The old value: the second line's old must be "red", the value before the write, not the new one; got ${JSON.stringify(second.data.old ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_local_writes_row_in_order = [
  "The first write:",
  "The second write:",
  "The old value:",
];

/**
 * The law's broken version of this row (:1382) is "Old value read late": the old value is kept
 * after the write, so it holds the new value. The one named piece is the statement that reads
 * the written value; the wrong text overwrites the kept old value with it.
 */
export const the_broken_version_of_the_local_writes_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_what_changed.ts",
  text: `    const new_value = read_after();`,
  by: `    const new_value = read_after();
    if (state) { state.old_value = { value: new_value }; }`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_local_writes_row: BrokenVersionOfThisRow[] = [
  {
    name: "the old value is read late",
    broken_version: the_broken_version_of_the_local_writes_row,
    the_words_the_row_fails_with: "The old value:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "local_writes_sample",
    MK13_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).set_and_change(),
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
      assert_the_local_writes_carry_their_old_value(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
