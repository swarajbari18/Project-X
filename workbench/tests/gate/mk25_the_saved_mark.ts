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
 * MK25 (low_level_spec.md:1394): `UPDATE orders…`, and the stored `saved` mark holds
 * `status`: `new` → `paid`.
 *
 * DL12 (:263): "`saved` is a mark on the `function_came_out` line of the product function whose
 * answer carries the change record." The `saved` mark (:375-383): "That answer is an object
 * with a field `changes_saved`: a list of `{ table, row, field, old, new }`, where `old` and
 * `new` are copied by the value-text rule." The value-text rule (:369) writes a text
 * JSON-quoted, so `"new"` and `"paid"`.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk25_the_saved_mark.ts`) with the broken version in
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

/** The sample: a watched save answers the change record of the one row it wrote. */
export const MK25_SAMPLE_SOURCE = `
type ChangeEntry = { table: string; row: string; field: string; old?: unknown; new?: unknown };
type SaveAnswer = { ok: boolean; changes_saved: ChangeEntry[] };
export function save_order(): SaveAnswer {
  return { ok: true, changes_saved: [{ table: "orders", row: "1", field: "status", old: "new", new: "paid" }] };
}
`;

/** The field name under any key the page reads it by; the law names it `field`. */
function field_name_of(entry: Record<string, unknown>): string {
  for (const key of ["field", "field_name_in_product_words", "field_name"]) {
    if (typeof entry[key] === "string" && entry[key]) {
      return String(entry[key]);
    }
  }
  return "";
}

/** Every entry of a saved mark, as the page reads it: a list, or one entry. */
function entries_of_the_saved_mark(saved: unknown): Array<Record<string, unknown>> {
  if (saved === undefined || saved === null) {
    return [];
  }
  const entries: unknown[] = Array.isArray(saved) ? saved : [saved];
  return entries.filter((entry): entry is Record<string, unknown> =>
    Boolean(entry) && typeof entry === "object",
  );
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_saved_mark_names_the_change(rows: StoredRow[]): void {
  const answer_lines = rows.filter((row) => row.moment === "function_came_out");
  if (answer_lines.length !== 1) {
    throw new Error(
      `The answer line: exactly one function_came_out line must be stored; got ${answer_lines.length}.`,
    );
  }
  const saved = answer_lines[0]!.data.saved;
  if (saved === undefined || saved === null) {
    throw new Error(
      `The saved mark: the answer carries changes_saved, so its came-out line must hold a saved mark; got ${JSON.stringify(saved ?? null)}.`,
    );
  }
  const status_entry = entries_of_the_saved_mark(saved).find(
    (entry) => field_name_of(entry) === "status",
  );
  if (!status_entry) {
    const named = entries_of_the_saved_mark(saved).map(field_name_of).join(", ");
    throw new Error(
      `The field: the saved mark must name status, the field the save wrote; got ${named || "no field names"}.`,
    );
  }
  if (String(status_entry.old ?? "") !== '"new"') {
    throw new Error(
      `The old value: old must be "new", the value before the save, copied by the value-text rule, not the value after it; got ${JSON.stringify(status_entry.old ?? null)}.`,
    );
  }
  if (String(status_entry.new ?? "") !== '"paid"') {
    throw new Error(
      `The new value: new must be "paid", the value the save wrote; got ${JSON.stringify(status_entry.new ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_saved_mark_row_in_order = [
  "The answer line:",
  "The saved mark:",
  "The field:",
  "The old value:",
  "The new value:",
];

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/**
 * The law's broken version of this row (:1394) is "Old read after the save": the old value is
 * read after the write, so it holds the new value. The fault writes the new value where the old
 * one goes, in the saved mark of `run_call_inside_its_frame.ts`, and nothing else.
 */
export const broken_versions_of_the_saved_mark_row: BrokenVersionOfThisRow[] = [
  {
    name: "the old value is read after the save",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: `        one.old = copy_a_value_for_a_line(record.old, "old");`,
      by: `        one.old = copy_a_value_for_a_line(record.new, "old");`,
      piece: "statement",
    },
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
    "saved_mark_sample",
    MK25_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).save_order(),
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
      assert_the_saved_mark_names_the_change(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
