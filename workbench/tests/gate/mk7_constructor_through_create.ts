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
 * MK7 (low_level_spec.md:1376): `Order.create("rose", 1299)`, where Order has fields flower and
 * price and create checks the price with price_is_a_number before new. The row reads the stored
 * constructor_born row: `object` is `Order #1{flower:"rose",price:1299}`, made through
 * `Order.create`, checked by `price_is_a_number`.
 *
 * Table 1.4 (:348): "constructor_born | object, given, made_through, checked_by. One line per
 * object, written when the outermost constructor is done. ... made_through is Class.staticMethod
 * when the new runs inside a static method of the class, and absent otherwise. checked_by is the
 * name of the check that ran before new inside the static create method, and absent when the
 * object was made by new directly". DL37 (:277): each object gets a number the first time a run
 * sees it.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_the_changed_objects.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk7_constructor_through_create.ts`) with the broken version in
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

/** The sample: a class made only through its static create, which checks the price first. */
export const MK7_SAMPLE_SOURCE = `
class Order {
  flower: string;
  price: number;
  private constructor(flower: string, price: number) {
    this.flower = flower;
    this.price = price;
  }
  static create(flower: string, price: number): Order {
    price_is_a_number(price);
    return new Order(flower, price);
  }
}
function price_is_a_number(price: number): void {
  if (typeof price !== "number") {
    throw new Error("the price is not a number");
  }
}
export function use(): void {
  Order.create("rose", 1299);
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_constructor_through_create(rows: StoredRow[]): void {
  const constructor_lines = rows.filter((row) => row.moment === "constructor_born");
  if (constructor_lines.length !== 1) {
    throw new Error(
      `The constructor line: exactly one constructor_born line must be stored for the one object; got ${constructor_lines.length}.`,
    );
  }
  const line = constructor_lines[0]!;
  const object = String(line.data.object ?? "");
  if (object !== `Order #1{flower:"rose",price:1299}`) {
    throw new Error(
      `The object: the line's object must be Order #1{flower:"rose",price:1299}, its fields in the order they were set (table 1.4); got ${JSON.stringify(line.data.object ?? null)}.`,
    );
  }
  if (String(line.data.made_through ?? "") !== "Order.create") {
    throw new Error(
      `The made through: the new ran inside Order.create, so made_through must be Order.create (table 1.4); got ${JSON.stringify(line.data.made_through ?? null)}.`,
    );
  }
  if (String(line.data.checked_by ?? "") !== "price_is_a_number") {
    throw new Error(
      `The check: price_is_a_number ran before new inside create, so checked_by must name it (table 1.4); got ${JSON.stringify(line.data.checked_by ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_constructor_through_create_row_in_order = [
  "The constructor line:",
  "The object:",
  "The made through:",
  "The check:",
];

/**
 * The law's broken version of this row (:1376) is "Check not named": the check that ran before
 * new is never written into the line. The one named piece is the mark step's answer for that
 * check; the wrong text answers nothing.
 */
export const the_broken_version_of_the_constructor_through_create_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/constructor_born/mark_this_kind_in_source.ts",
  text: `        return last_call?.name;`,
  by: `        return undefined;`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_constructor_through_create_row: BrokenVersionOfThisRow[] = [
  {
    name: "the check is not named",
    broken_version: the_broken_version_of_the_constructor_through_create_row,
    the_words_the_row_fails_with: "The check:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "constructor_through_create_sample",
    MK7_SAMPLE_SOURCE,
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
      assert_the_constructor_through_create(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
