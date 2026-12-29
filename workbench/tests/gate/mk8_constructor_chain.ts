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
 * MK8 (low_level_spec.md:1377): `new FlowerShop("Pune")`, where FlowerShop extends Shop; Shop's
 * constructor takes name and sets name and flowers (an empty list); FlowerShop's constructor
 * takes city, calls super("Bloom"), and sets city. The row reads the stored constructor_born
 * row: one line, written after FlowerShop's constructor is done; `object`
 * `FlowerShop #1{name:"Bloom",flowers:[],city:"Pune"}`; `given` `city "Pune", name "Bloom"`,
 * in chain order.
 *
 * Table 1.4 (:348): "One line per object, written when the outermost constructor is done. It
 * carries every constructor's arguments in chain order: given holds each constructor's inputs by
 * name, in the order the function declares them, joined by `, `, with the constructors in the
 * order they were called. object is the object's copy text (table 1.3). The object text lists
 * fields in the order they were set; given lists constructor arguments in the order the
 * constructors were called. The two orders are different facts and are never confused." DL37
 * (:277): each object gets a number the first time a run sees it.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_the_changed_objects.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk8_constructor_chain.ts`) with the broken version in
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

/** The sample: a child whose constructor calls super, so two constructors build one object. */
export const MK8_SAMPLE_SOURCE = `
class Shop {
  name: string;
  flowers: string[];
  constructor(name: string) {
    this.name = name;
    this.flowers = [];
  }
}
class FlowerShop extends Shop {
  city: string;
  constructor(city: string) {
    super("Bloom");
    this.city = city;
  }
}
export function use(): void {
  new FlowerShop("Pune");
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_constructor_chain(rows: StoredRow[]): void {
  const constructor_lines = rows.filter((row) => row.moment === "constructor_born");
  if (constructor_lines.length !== 1) {
    throw new Error(
      `The constructor line: one object made by two constructors must have exactly one constructor_born line, written when the outermost is done; got ${constructor_lines.length}.`,
    );
  }
  const line = constructor_lines[0]!;
  const object = String(line.data.object ?? "");
  if (object !== `FlowerShop #1{name:"Bloom",flowers:[],city:"Pune"}`) {
    throw new Error(
      `The object: the line must be written after FlowerShop's constructor is done, so its object holds every field in the order it was set: FlowerShop #1{name:"Bloom",flowers:[],city:"Pune"}; got ${JSON.stringify(line.data.object ?? null)}.`,
    );
  }
  const given = String(line.data.given ?? "");
  if (given !== `city "Pune", name "Bloom"`) {
    throw new Error(
      `The given: every constructor's arguments in the order the constructors were called: city "Pune", name "Bloom"; got ${JSON.stringify(line.data.given ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_constructor_chain_row_in_order = [
  "The constructor line:",
  "The object:",
  "The given:",
];

/**
 * The law's broken version of this row (:1377) is "Logged too early": the line is written when
 * the first constructor of the chain finishes, not the outermost. The one named piece is the
 * guard that waits for the rest of the chain; the wrong text drops that wait.
 */
export const the_broken_version_of_the_constructor_chain_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/dev_log_runtime/make_the_lines_of_what_changed.ts",
  text: `  if (record.waiting_constructors > 0 || record.whether_written) {`,
  by: `  if (record.whether_written) {`,
  piece: "statement",
};

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

export const broken_versions_of_the_constructor_chain_row: BrokenVersionOfThisRow[] = [
  {
    name: "logged too early",
    broken_version: the_broken_version_of_the_constructor_chain_row,
    the_words_the_row_fails_with: "The object:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "constructor_chain_sample",
    MK8_SAMPLE_SOURCE,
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
      assert_the_constructor_chain(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
