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
 * MK14 (low_level_spec.md:1383): nested `add_one` changes `calls`, and the row reads the stored
 * local_changed row: 0 -> 1, belongs to call 1.
 *
 * Table 1.4 (:352): "local_changed | old (not the first time), new, belongs_to. One state per
 * open call per variable." The variable belongs to the frame that declared it, not to the
 * nested call that wrote it.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk14_the_local_owner.ts`) with the broken version in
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

/** The sample: `calls` is outer's local, written by the nested add_one. */
export const MK14_SAMPLE_SOURCE = `
export function outer(): number {
  let calls = 0;
  function add_one(): number {
    calls = calls + 1;
    return calls;
  }
  return add_one();
}
`;

/**
 * Whether belongs_to names the owning call. The law says `belongs_to` but not its written form
 * (the call id, or the call number the screen shows), so both forms of that one call pass, and
 * nothing of another call does.
 */
function whether_it_names_the_call(belongs_to: unknown, the_call: string): boolean {
  const text = String(belongs_to ?? "");
  return text !== "" && (text === the_call || text === "1");
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_local_change_belongs_to_its_owner_call(rows: StoredRow[]): void {
  const the_call =
    rows.find((row) => row.moment === "function_went_in" && row.called_by === "0")?.call ?? "";
  const change_lines = rows.filter((row) => row.moment === "local_changed" && "old" in row.data);
  if (change_lines.length !== 1) {
    throw new Error(
      `The local line: exactly one local_changed line must be stored for a changed local; got ${change_lines.length}.`,
    );
  }
  const line = change_lines[0]!;
  if (String(line.data.old ?? "") !== "0" || String(line.data.new ?? "") !== "1") {
    throw new Error(
      `The change: the line must hold old 0 and new 1; got old ${JSON.stringify(line.data.old ?? null)} and new ${JSON.stringify(line.data.new ?? null)}.`,
    );
  }
  if (!whether_it_names_the_call(line.data.belongs_to, the_call)) {
    throw new Error(
      `The owner: belongs_to must name the call that owns calls, ${JSON.stringify(the_call)} or its number 1; got ${JSON.stringify(line.data.belongs_to ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_nested_change_row_in_order = [
  "The local line:",
  "The change:",
  "The owner:",
];

/**
 * The law's broken version of this row (:1383) is "Owner missing": the local_changed line is
 * stored without belongs_to. The one named piece is the line the write makes; the wrong text
 * leaves the owner out.
 */
export const the_broken_version_of_the_nested_change_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_what_changed.ts",
  text: `      make_one_line_where_this_flow_stands_now(
        "local_changed",
        place,
        make_the_data_of_a_local_that_changed({
          old_value_when_not_the_first_time: state.old_value,
          new_value,
          variable_name,
          belongs_to: state.owner_call_id,
        }),
      );`,
  by: `      make_one_line_where_this_flow_stands_now(
        "local_changed",
        place,
        make_the_data_of_a_local_that_changed({
          old_value_when_not_the_first_time: state.old_value,
          new_value,
          variable_name,
        }),
      );`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_nested_change_row: BrokenVersionOfThisRow[] = [
  {
    name: "the owner is missing",
    broken_version: the_broken_version_of_the_nested_change_row,
    the_words_the_row_fails_with: "The owner:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "local_owner_sample",
    MK14_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).outer(),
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
      assert_the_local_change_belongs_to_its_owner_call(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
