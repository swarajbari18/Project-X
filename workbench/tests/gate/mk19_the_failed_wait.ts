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
 * MK19 (low_level_spec.md:1388): a wait that fails; the row reads the stored await_suspended and
 * await_resumed rows: it waits, then the resumed row holds "card refused".
 *
 * Table 1.4 (:356, :357): "await_suspended | on"; "await_resumed | gave or error". The awaited
 * promise is refused, so the resumed line ends with `error`, the error copied by the one text
 * rule (:369), and never with `gave`.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk19_the_failed_wait.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

/** The sample: one await of a promise that is refused, caught in the function. */
export const MK19_SAMPLE_SOURCE = `export async function read_card(): Promise<string> {
  try {
    return await Promise.reject(new Error("card refused"));
  } catch {
    return "no card";
  }
}
export function use(): Promise<string> {
  return read_card();
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_failed_wait_is_logged(rows: StoredRow[]): void {
  const suspended = rows.filter((row) => row.moment === "await_suspended");
  if (suspended.length !== 1) {
    throw new Error(
      `The wait: exactly one await_suspended line must be stored for the one await; got ${suspended.length}.`,
    );
  }
  if (String(suspended[0]!.data.on ?? "") === "") {
    throw new Error(
      `The wait: the suspended line must name what was waited on, in on; got ${JSON.stringify(suspended[0]!.data.on ?? null)}.`,
    );
  }
  const resumed = rows.filter((row) => row.moment === "await_resumed");
  if (resumed.length !== 1) {
    throw new Error(
      `The answer: exactly one await_resumed line must be stored for the one await; got ${resumed.length}.`,
    );
  }
  const indexOfSuspended = rows.indexOf(suspended[0]!);
  const indexOfResumed = rows.indexOf(resumed[0]!);
  if (!(indexOfSuspended < indexOfResumed)) {
    throw new Error(
      `The order: the wait is stored before its answer; got the wait at ${indexOfSuspended} and the answer at ${indexOfResumed}.`,
    );
  }
  const error = String(resumed[0]!.data.error ?? "");
  if (!error.includes("card refused")) {
    throw new Error(
      `The failure: the awaited promise was refused with "card refused", so the resumed line must carry that error; got error ${JSON.stringify(resumed[0]!.data.error ?? null)} and gave ${JSON.stringify(resumed[0]!.data.gave ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_failed_wait_row_in_order = [
  "The wait:",
  "The answer:",
  "The order:",
  "The failure:",
];

/**
 * The law's broken version of this row (:1388) is "Failure missing": the resumed line is stored
 * without the error, as if the wait had answered. The named piece is the rejection handler's
 * data: the wrong text records a plain resume instead of the error that was refused.
 */
export const the_broken_version_of_the_failed_wait_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_how_it_decided_repeated_waited_and_failed.ts",
  text: `make_the_data_of_a_wait_that_resumed({ settled_with: { left_by_error: error } })`,
  by: `make_the_data_of_a_wait_that_resumed({ settled_with: { gave: undefined } })`,
  piece: "expression",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_failed_wait_row: BrokenVersionOfThisRow[] = [
  {
    name: "the failure is missing",
    broken_version: the_broken_version_of_the_failed_wait_row,
    the_words_the_row_fails_with: "The failure:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "failed_wait_sample",
    MK19_SAMPLE_SOURCE,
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
      assert_the_failed_wait_is_logged(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
