import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  DevLogLineRow,
  DevLogPlaceRow,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { register_the_one_broken_version_hooks_for_plain_tsx } from "./load_one_broken_version_in_memory";
import {
  assert_the_replaced_code_ran_in_this_thread,
  read_the_one_broken_version_from_environment,
  run_one_row_with_its_broken_version,
} from "./one_broken_version_in_memory";
import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/**
 * T5 and T6 (low_level_spec.md:1402-1403), the loop limits of DL29 (:273):
 * "After 500 rounds of one loop in one call, nothing inside later rounds is recorded. Callbacks
 * run by one outside call count as rounds. ... Each limit writes one line when it is reached.
 * `loop_ended` gives the real number of rounds and how many saves, refusals and errors were not
 * recorded."
 *
 * - T5: a loop of 1,200 rounds, each making one call. Read the stored rows: 500 rounds and 500
 *   inner calls stored; one limit line; `loop_ended` says 1,200.
 * - T6: `.map` over 1,200 items. Read the stored callback rows: 500 callbacks stored.
 *
 * Table 1.4 (:354, :355, :363): `loop_iteration` holds `round`, `with`; `loop_ended` holds
 * `rounds`, `ended_by`, `rounds_recorded`, counts not recorded; `loop_iteration_capped` and
 * `moment_cap_reached` hold what was limited.
 *
 * The sample is marked by the real mark step, imported, and run inside a scratch recording by
 * `scripts/run_gate_rows_for_decisions_loops_waits_and_errors.ts`; the row reads the lines the
 * dev log service stored, never a label the code reports.
 *
 * Run directly (`npx tsx tests/gate/limit_rows.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = DevLogLineRow & { part?: string };

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/* ---------- T5: a loop of 1,200 rounds, each making one call ---------- */

/** The sample: one loop of 1,200 rounds, and one watched call in each round. */
export const T5_SAMPLE_SOURCE = `export function inner(round: number): number {
  return round;
}
export function count_all_rounds(): void {
  for (let round = 0; round < 1200; round += 1) {
    inner(round);
  }
}
export function use(): void {
  count_all_rounds();
}
`;

/**
 * The row's own checks, in order: each failure starts with its joint's words. The expected
 * answers are the law's: 500 rounds from DL29's `maximum_loop_iterations_logged_per_loop` of
 * 500 (:164), one limit line from "Each limit writes one line when it is reached", and 1,200
 * from "`loop_ended` gives the real number of rounds".
 */
export function assert_the_loop_stopped_at_the_cap(rows: StoredRow[], places: DevLogPlaceRow[]): void {
  const iteration_lines = rows.filter((row) => row.moment === "loop_iteration");
  if (iteration_lines.length !== 500) {
    throw new Error(
      `The rounds: after 500 rounds of one loop in one call, nothing inside later rounds is recorded (DL29), so exactly 500 loop_iteration lines must be stored; got ${iteration_lines.length}.`,
    );
  }
  const name_of_place = (place_number: number): string =>
    places.find((place) => place.place_number === place_number)?.function_name ?? "";
  const inner_went_in = rows.filter(
    (row) => row.moment === "function_went_in" && name_of_place(row.place) === "inner",
  );
  const inner_came_out = rows.filter(
    (row) => row.moment === "function_came_out" && name_of_place(row.place) === "inner",
  );
  if (inner_went_in.length !== 500 || inner_came_out.length !== 500) {
    throw new Error(
      `The inner calls: the loop makes one watched call each round, and only the first 500 rounds are recorded, so 500 inner calls must be stored, each with its went-in and its came-out line; got ${inner_went_in.length} went in and ${inner_came_out.length} came out.`,
    );
  }
  const limit_lines = rows.filter((row) => row.moment === "loop_iteration_capped");
  if (limit_lines.length !== 1) {
    throw new Error(
      `The limit line: each limit writes one line when it is reached (DL29), so exactly one loop_iteration_capped line must be stored; got ${limit_lines.length}.`,
    );
  }
  const ended_lines = rows.filter((row) => row.moment === "loop_ended");
  if (ended_lines.length !== 1) {
    throw new Error(
      `The ending: exactly one loop_ended line must be stored; got ${ended_lines.length}.`,
    );
  }
  const ended = ended_lines[0]!;
  if (String(ended.data.rounds ?? "") !== "1200") {
    throw new Error(
      `The ending: loop_ended gives the real number of rounds (DL29), so rounds must be 1200; got ${JSON.stringify(ended.data.rounds ?? null)}.`,
    );
  }
  if (String(ended.data.rounds_recorded ?? "") !== String(iteration_lines.length)) {
    throw new Error(
      `The ending: rounds_recorded is how many rounds have a loop_iteration line (table 1.4), here ${iteration_lines.length}; got ${JSON.stringify(ended.data.rounds_recorded ?? null)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_loop_cap_row_in_order = [
  "The rounds:",
  "The inner calls:",
  "The limit line:",
  "The ending:",
];

/**
 * The law's broken version of T5 (:1402): "1,200 stored, as today" - the cap is off. The
 * rounds limit is one constant in `keep_within_the_limits.ts`; made endless, no round is ever
 * over the limit, so every round and every inner call is recorded and no limit line is written.
 */
export const broken_versions_of_the_loop_cap_row: BrokenVersionOfThisRow[] = [
  {
    name: "1,200 stored, as today (the cap is off)",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/keep_within_the_limits.ts",
      text: "let the_most_rounds_one_call_runs = 500;",
      by: "let the_most_rounds_one_call_runs = Number.POSITIVE_INFINITY;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The rounds:",
  },
];

/* ---------- T6: .map over 1,200 items ---------- */

/** The sample: one outside call runs 1,200 watched callbacks. */
export const T6_SAMPLE_SOURCE = `export function double_all(items: number[]): number[] {
  return items.map((item) => item * 2);
}
`;

/**
 * The row's own checks, in order. DL29: "Callbacks run by one outside call count as rounds" -
 * the 1,200 callbacks of one map call are 1,200 rounds, and after 500 nothing inside later
 * rounds is recorded, so exactly 500 callbacks are stored.
 */
export function assert_the_callbacks_stopped_at_the_cap(rows: StoredRow[]): void {
  const outside_call_lines = rows.filter((row) => row.moment === "outside_call_went_in");
  if (outside_call_lines.length !== 1) {
    throw new Error(
      `The callbacks: the map call is one outside call, so exactly one outside_call_went_in line must be stored; got ${outside_call_lines.length}.`,
    );
  }
  const map_call = outside_call_lines[0]!;
  const callback_went_in = rows.filter(
    (row) => row.moment === "function_went_in" && row.called_by === map_call.call,
  );
  if (callback_went_in.length !== 500) {
    throw new Error(
      `The callbacks: callbacks run by one outside call count as rounds (DL29), so after 500 rounds nothing inside later callbacks is recorded and exactly 500 callbacks must be stored; got ${callback_went_in.length}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_callback_cap_row_in_order = ["The callbacks:"];

/**
 * The law's broken version of T6 (:1403): "Callbacks not counted" - a callback run by an
 * outside call is not counted as a round, so the outside call never reaches its limit and all
 * 1,200 callbacks are recorded.
 */
export const broken_versions_of_the_callback_cap_row: BrokenVersionOfThisRow[] = [
  {
    name: "callbacks not counted",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/keep_within_the_limits.ts",
      text: `  const limits = the_limits_of(caller);
  limits.rounds_run += 1;`,
      by: "  const limits = the_limits_of(caller);",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The callbacks:",
  },
];

/* ---------- running the rows ---------- */

/** Runs the marked loop sample in a scratch recording and hands back the stored lines. */
export async function run_the_loop_sample_and_read_the_rows(): Promise<{
  rows: StoredRow[];
  places: DevLogPlaceRow[];
}> {
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "loop_cap_sample",
    T5_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).use(),
  );
  return { rows: rows as StoredRow[], places: sample.places };
}

/** Runs the marked map sample in a scratch recording and hands back the stored lines. */
export async function run_the_callback_sample_and_read_the_rows(): Promise<StoredRow[]> {
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "callback_cap_sample",
    T6_SAMPLE_SOURCE,
  );
  const the_items = Array.from({ length: 1200 }, (_, index) => index);
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).double_all(the_items),
  );
  return rows as StoredRow[];
}

/**
 * The child's job: with the broken version named in the environment, replace that one piece of
 * product text in memory, run the rows, and print what they proved in the helper's standard
 * words. T5's checks run before T6's, so each broken version fails at its own row's joint.
 */
export async function run_this_row_under_its_broken_version(): Promise<void> {
  const wanted = read_the_one_broken_version_from_environment();
  await register_the_one_broken_version_hooks_for_plain_tsx(wanted);
  let loop_rows: StoredRow[] = [];
  let loop_places: DevLogPlaceRow[] = [];
  let callback_rows: StoredRow[] = [];
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      const loop = await run_the_loop_sample_and_read_the_rows();
      loop_rows = loop.rows;
      loop_places = loop.places;
      callback_rows = await run_the_callback_sample_and_read_the_rows();
    },
    expect_the_row: async () => {
      assert_the_loop_stopped_at_the_cap(loop_rows, loop_places);
      assert_the_callbacks_stopped_at_the_cap(callback_rows);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
