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
 * MK10 (low_level_spec.md:1379): the sample reads `order.total`, and the row reads the stored
 * getter lines: "one line, 2598". Table 1.4 (:349): "getter_read | on, answer. One line. A
 * getter that throws ends its line by error, with left_by_error in place of answer".
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_on_the_new_dev_log_path.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk10_the_getter_lines.ts`) with the broken version in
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

/** The sample: a class with a getter reading a field, and one call that reads it. */
export const MK10_SAMPLE_SOURCE = `
class Order {
  price = 2598;
  get total(): number {
    return this.price;
  }
}
export function use(): number {
  const order = new Order();
  return order.total;
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_getter_went_into_one_line(rows: StoredRow[]): void {
  const getter_lines = rows.filter((row) => row.moment === "getter_read");
  if (getter_lines.length !== 1) {
    throw new Error(
      `The getter line: exactly one getter_read line must be stored; got ${getter_lines.length}.`,
    );
  }
  const line = getter_lines[0]!;
  if (String(line.data.answer ?? "") !== "2598") {
    throw new Error(
      `The getter's answer: the line's answer must be 2598; got ${JSON.stringify(line.data.answer ?? null)}.`,
    );
  }
  if ("left_by_error" in line.data) {
    throw new Error(
      `The getter's answer: a getter that answered has no left_by_error; got ${JSON.stringify(line.data.left_by_error)}.`,
    );
  }
  if (!String(line.data.on ?? "").includes("Order #")) {
    throw new Error(
      `The getter's object: the line's on must hold the order copied as a class object; got ${JSON.stringify(line.data.on ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_getter_row_in_order = [
  "The getter line:",
  "The getter's answer:",
  "The getter's object:",
];

/**
 * The law's broken version of this row (:1379) is "Two lines": the getter is recorded twice.
 * The one named piece is the statement that writes the getter's line for its answer; the wrong
 * text writes that same line a second time.
 */
export const the_broken_version_of_the_getter_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_what_changed.ts",
  text: `    make_one_line_where_this_flow_stands_now(
      "getter_read",
      place,
      make_the_data_of_a_getter_that_was_read({ receiver, settled_with: { answer } }),
    );`,
  by: `    make_one_line_where_this_flow_stands_now(
      "getter_read",
      place,
      make_the_data_of_a_getter_that_was_read({ receiver, settled_with: { answer } }),
    );
    make_one_line_where_this_flow_stands_now(
      "getter_read",
      place,
      make_the_data_of_a_getter_that_was_read({ receiver, settled_with: { answer } }),
    );`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_getter_row: BrokenVersionOfThisRow[] = [
  {
    name: "the getter is recorded twice",
    broken_version: the_broken_version_of_the_getter_row,
    the_words_the_row_fails_with: "The getter line:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "getter_sample",
    MK10_SAMPLE_SOURCE,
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
      assert_the_getter_went_into_one_line(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
