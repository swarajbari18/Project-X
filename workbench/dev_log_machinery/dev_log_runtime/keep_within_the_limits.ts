import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";
import {
  read_call_tree_state_of_this_flow,
  read_current_frame_of_this_flow,
  type CallFrame,
} from "./maintain_call_tree_state_for_run";
import { make_one_line } from "./make_one_line";
import { make_the_data_of_a_round_limit } from "../moment_kinds/loop_iteration_capped/make_this_line";
import { make_the_data_of_a_moment_cap } from "../moment_kinds/moment_cap_reached/make_this_line";

/**
 * The two limits of DL29, kept for each call and reset with it:
 *
 * - After 500 rounds of one call (a round of a loop and a callback run by one outside call are
 *   the same counter), nothing inside later rounds is recorded, and one `loop_iteration_capped`
 *   line says what was limited.
 * - After 10,000 lines made directly by one call, that call records only its own ending, and one
 *   `moment_cap_reached` line says what was limited.
 *
 * The counters live on a weak map keyed by the call's frame, so two calls never share one, and a
 * new recording starts from zero. A line is dropped by the send buffer (hold_dev_log_lines_until_send)
 * after this module judged it, so every line, also the ones made from a promise callback,
 * meets the same judge.
 */

/**
 * The limits this program records within, as the copy's settings set them:
 * `maximum_loop_iterations_logged_per_loop` and `maximum_moment_lines_per_watched_call`
 * (low_level_spec.md:163-164) for one call, and `maximum_unsent_bytes_held_by_one_program`
 * (:167) for the lines the program holds unsent (DL40). The entry copy hands them down with
 * `remember_the_limits_of_this_program` before any watched code runs. Until it does (an offline
 * sample runs without an entry copy), both profiles' values are used.
 */
let the_most_rounds_one_call_runs = 500;
let the_most_lines_one_call_makes_directly = 10_000;
let the_most_unsent_bytes_one_program_holds = 32 * 1024 * 1024;

/**
 * Takes the limits from the copy's settings. A value that is not a positive finite number
 * is ignored, never made the limit: a bad setting must not switch the limit off.
 */
export function remember_the_limits_of_this_program(limits: {
  maximum_loop_iterations_logged_per_loop: number;
  maximum_moment_lines_per_watched_call: number;
  maximum_unsent_bytes_held_by_one_program?: number;
}): void {
  const rounds = limits.maximum_loop_iterations_logged_per_loop;
  if (Number.isFinite(rounds) && rounds > 0) {
    the_most_rounds_one_call_runs = rounds;
  }
  const lines = limits.maximum_moment_lines_per_watched_call;
  if (Number.isFinite(lines) && lines > 0) {
    the_most_lines_one_call_makes_directly = lines;
  }
  const unsent = limits.maximum_unsent_bytes_held_by_one_program;
  if (typeof unsent === "number" && Number.isFinite(unsent) && unsent > 0) {
    the_most_unsent_bytes_one_program_holds = unsent;
  }
}

/** The cap on unsent lines one program holds (DL40), for a buffer opened without its own setting. */
export function most_unsent_bytes_one_program_holds(): number {
  return the_most_unsent_bytes_one_program_holds;
}

/** What one call has used of its two limits, and what a limit hid. */
type TheLimitsOfOneCall = {
  /** Rounds this call ran: loop rounds and callback rounds together. */
  rounds_run: number;
  /** The one limit line of the rounds was written. */
  rounds_limit_line_written: boolean;
  /** Rounds open now that are over the limit; their lines are not recorded. */
  rounds_open_but_not_recorded: number;
  saves_not_recorded: number;
  refusals_not_recorded: number;
  errors_not_recorded: number;
  /** Lines made directly by this call (not by the calls it made). */
  lines_made_directly: number;
  direct_lines_limit_reached: boolean;
  direct_limit_line_written: boolean;
};

const limits_of_each_call = new WeakMap<CallFrame, TheLimitsOfOneCall>();

/**
 * The frame of each open call, by call id, so a line finds the call it belongs to even when it is
 * made after the body returned (a came-out line). An entry is removed when its call closes; an
 * entry of another recording with the same call id is never taken (call ids repeat across
 * recordings of one process).
 */
const frame_of_each_call_id = new Map<string, CallFrame>();

function the_limits_of(frame: CallFrame): TheLimitsOfOneCall {
  let limits = limits_of_each_call.get(frame);
  if (!limits) {
    limits = {
      rounds_run: 0,
      rounds_limit_line_written: false,
      rounds_open_but_not_recorded: 0,
      saves_not_recorded: 0,
      refusals_not_recorded: 0,
      errors_not_recorded: 0,
      lines_made_directly: 0,
      direct_lines_limit_reached: false,
      direct_limit_line_written: false,
    };
    limits_of_each_call.set(frame, limits);
  }
  return limits;
}

function rounds_open_but_not_recorded_above(frame: CallFrame): number {
  let open = 0;
  for (let above: CallFrame | undefined = frame; above; above = above.parent) {
    open += limits_of_each_call.get(above)?.rounds_open_but_not_recorded ?? 0;
  }
  return open;
}

function whether_inside_a_round_that_is_not_recorded(frame: CallFrame): boolean {
  return rounds_open_but_not_recorded_above(frame) > 0;
}

/** Writes one limit line for the frame, at the place of the work it limited. */
function write_the_limit_line(
  frame: CallFrame,
  place: number,
  moment: "loop_iteration_capped" | "moment_cap_reached",
  data: Record<string, unknown>,
): void {
  try {
    make_one_line({
      moment,
      place,
      call: frame.call_id,
      called_by: frame.called_by,
      position: String(frame.next_position++),
      data,
    });
  } catch {
    // Logging never changes the product.
  }
}

/**
 * One round of the current call starts. Returns whether the round is recorded; when it is not,
 * a round that is not recorded stays open until `finish_a_round_that_was_not_recorded`, and the
 * one limit line of this call is written the first time.
 */
export function note_a_round_within_its_limits(
  place: number,
  make_the_line_of_the_round: () => boolean,
): boolean {
  const frame = read_current_frame_of_this_flow();
  if (!frame) {
    return make_the_line_of_the_round();
  }
  const limits = the_limits_of(frame);
  limits.rounds_run += 1;
  if (
    limits.rounds_open_but_not_recorded > 0 ||
    limits.rounds_run > the_most_rounds_one_call_runs
  ) {
    limits.rounds_open_but_not_recorded += 1;
    if (!limits.rounds_limit_line_written) {
      limits.rounds_limit_line_written = true;
      write_the_limit_line(
        frame,
        place,
        "loop_iteration_capped",
        make_the_data_of_a_round_limit({
          limit: the_most_rounds_one_call_runs,
          rounds_run: limits.rounds_run,
        }),
      );
    }
    return false;
  }
  return make_the_line_of_the_round();
}

/** The round that was not recorded is over; rounds open outside it are still not recorded. */
export function finish_a_round_that_was_not_recorded(): void {
  const frame = read_current_frame_of_this_flow();
  if (!frame) {
    return;
  }
  const limits = limits_of_each_call.get(frame);
  if (limits && limits.rounds_open_but_not_recorded > 0) {
    limits.rounds_open_but_not_recorded -= 1;
  }
}

/**
 * A call opened in this flow. When the caller is an outside call, this call is a callback round
 * of it ("Callbacks run by one outside call count as rounds"): the caller's round counter goes
 * up, and a callback after the limit is not recorded for its whole life.
 */
export function note_a_call_opened_within_its_limits(
  frame: CallFrame,
  caller: CallFrame | undefined,
  place: number,
): void {
  frame_of_each_call_id.set(frame.call_id, frame);
  if (!caller || !caller.whether_opened_for_outside_code) {
    return;
  }
  const limits = the_limits_of(caller);
  limits.rounds_run += 1;
  if (
    limits.rounds_open_but_not_recorded > 0 ||
    limits.rounds_run > the_most_rounds_one_call_runs
  ) {
    the_limits_of(frame).rounds_open_but_not_recorded += 1;
    if (!limits.rounds_limit_line_written) {
      limits.rounds_limit_line_written = true;
      write_the_limit_line(
        caller,
        place,
        "loop_iteration_capped",
        make_the_data_of_a_round_limit({
          limit: the_most_rounds_one_call_runs,
          rounds_run: limits.rounds_run,
        }),
      );
    }
  }
}

/** A call closed: its id is free again, and a callback that was not recorded ends its round. */
export function note_a_call_closed_within_its_limits(frame: CallFrame): void {
  if (frame_of_each_call_id.get(frame.call_id) === frame) {
    frame_of_each_call_id.delete(frame.call_id);
  }
  const limits = limits_of_each_call.get(frame);
  if (limits && limits.rounds_open_but_not_recorded > 0) {
    limits.rounds_open_but_not_recorded -= 1;
  }
}

/**
 * What a limit hid, counted where a line is dropped: a save is a came-out line carrying the saved
 * mark, a refusal a line carrying the refused mark, an error a threw line or a line that left by
 * error. The counts go to the outermost round that is not recorded, whose `loop_ended` line is
 * the one that can still carry them.
 */
function count_what_the_round_limit_did_not_record(
  frame: CallFrame,
  row: DevLogLineRow,
): void {
  let outermost_round_that_is_not_recorded: CallFrame | undefined;
  for (let above: CallFrame | undefined = frame; above; above = above.parent) {
    if ((limits_of_each_call.get(above)?.rounds_open_but_not_recorded ?? 0) > 0) {
      outermost_round_that_is_not_recorded = above;
    }
  }
  if (!outermost_round_that_is_not_recorded) {
    return;
  }
  const limits = the_limits_of(outermost_round_that_is_not_recorded);
  if (row.data?.saved !== undefined) {
    limits.saves_not_recorded += 1;
  }
  if (row.data?.refused !== undefined) {
    limits.refusals_not_recorded += 1;
  }
  if (row.moment === "threw" || row.data?.left_by_error !== undefined) {
    limits.errors_not_recorded += 1;
  }
}

/**
 * The counts a limit hid for the loop that just ended, and clears them; nothing when this
 * loop_ended line is itself not recorded (an inner loop of a round over the limit): its counts
 * stay for the outer loop's line.
 */
export function take_the_counts_the_limit_did_not_record():
  | { saves: number; refusals: number; errors: number }
  | undefined {
  const frame = read_current_frame_of_this_flow();
  if (!frame || whether_inside_a_round_that_is_not_recorded(frame)) {
    return undefined;
  }
  const limits = the_limits_of(frame);
  if (
    limits.saves_not_recorded + limits.refusals_not_recorded + limits.errors_not_recorded ===
    0
  ) {
    return undefined;
  }
  const counts = {
    saves: limits.saves_not_recorded,
    refusals: limits.refusals_not_recorded,
    errors: limits.errors_not_recorded,
  };
  limits.saves_not_recorded = 0;
  limits.refusals_not_recorded = 0;
  limits.errors_not_recorded = 0;
  return counts;
}

export type WhatHappensToThisLine = "recorded" | "not_recorded";

/**
 * The judgment every line meets in the send buffer: a line inside a round over the limit is not
 * recorded (and what it would have saved, refused or thrown is counted); a line made directly
 * by a call over its line limit is not recorded, except that call's own ending. The limit lines
 * themselves are always recorded.
 */
export function decide_what_happens_to_a_line_made_now(
  row: DevLogLineRow,
): WhatHappensToThisLine {
  try {
    if (row.moment === "loop_iteration_capped" || row.moment === "moment_cap_reached") {
      return "recorded";
    }
    const frame = frame_of_each_call_id.get(row.call);
    if (!frame || frame.state !== read_call_tree_state_of_this_flow()) {
      return "recorded";
    }
    if (whether_inside_a_round_that_is_not_recorded(frame)) {
      count_what_the_round_limit_did_not_record(frame, row);
      return "not_recorded";
    }
    const limits = the_limits_of(frame);
    const whether_it_is_the_calls_ending =
      row.moment === "function_came_out" || row.moment === "outside_call_came_out";
    if (limits.direct_lines_limit_reached && !whether_it_is_the_calls_ending) {
      return "not_recorded";
    }
    limits.lines_made_directly += 1;
    if (
      !limits.direct_lines_limit_reached &&
      limits.lines_made_directly > the_most_lines_one_call_makes_directly
    ) {
      limits.direct_lines_limit_reached = true;
      if (!limits.direct_limit_line_written) {
        limits.direct_limit_line_written = true;
        write_the_limit_line(
          frame,
          row.place,
          "moment_cap_reached",
          make_the_data_of_a_moment_cap({
            limit: the_most_lines_one_call_makes_directly,
            lines_made: limits.lines_made_directly,
          }),
        );
      }
      if (!whether_it_is_the_calls_ending) {
        return "not_recorded";
      }
    }
    return "recorded";
  } catch {
    return "recorded";
  }
}
