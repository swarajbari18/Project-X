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
 * MK6 (low_level_spec.md:1375): the watched copy runs `basket.set("rose", 12)` on a basket that
 * already holds lily 2, and the row reads the stored lines around that call: before
 * `Map{"lily"=>2}`; after `Map{"lily"=>2,"rose"=>12}`.
 *
 * Table 1.4 (:346-347): `outside_call_went_in` holds `on`, `given`, `into_program`;
 * `outside_call_came_out` holds `answer` or `left_by_error`, and `on_after` if changed. Table 1.3
 * (:325) copies a map whole, and the text rule (:369) writes it `Map{key=>value}`; the law's own
 * row writes the keys JSON-quoted, `Map{"lily"=>2}`.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_the_changed_objects.ts`; the row reads the lines the dev log
 * service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/mk6_the_map_before_and_after.ts`) with the broken version in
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

/** The sample: a basket holding lily 2, then one outside call that changes it. */
export const MK6_SAMPLE_SOURCE = `
export function use(): void {
  const basket = new Map<string, number>([["lily", 2]]);
  basket.set("rose", 12);
}
`;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_the_map_before_and_after(rows: StoredRow[]): void {
  const went_in_lines = rows.filter((row) => row.moment === "outside_call_went_in");
  if (went_in_lines.length !== 1) {
    throw new Error(
      `The call: exactly one outside_call_went_in line must be stored for basket.set; got ${went_in_lines.length}.`,
    );
  }
  const went_in = went_in_lines[0]!;
  const before = String(went_in.data.on ?? "");
  if (before !== `Map{"lily"=>2}`) {
    throw new Error(
      `The before: the call's on must be the basket as it was, Map{"lily"=>2} (table 1.3's map text); got ${JSON.stringify(went_in.data.on ?? null)}.`,
    );
  }
  const came_out_lines = rows.filter(
    (row) => row.moment === "outside_call_came_out" && row.call === went_in.call,
  );
  if (came_out_lines.length !== 1) {
    throw new Error(
      `The answer: exactly one outside_call_came_out line must be stored for the same call; got ${came_out_lines.length}.`,
    );
  }
  const after = String(came_out_lines[0]!.data.on_after ?? "");
  if (after !== `Map{"lily"=>2,"rose"=>12}`) {
    throw new Error(
      `The after: set changed the basket in place, so its answer line must hold on_after, Map{"lily"=>2,"rose"=>12} (table 1.4); got ${JSON.stringify(came_out_lines[0]!.data.on_after ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_map_row_in_order = [
  "The call:",
  "The before:",
  "The answer:",
  "The after:",
];

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/**
 * The law's broken version of this row (:1375) is `No "after"`: the answer line leaves the
 * changed basket out. The one named piece is the comparison that decides whether the receiver
 * changed; the wrong text never writes `on_after`.
 */
export const the_broken_version_of_the_map_row: OneBrokenVersionInMemory = {
  file: "dev_log_machinery/moment_kinds/outside_call_came_out/make_this_line.ts",
  text: `    if (receiver_text_after !== input.receiver_text_before) {`,
  by: `    if (false) {`,
  piece: "statement",
};

export const broken_versions_of_the_map_row: BrokenVersionOfThisRow[] = [
  {
    name: "no after",
    broken_version: the_broken_version_of_the_map_row,
    the_words_the_row_fails_with: "The after:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<StoredRow[]> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "map_before_and_after_sample",
    MK6_SAMPLE_SOURCE,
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
      assert_the_map_before_and_after(rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
