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
 * MK23 (low_level_spec.md:1392): a refusing answer, and the stored answer line holds
 * `refused: built_on_old_version`.
 *
 * DL12 (:263): "`refused` is a mark on the line of an answer shaped
 * `{ ok: false, outcome: "refused", reason_kind }`." The answer is not the refusing object
 * only when a watched function itself makes it: an unwatched function called from watched
 * code answers on an outside-call line, and that line's answer refuses too. Every line whose
 * answer is the refusal carries the mark, with the reason kind as its value.
 *
 * Table 1.4 (:345) lists the mark under function_came_out: `refused`. The outside call's
 * came-out line holds an `answer` as well (table 1.4, :347), so DL12's "the line of an answer"
 * covers it.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk23_the_refusing_answer.ts`) with the broken version in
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

/**
 * The sample: a watched save passes on the answer of an unwatched storage call, and that
 * answer refuses. The refusal is made by the storage, so the outside-call line answers it
 * first; the watched function's answer is the same object.
 */
export const MK23_SAMPLE_SOURCE = `
export function save_order(storage: { update: () => unknown }): unknown {
  return storage.update();
}
`;

/** The answer the sample's storage gives: a product refusal. */
export const THE_REFUSAL = { ok: false, outcome: "refused", reason_kind: "built_on_old_version" };

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_refusing_answer_is_marked(rows: StoredRow[]): void {
  const outside_answer_lines = rows.filter((row) => row.moment === "outside_call_came_out");
  if (outside_answer_lines.length !== 1) {
    throw new Error(
      `The answer line of the outside call: exactly one outside_call_came_out line must be stored; got ${outside_answer_lines.length}.`,
    );
  }
  const outside_refused = String(outside_answer_lines[0]!.data.refused ?? "");
  if (outside_refused !== "built_on_old_version") {
    throw new Error(
      `The answer line of the outside call: its answer is the refusal shaped { ok: false, outcome: "refused", reason_kind }, so DL12 marks the line with refused holding the reason kind; got ${JSON.stringify(outside_refused)}.`,
    );
  }
  const function_answer_lines = rows.filter((row) => row.moment === "function_came_out");
  if (function_answer_lines.length !== 1) {
    throw new Error(
      `The answer line of the watched call: exactly one function_came_out line must be stored; got ${function_answer_lines.length}.`,
    );
  }
  const function_refused = String(function_answer_lines[0]!.data.refused ?? "");
  if (function_refused !== "built_on_old_version") {
    throw new Error(
      `The answer line of the watched call: it answers the same refusal, so its line is marked too; got ${JSON.stringify(function_refused)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_refusing_answer_row_in_order = [
  "The answer line of the outside call:",
  "The answer line of the watched call:",
];

/**
 * The law's broken version of this row (:1392) is "Mark missing". The outside call's answer is
 * the one that first refuses, so the fault drops the mark that line would carry: the assignment
 * of the reason kind is left out of `outside_call_came_out/make_this_line.ts`, and nothing else.
 */
export const broken_versions_of_the_refusing_answer_row: BrokenVersionOfThisRow[] = [
  {
    name: "the outside call's refused mark is missing",
    broken_version: {
      file: "dev_log_machinery/moment_kinds/outside_call_came_out/make_this_line.ts",
      text: "      data.refused = reason_kind;",
      by: "      void reason_kind;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The answer line of the outside call:",
  },
];

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "refusing_answer_sample",
    MK23_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).save_order({ update: () => THE_REFUSAL }),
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
      assert_the_refusing_answer_is_marked(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
