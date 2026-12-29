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
 * MK18 (low_level_spec.md:1387): a loop left by `break` after two rounds; the row reads the
 * stored loop rows: two loop_iteration rows (rounds 1 and 2) and one loop_ended row: 2 rounds,
 * `break`.
 *
 * Table 1.4 (:354, :355): "loop_iteration | round, with"; "loop_ended | rounds, ended_by,
 * rounds_recorded, counts not recorded". `rounds` is how many rounds the loop really ran,
 * `ended_by` why it ended, here the break.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk18_the_loop_left_by_break.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a for loop whose second round breaks out. */
export const MK18_SAMPLE_SOURCE = `export function count_two(): number {
  let rounds = 0;
  for (let index = 0; index < 5; index += 1) {
    rounds += 1;
    if (rounds === 2) {
      break;
    }
  }
  return rounds;
}
export function use(): void {
  count_two();
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_loop_left_by_break(rows: StoredRow[]): void {
  const iteration_lines = rows.filter((row) => row.moment === "loop_iteration");
  if (iteration_lines.length !== 2) {
    throw new Error(
      `The rounds: exactly two loop_iteration lines must be stored, one for each round the loop ran; got ${iteration_lines.length}.`,
    );
  }
  const rounds = iteration_lines.map((line) => String(line.data.round ?? ""));
  if (rounds.join(",") !== "1,2") {
    throw new Error(
      `The rounds: the loop ran two rounds, so their round numbers must be 1 and 2; got ${rounds.join(",")}.`,
    );
  }
  const ended_lines = rows.filter((row) => row.moment === "loop_ended");
  if (ended_lines.length !== 1) {
    throw new Error(
      `The ending: exactly one loop_ended line must be stored; got ${ended_lines.length}.`,
    );
  }
  const ended = ended_lines[0]!;
  if (String(ended.data.rounds ?? "") !== "2") {
    throw new Error(
      `The ending: the loop ran two rounds before the break, so rounds must be 2; got ${JSON.stringify(ended.data.rounds ?? null)}.`,
    );
  }
  if (String(ended.data.ended_by ?? "") !== "break") {
    throw new Error(
      `The reason: the loop was left by break, so ended_by must be break; got ${JSON.stringify(ended.data.ended_by ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_loop_left_by_break_row_in_order = [
  "The rounds:",
  "The ending:",
  "The reason:",
];

/**
 * The law's broken version of this row (:1387) is "No reason": the loop's ending is stored
 * without why it ended. The named piece is the rewrite of a `break` that leaves this loop: it
 * sets `ended_by` before the break, and the wrong text sets the word the loop would have
 * without any break, so the stored reason is never `break`.
 */
export const the_broken_version_of_the_loop_left_by_break_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/loop_iteration/mark_this_kind_in_source.ts",
  text: `set_the_way("break")`,
  by: `set_the_way("the condition was false")`,
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_loop_left_by_break_row: BrokenVersionOfThisRow[] = [
  {
    name: "the reason it ended is missing",
    broken_version: the_broken_version_of_the_loop_left_by_break_row,
    the_words_the_row_fails_with: "The reason:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "loop_left_by_break_sample",
    MK18_SAMPLE_SOURCE,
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
      assert_the_loop_left_by_break(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
