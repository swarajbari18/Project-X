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
 * MK22 (low_level_spec.md:1391): a `finally` after a return; the row reads the stored
 * finally_ran row: it ran after a return.
 *
 * Table 1.4 (:361): "finally_ran | ran_after: the end of the block, a return, or an error".
 * The try block returns, so the finally ran after a return, and its `ran_after` says so; it
 * must never always say the end.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk22_the_finally_after_a_return.ts`) with the broken version
 * in `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a try that returns, with a finally that therefore runs after the return. */
export const MK22_SAMPLE_SOURCE = `export function finish(): string {
  try {
    return "early";
  } finally {
    // The finally runs after the return, not at the end of the block.
  }
}
export function use(): void {
  finish();
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_finally_ran_after_a_return(rows: StoredRow[]): void {
  const finally_lines = rows.filter((row) => row.moment === "finally_ran");
  if (finally_lines.length !== 1) {
    throw new Error(
      `The finally: exactly one finally_ran line must be stored; got ${finally_lines.length}.`,
    );
  }
  const ran_after = String(finally_lines[0]!.data.ran_after ?? "");
  if (!ran_after.toLowerCase().includes("return")) {
    throw new Error(
      `What it ran after: the try block returned, so ran_after must name a return, never the end; got ${JSON.stringify(finally_lines[0]!.data.ran_after ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_finally_row_in_order = ["The finally:", "What it ran after:"];

/**
 * The law's broken version of this row (:1391) is "Always 'the end'": the finally's line says
 * the end of the block whatever it ran after. The named piece is the rewrite of a return in the
 * try block, which sets the way before it leaves; the wrong text sets the way a finally with no
 * return would have.
 */
export const the_broken_version_of_the_finally_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/finally_ran/mark_this_kind_in_source.ts",
  text: `set_the_way("a return")`,
  by: `set_the_way("the end of the block")`,
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_finally_row: BrokenVersionOfThisRow[] = [
  {
    name: "it always says the end",
    broken_version: the_broken_version_of_the_finally_row,
    the_words_the_row_fails_with: "What it ran after:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "finally_after_return_sample",
    MK22_SAMPLE_SOURCE,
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
      assert_the_finally_ran_after_a_return(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
