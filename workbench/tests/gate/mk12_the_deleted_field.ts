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
 * MK12 (low_level_spec.md:1381): the sample deletes `order.discount`, whose value was 100, and
 * the row reads the stored field_changed row: old 100, deleted true, no new.
 *
 * Table 1.4 (:351): "field_changed | on, old, new or deleted. Every write to a watched object's
 * own data field is marked, from any code, including writes inside the class and in its
 * constructors. deleted is true for delete and absent otherwise; when it is true, new is
 * absent".
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk12_the_deleted_field.ts`) with the broken version in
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

/** The sample: a class with one field, made with 100 and later deleted. */
export const MK12_SAMPLE_SOURCE = `
class Order {
  discount: number | undefined = 100;
}
export function use(): void {
  const order = new Order();
  delete order.discount;
}
`;

function whether_the_field_says_true(value: unknown): boolean {
  return value === true || value === "true";
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_deleted_field_looks_like_a_delete(rows: StoredRow[]): void {
  const delete_lines = rows.filter(
    (row) => row.moment === "field_changed" && whether_the_field_says_true(row.data.deleted),
  );
  if (delete_lines.length !== 1) {
    throw new Error(
      `The field line: exactly one field_changed line must be stored with deleted true for the delete; got ${delete_lines.length}.`,
    );
  }
  const line = delete_lines[0]!;
  if (String(line.data.old ?? "") !== "100") {
    throw new Error(
      `The old value: the line's old must be 100, the value the field had; got ${JSON.stringify(line.data.old ?? null)}.`,
    );
  }
  if ("new" in line.data) {
    throw new Error(
      `The new value: a delete has no new value; got ${JSON.stringify(line.data.new)}.`,
    );
  }
  if (!String(line.data.on ?? "").includes("Order #")) {
    throw new Error(
      `The object: the line's on must hold the order copied as a class object; got ${JSON.stringify(line.data.on ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_deleted_field_row_in_order = [
  "The field line:",
  "The old value:",
  "The new value:",
  "The object:",
];

/**
 * The law's broken version of this row (:1381) is "Looks like 'nothing'": the delete leaves no
 * line at all, as if nothing happened. The one named piece is the test that decides whether a
 * write is recorded; the wrong text never records a delete.
 */
export const the_broken_version_of_the_deleted_field_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_what_changed.ts",
  text: `whether_to_record =
        whether_data_field && whether_the_object_is_watched(object, whether_the_mark_resolved_it);`,
  by: `whether_to_record =
        !whether_delete && whether_data_field && whether_the_object_is_watched(object, whether_the_mark_resolved_it);`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_deleted_field_row: BrokenVersionOfThisRow[] = [
  {
    name: "the delete looks like nothing",
    broken_version: the_broken_version_of_the_deleted_field_row,
    the_words_the_row_fails_with: "The field line:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "deleted_field_sample",
    MK12_SAMPLE_SOURCE,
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
      assert_the_deleted_field_looks_like_a_delete(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
