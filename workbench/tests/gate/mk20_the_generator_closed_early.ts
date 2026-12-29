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
 * MK20 (low_level_spec.md:1389): a generator gives out 101, is answered "thanks", gives out
 * 102, and is closed early with "stop"; the row reads the stored yield rows in that order:
 * 101, `"thanks"`, 102, `"stop"`.
 *
 * Table 1.4 (:358, :359): "yield_suspended | gave_out"; "yield_resumed | got_back,
 * closed_early_with, or error". Each value is copied by the one text rule (:369): a number is
 * its own word, a text is JSON-quoted.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk20_the_generator_closed_early.ts`) with the broken version
 * in `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: a generator resumed once with a value and then closed early. */
export const MK20_SAMPLE_SOURCE = `export function* hand_out(): Generator<number, string, string> {
  const first = yield 101;
  const second = yield 102;
  return \`\${first} and \${second}\`;
}
export function use(): void {
  const handing = hand_out();
  handing.next();
  handing.next("thanks");
  handing.return("stop");
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_yields_and_the_early_closing(rows: StoredRow[]): void {
  const yield_lines = rows.filter(
    (row) => row.moment === "yield_suspended" || row.moment === "yield_resumed",
  );
  if (yield_lines.length !== 4) {
    throw new Error(
      `The yield rows: two yields, each suspended and resumed, and one closing must be stored as four lines; got ${yield_lines.length}.`,
    );
  }
  const [first, second, third, fourth] = yield_lines as [StoredRow, StoredRow, StoredRow, StoredRow];
  if (first.moment !== "yield_suspended" || String(first.data.gave_out ?? "") !== "101") {
    throw new Error(
      `What went out: the first yield gave out 101; got ${first.moment} with gave_out ${JSON.stringify(first.data.gave_out ?? null)}.`,
    );
  }
  if (second.moment !== "yield_resumed" || String(second.data.got_back ?? "") !== '"thanks"') {
    throw new Error(
      `What came back: the first yield was answered "thanks"; got ${second.moment} with got_back ${JSON.stringify(second.data.got_back ?? null)}.`,
    );
  }
  if (third.moment !== "yield_suspended" || String(third.data.gave_out ?? "") !== "102") {
    throw new Error(
      `What went out again: the second yield gave out 102; got ${third.moment} with gave_out ${JSON.stringify(third.data.gave_out ?? null)}.`,
    );
  }
  if (
    fourth.moment !== "yield_resumed" ||
    String(fourth.data.closed_early_with ?? "") !== '"stop"'
  ) {
    throw new Error(
      `The closing: the second yield was closed early with "stop"; got ${fourth.moment} with closed_early_with ${JSON.stringify(fourth.data.closed_early_with ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_yield_row_in_order = [
  "The yield rows:",
  "What went out:",
  "What came back:",
  "What went out again:",
  "The closing:",
];

/**
 * The law's broken version of this row (:1389) is "Value back or closing missing": the way the
 * yield was closed early is not stored. The named piece is the data of a resume by
 * `return`: the wrong text records the closing value as a normal value back.
 */
export const the_broken_version_of_the_yield_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_how_it_decided_repeated_waited_and_failed.ts",
  text: `{ settled_with: { closed_early_with: argument } }`,
  by: `{ settled_with: { got_back: argument } }`,
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_yield_row: BrokenVersionOfThisRow[] = [
  {
    name: "the early closing is missing",
    broken_version: the_broken_version_of_the_yield_row,
    the_words_the_row_fails_with: "The closing:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "generator_closed_early_sample",
    MK20_SAMPLE_SOURCE,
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
      assert_the_yields_and_the_early_closing(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
