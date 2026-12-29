import type { DevLogPlaceRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { moment_kind_entry } from "../../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import {
  build_call_tree_layout_from_dev_log_lines,
  type CallTreeLayoutModel,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { a_line } from "./harness_for_run_store_rows";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.6-walk-step-is-every-moment: the walk of a finished run is every recorded moment.
 *
 * Law, low_level_spec.md:
 * - screen §10.2 (:1806): "A step is one recorded moment of table 1.4, in DL11 order. A save
 *   is a mark on a line, not a step of its own (DL12)." Until piece 10.6 the kinds piece 10.6
 *   adds are not yet steps; MK15, which needs a `branch_taken` step, is the test that fails
 *   until then.
 * - screen §10.4 (:1808): "the strip says in words what the step is, such as `Step 42: call 22
 *   went in.`"
 * - table 1.4 (:342-363): every kind is one recorded moment; a save is a mark on a
 *   `function_came_out` line, not a moment of its own (:375-383).
 * - WB4 (:481): "A finished run can be walked with next and previous."
 * - WB13 (:490): pressing next changes the screen within a tenth of a second - the walk is
 *   over the steps this row checks.
 * - DL41 (:281): the list of kinds is table 1.4, and adding or changing a kind touches one
 *   line of the list - so a kind's words on the screen come from that one list.
 *
 * The run below is small and made by hand with the gate's line harness, in display order, so
 * each line is one recorded moment of a known kind. The real layout builder reads it, and the
 * row checks the layout's own steps against the moments that were recorded: one step each, in
 * display order, on the box of its call, with the strip's words.
 */

/* ---------- the small run: one line for each kind this row walks ---------- */

export type OneRecordedMoment = {
  /** The line's number in display order (DL11). */
  number: number;
  call: string;
  moment: string;
  called_by?: string;
  position?: string;
  data?: Record<string, unknown>;
  /** The place row, when the line's line in the source matters (names, the field of a change). */
  place?: { function_name?: string; name?: string; line?: number };
};

/**
 * The recorded moments of the small run, in display order. Call 1 makes the branch, the loop
 * round, the local and field changes, the getter, the wait, the outside call and the catch;
 * call 2 is its child that yields and throws; call 3 is the outside call. Each line holds the
 * `data` table 1.4 gives its kind.
 */
export const THE_MOMENTS_OF_THE_SMALL_RUN: readonly OneRecordedMoment[] = [
  { number: 1, call: "1", moment: "function_went_in", position: "0", data: { given: 'flower "rose"', on: "Garden #1{}" }, place: { function_name: "run_the_branch_and_the_wait", line: 10 } },
  { number: 2, call: "1", moment: "branch_taken", data: { value: true, way: "then" } },
  { number: 3, call: "1", moment: "loop_iteration", data: { round: 1, with: "i 0" } },
  { number: 4, call: "1", moment: "local_changed", data: { old: "red", new: "red rose", belongs_to: "call 1" }, place: { name: "shown", line: 14 } },
  { number: 5, call: "1", moment: "getter_read", data: { on: "Order #1{total:2598}", answer: 2598 }, place: { name: "total", line: 15 } },
  { number: 6, call: "1", moment: "await_suspended", data: { on: "Promise #1" } },
  { number: 7, call: "1", moment: "await_resumed", data: { gave: "42" } },
  { number: 8, call: "2", moment: "function_went_in", called_by: "1", position: "1", data: { given: "n 2" }, place: { function_name: "the_loop_that_threw", line: 20 } },
  { number: 9, call: "2", moment: "loop_ended", data: { rounds: 2, ended_by: "break", rounds_recorded: 2 } },
  { number: 10, call: "2", moment: "yield_suspended", data: { gave_out: 101 } },
  { number: 11, call: "2", moment: "yield_resumed", data: { got_back: "thanks" } },
  { number: 12, call: "2", moment: "threw", data: { error: "Error: boom #1" } },
  { number: 13, call: "2", moment: "finally_ran", data: { ran_after: "an error" } },
  { number: 14, call: "1", moment: "caught", data: { error: "Error: boom #1" } },
  { number: 15, call: "3", moment: "outside_call_went_in", called_by: "1", position: "2", data: { on: "Storage #1{}", given: 'key "k"', into_program: "the storage program" }, place: { function_name: "the_storage_call", line: 30 } },
  { number: 16, call: "3", moment: "outside_call_came_out", data: { answer: '"stored"' } },
  { number: 17, call: "1", moment: "field_changed", data: { on: "Order #1{price:200}", old: 100, new: 200 }, place: { name: "price", line: 34 } },
  { number: 18, call: "1", moment: "setter_write", data: { on: "Order #1{price:200}", given: "value 200" }, place: { name: "price", line: 35 } },
  // A save is a mark on this line, not a step of its own (screen §10.2, DL12): the mark is here
  // and the row still expects one step for the line, no more.
  { number: 19, call: "1", moment: "function_came_out", data: { answer: '"done"', saved: [{ table: "orders", row: 1, field: "status", old: '"new"', new: '"paid"' }] } },
];

function place_row_of(moment: OneRecordedMoment): DevLogPlaceRow | null {
  if (!moment.place) {
    return null;
  }
  return {
    place_number: moment.number,
    file: "tests/gate/walk_step_is_every_moment_sample.ts",
    line: moment.place.line ?? 0,
    function_name: moment.place.function_name ?? "",
    class_name: "",
    name: moment.place.name ?? "",
    kind_word: "",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  };
}

/** One line of the run: the harness's line, its display number, its part, and its place row. */
export function a_line_of_the_small_run(moment: OneRecordedMoment): DevLogLineForLayout {
  return {
    ...a_line({
      number: moment.number,
      moment: moment.moment,
      call: moment.call,
      called_by: moment.called_by ?? "0",
      position: moment.position ?? "0",
      data: moment.data ?? {},
    }),
    display_line_number: moment.number,
    part: "Gate",
    place_row: place_row_of(moment),
  };
}

export function lines_of_the_small_run(): DevLogLineForLayout[] {
  return THE_MOMENTS_OF_THE_SMALL_RUN.map(a_line_of_the_small_run);
}

export function layout_of_the_small_run(): CallTreeLayoutModel {
  return build_call_tree_layout_from_dev_log_lines(lines_of_the_small_run());
}

/* ---------- the joints, and the words each failure starts with ---------- */

/** The first step is wrong: a step in the wrong order, or a kind's step dropped, shows here. */
export const THE_FIRST_STEP_JOINT = "The first step must be the first recorded moment";

/** A step after the first is wrong: its moment, its call's number, its box or its words. */
export const THE_STEPS_JOINT = "The steps must be every recorded moment, in display order";

export const joints_of_the_walk_step_row_in_order: string[] = [
  THE_FIRST_STEP_JOINT,
  THE_STEPS_JOINT,
];

/* ---------- the check ---------- */

/** A kind's words on the screen, from the one list of moment kinds (DL41). */
export function the_kind_words_of(moment: string): string {
  const entry = moment_kind_entry(moment);
  if (!entry) {
    throw new Error(
      `The kind ${JSON.stringify(moment)} must be in the one list of moment kinds (DL41).`,
    );
  }
  return entry.words_for_the_screen;
}

/** A call's number by the law: the order in which it went in, the first call 1 (screen §7.3). */
function call_numbers_in_went_in_order(
  moments: readonly OneRecordedMoment[],
): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const moment of moments) {
    if (
      (moment.moment === "function_went_in" || moment.moment === "outside_call_went_in") &&
      !numbers.has(moment.call)
    ) {
      numbers.set(moment.call, numbers.size + 1);
    }
  }
  return numbers;
}

function words_of_a_step(index: number, call_number: number, kind_words: string): string {
  return `Step ${index + 1}: call ${call_number} ${kind_words}.`;
}

/**
 * Every recorded moment of the run is exactly one step, in display order, on the box of its
 * call, with the strip's words. A moment with no step, a step with no moment, a step on another
 * box, a wrong call number or wrong words each fail with the row's own words.
 */
export function assert_the_walk_is_every_recorded_moment(
  layout: CallTreeLayoutModel = layout_of_the_small_run(),
): void {
  const moments = THE_MOMENTS_OF_THE_SMALL_RUN;
  const call_number_by_call_id = call_numbers_in_went_in_order(moments);
  const box_of_call_id = new Map<string, string>();
  for (const box of layout.boxes) {
    for (const call_id of box.member_call_ids) {
      box_of_call_id.set(call_id, box.box_id);
    }
  }

  // The first step, checked on its own: a step dropped or put out of order moves it.
  const first_moment = moments[0]!;
  const first_kind_words = the_kind_words_of(first_moment.moment);
  const first_call_number = call_number_by_call_id.get(first_moment.call) ?? 0;
  const first_wanted_words = words_of_a_step(0, first_call_number, first_kind_words);
  const first_step = layout.steps[0];
  if (!first_step) {
    throw new Error(
      `${THE_FIRST_STEP_JOINT}, call ${first_moment.call} ${first_kind_words}, with the words ${JSON.stringify(first_wanted_words)}; the layout has no step at all.`,
    );
  }
  if (first_step.call_id !== first_moment.call || first_step.words !== first_wanted_words) {
    throw new Error(
      `${THE_FIRST_STEP_JOINT}, call ${first_moment.call} ${first_kind_words}, with the words ${JSON.stringify(first_wanted_words)}; got call ${first_step.call_id} with the words ${JSON.stringify(first_step.words)}.`,
    );
  }

  if (layout.steps.length !== moments.length) {
    throw new Error(
      `${THE_STEPS_JOINT}: the run recorded ${moments.length} moments of table 1.4, so the walk has ${moments.length} steps; it has ${layout.steps.length}: ${layout.steps.map((step) => `${step.call_id} ${String(step.kind)}`).join(", ")}.`,
    );
  }

  moments.forEach((moment, index) => {
    const step = layout.steps[index]!;
    const kind_words = the_kind_words_of(moment.moment);
    const call_number = call_number_by_call_id.get(moment.call) ?? 0;
    const wanted_words = words_of_a_step(index, call_number, kind_words);
    if (step.call_id !== moment.call) {
      throw new Error(
        `${THE_STEPS_JOINT}: step ${index + 1} must be recorded moment ${moment.number}, call ${moment.call} ${kind_words}; it belongs to call ${step.call_id}.`,
      );
    }
    if (step.call_number !== call_number) {
      throw new Error(
        `${THE_STEPS_JOINT}: step ${index + 1} belongs to call ${moment.call}, which went in ${call_number}; the step says call ${step.call_number}.`,
      );
    }
    const box_id = box_of_call_id.get(moment.call) ?? "";
    if (step.box_id !== box_id) {
      throw new Error(
        `${THE_STEPS_JOINT}: step ${index + 1} (call ${moment.call} ${kind_words}) must belong to the box of ${moment.call}, ${JSON.stringify(box_id)}; it is on ${JSON.stringify(step.box_id)}.`,
      );
    }
    if (step.words !== wanted_words) {
      throw new Error(
        `${THE_STEPS_JOINT}: step ${index + 1} must say ${JSON.stringify(wanted_words)}; it says ${JSON.stringify(step.words)}.`,
      );
    }
  });
}

/* ---------- the broken versions: each alone, in memory ---------- */

/**
 * The faults this row names, each alone, made in memory by replacing one named piece of
 * `build_call_tree_layout_from_dev_log_lines.ts`:
 * - one kind's step dropped: the went-in steps are left out of the walk;
 * - a step in the wrong order: the first two steps are swapped.
 * Both are seen at the first step, the joint the row checks first.
 */
export const broken_versions_of_the_walk_step_row: BrokenVersionOfThisRow[] = [
  {
    name: "one kind's step is dropped",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "  const steps: WalkStepOnMap[] = run.steps.map((step, index) => ({",
      by: '  const steps: WalkStepOnMap[] = run.steps.filter((step) => step.kind !== "went in").map((step, index) => ({',
      piece: "statement",
    },
    the_words_the_row_fails_with: THE_FIRST_STEP_JOINT,
  },
  {
    name: "a step is in the wrong order",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "  const steps: WalkStepOnMap[] = run.steps.map((step, index) => ({",
      by: "  const steps: WalkStepOnMap[] = [run.steps[1], run.steps[0], ...run.steps.slice(2)].map((step, index) => ({",
      piece: "statement",
    },
    the_words_the_row_fails_with: THE_FIRST_STEP_JOINT,
  },
];
