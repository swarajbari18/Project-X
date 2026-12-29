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
 * MK9 (low_level_spec.md:1378): two orders, made by the fixture as the first objects the run
 * copies, each changed. The row reads the stored object numbers and the drawn field_changed
 * line: `#1` and `#2`, both orders' price going 10 -> 12; the drawn line shows that field, and
 * the drawn line for the second order shows `Order #2`.
 *
 * DL37 (:277): "Each object gets a number the first time a run sees it. The same object keeps
 * its number." Table 1.4 (:351): "field_changed | on, old, new or deleted. Every write to a
 * watched object's own data field is marked, from any code, including writes inside the class
 * and in its constructors." Screen part 7 (:1715): each new kind takes one line of its own in a
 * box, led by its `words_for_the_screen`, here "field changed", then its data; (:1717) each
 * moment takes one line, its data cut at the line's end with "…".
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_the_changed_objects.ts`; the row reads the lines the dev log
 * service stored, and the box lines the product draws from them, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk9_two_objects_two_numbers.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = {
  number: number;
  moment: string;
  place: number;
  call: string;
  called_by: string;
  position: string;
  data: Record<string, unknown>;
};

/** One moment line as a box draws it (screen part 7): its label and its data text. */
export type DrawnMomentLine = { label: string; text: string };

/**
 * The sample: two orders made first, so they are the first objects the run copies, and then
 * each order's price changed from 10 to 12.
 */
export const MK9_SAMPLE_SOURCE = `
class Order {
  price: number;
  constructor(price: number) {
    this.price = price;
  }
}
export function use(): void {
  const first = new Order(10);
  const second = new Order(10);
  first.price = 12;
  second.price = 12;
}
`;

/** Every copy of an Order in the stored lines, in the order stored. */
function the_order_copies(rows: StoredRow[]): string[] {
  return rows.flatMap((row) =>
    [row.data.on, row.data.object].filter(
      (value): value is string => typeof value === "string" && value.startsWith("Order"),
    ),
  );
}

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_two_objects_two_numbers(
  rows: StoredRow[],
  drawn_moment_lines: DrawnMomentLine[],
): void {
  const order_copies = the_order_copies(rows);
  if (order_copies.length === 0) {
    throw new Error(`The numbers: no Order was copied into any stored line; got none.`);
  }
  const numbers_of_the_copies = order_copies.map((text) => /^Order #(\d+)/.exec(text)?.[1]);
  if (numbers_of_the_copies.some((number) => number === undefined)) {
    throw new Error(
      `The numbers: every copied order must carry its number, Order #N (DL37); got ${order_copies.join(" | ")}.`,
    );
  }
  const numbers_in_order_of_first_appearance = [...new Set(numbers_of_the_copies)];
  if (numbers_in_order_of_first_appearance.join(",") !== "1,2") {
    throw new Error(
      `The numbers: the two orders must be #1 and #2, numbered in the order the run first copies them, and no other (DL37); got ${numbers_in_order_of_first_appearance.join(", ")}.`,
    );
  }
  for (const expected of [
    `Order #1{price:10}`,
    `Order #2{price:10}`,
    `Order #1{price:12}`,
    `Order #2{price:12}`,
  ]) {
    if (!order_copies.includes(expected)) {
      throw new Error(
        `The numbers: ${expected} must be copied, so the same order keeps its number from its construction to its change (DL37); got ${order_copies.join(" | ")}.`,
      );
    }
  }

  const changes = rows.filter(
    (row) =>
      row.moment === "field_changed" &&
      String(row.data.old) === "10" &&
      String(row.data.new) === "12",
  );
  const changed_on = changes.map((row) => String(row.data.on ?? "")).sort();
  if (changed_on.join(" | ") !== `Order #1{price:12} | Order #2{price:12}`) {
    throw new Error(
      `The changes: both orders' price must go 10 -> 12, each on its own numbered object; got ${changed_on.join(" | ") || "no such change"}.`,
    );
  }

  const field_changed_lines = drawn_moment_lines.filter((line) => line.label === "field changed");
  if (field_changed_lines.length === 0) {
    throw new Error(
      `The drawn line: each field change takes one line of its own in the box, led by its words_for_the_screen "field changed" (screen part 7); got ${drawn_moment_lines.map((line) => line.label).join(", ") || "no moments drawn"}.`,
    );
  }
  if (!field_changed_lines.some((line) => line.text.includes("price"))) {
    throw new Error(
      `The drawn line: the drawn field_changed line must show the field, price; got ${field_changed_lines.map((line) => line.text).join(" | ")}.`,
    );
  }
  if (!field_changed_lines.some((line) => line.text.includes("Order #2"))) {
    throw new Error(
      `The drawn line: the drawn line for the second order must show Order #2; got ${field_changed_lines.map((line) => line.text).join(" | ")}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_two_objects_row_in_order = [
  "The numbers:",
  "The changes:",
  "The drawn line:",
];

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/**
 * The law's broken version of this row (:1378) is "No object numbers": the copies leave the
 * numbers out, so the two orders cannot be told apart. The one named piece is the class text of
 * a copied object; the wrong text writes the class name and its fields without its number.
 */
export const the_broken_version_of_the_two_objects_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
  text: 'return `${class_name_of(object)} #${number}${made_before}{${fields}}`;',
  by: 'return `${class_name_of(object)}${made_before}{${fields}}`;',
  piece: "statement",
};

export const broken_versions_of_the_two_objects_row: BrokenVersionOfThisRow[] = [
  {
    name: "no object numbers",
    broken_version: the_broken_version_of_the_two_objects_row,
    the_words_the_row_fails_with: "The numbers:",
  },
];

/**
 * Runs the marked sample in a scratch recording, then draws its box lines with the product's
 * own layout, and hands back both the stored lines and the drawn moment lines.
 */
export async function run_the_sample_and_read_the_rows_and_the_drawn_lines(): Promise<{
  rows: StoredRow[];
  drawn_moment_lines: DrawnMomentLine[];
}> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "two_objects_two_numbers_sample",
    MK9_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).use(),
  );
  const layout = await import(
    "../../workbench_program/build_call_tree_layout_from_dev_log_lines"
  );
  const places_by_number = new Map(
    support.places_of_the_sample().map((place) => [place.place_number, place]),
  );
  const drawn = layout.build_call_tree_layout_from_dev_log_lines(
    rows.map((line) => ({
      call: String(line.call),
      called_by: String(line.called_by),
      position: String(line.position),
      moment: String(line.moment),
      display_line_number: Number(line.number),
      data: line.data,
      place_row: places_by_number.get(Number(line.place)) ?? null,
    })),
  );
  const drawn_moment_lines = drawn.boxes.flatMap((box) =>
    box.moments.map((moment) => ({ label: moment.label, text: moment.text })),
  );
  return { rows, drawn_moment_lines };
}

/**
 * The child's job: with the broken version named in the environment, replace that one piece of
 * product text in memory, run the row, and print what it proved in the helper's standard words.
 */
export async function run_this_row_under_its_broken_version(): Promise<void> {
  const wanted = read_the_one_broken_version_from_environment();
  await register_the_one_broken_version_hooks_for_plain_tsx(wanted);
  let rows: StoredRow[] = [];
  let drawn_moment_lines: DrawnMomentLine[] = [];
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      ({ rows, drawn_moment_lines } = await run_the_sample_and_read_the_rows_and_the_drawn_lines());
    },
    expect_the_row: async () => {
      assert_two_objects_two_numbers(rows, drawn_moment_lines);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
