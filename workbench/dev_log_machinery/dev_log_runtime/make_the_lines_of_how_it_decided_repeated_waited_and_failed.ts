import {
  make_one_line_where_this_flow_stands_now,
} from "./make_one_line";
import {
  read_current_frame_of_this_flow,
  type CallFrame,
} from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import { note_a_wait_so_the_held_lines_are_sent_soon } from "./hold_dev_log_lines_until_send";
import { make_the_data_of_a_branch_that_was_taken } from "../moment_kinds/branch_taken/make_this_line";
import { make_the_data_of_a_loop_iteration } from "../moment_kinds/loop_iteration/make_this_line";
import { make_the_data_of_a_loop_that_ended } from "../moment_kinds/loop_ended/make_this_line";
import { make_the_data_of_a_wait_that_suspended } from "../moment_kinds/await_suspended/make_this_line";
import { make_the_data_of_a_wait_that_resumed } from "../moment_kinds/await_resumed/make_this_line";
import { make_the_data_of_a_yield_that_suspended } from "../moment_kinds/yield_suspended/make_this_line";
import { make_the_data_of_a_yield_that_resumed } from "../moment_kinds/yield_resumed/make_this_line";
import { make_the_data_of_a_throw } from "../moment_kinds/threw/make_this_line";
import { make_the_data_of_a_catch } from "../moment_kinds/caught/make_this_line";
import { make_the_data_of_a_finally_that_ran } from "../moment_kinds/finally_ran/make_this_line";

/**
 * The runtime half of the ten kinds of piece 10.6 - how it decided, repeated, waited, yielded
 * and failed. Every line is made inside the call that used the marked syntax (a branch, a loop,
 * a wait, a yield, a throw, a catch and a finally open no call of their own), every value is
 * copied by table 1.3 and hidden by DL30, and nothing here ever changes what the product
 * returns or throws.
 *
 * The marked code reaches these helpers as members of `run_call_inside_its_frame`, the helper it
 * already imports, so a marked file needs no new import for them.
 */

/* ---------- branch_taken ---------- */

/**
 * One branch was decided: the value it decided on, and the way it took (the matched case's text,
 * `default`, `then` or `else`).
 */
export function note_a_branch_taken(place: number, value: unknown, way: string): void {
  if (!read_watched_recording_context()) {
    return;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "branch_taken",
      place,
      make_the_data_of_a_branch_that_was_taken({ value, way }),
    );
  } catch {
    // Logging never changes the product.
  }
}

/**
 * A conditional expression: the condition is evaluated once, its value copied, the way noted,
 * and only the taken branch runs. The branch thunks keep the product's laziness; the mark never
 * wraps a branch that holds an `await` or `yield`, which a thunk would move out of its context.
 */
export function note_a_conditional_branch<T>(
  place: number,
  condition: unknown,
  when_true: () => T,
  when_false: () => T,
): T {
  note_a_branch_taken(place, condition, condition ? "then" : "else");
  return condition ? when_true() : when_false();
}

/* ---------- loop_iteration and loop_ended ---------- */

/** One round of a loop ran: its number and the loop's own variables, by name. */
export function note_a_loop_iteration(
  place: number,
  round: number,
  with_by_name: ReadonlyArray<readonly [string, unknown]>,
): boolean {
  if (!read_watched_recording_context()) {
    return false;
  }
  try {
    return make_one_line_where_this_flow_stands_now(
      "loop_iteration",
      place,
      make_the_data_of_a_loop_iteration({ round, with_by_name }),
    );
  } catch {
    return false;
  }
}

/** The counts the limit hid, when it hid any (DL29: saves, refusals and errors not recorded). */
export type CountsTheLimitDidNotRecord = {
  saves: number;
  refusals: number;
  errors: number;
};

/**
 * A loop ended: the real number of rounds, what ended it, how many rounds were recorded, and the
 * counts a limit hid when there was one.
 */
export function note_a_loop_ended(
  place: number,
  rounds: number,
  ended_by: string,
  rounds_recorded: number,
  counts_not_recorded?: CountsTheLimitDidNotRecord,
): void {
  if (!read_watched_recording_context()) {
    return;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "loop_ended",
      place,
      make_the_data_of_a_loop_that_ended({ rounds, ended_by, rounds_recorded, counts_not_recorded }),
    );
  } catch {
    // Logging never changes the product.
  }
}

/* ---------- await_suspended and await_resumed ---------- */

/**
 * A wait began: the awaited value is recorded and handed back unchanged. When it is a native
 * promise, a rejection handler is put on it, so a failed wait is recorded with its error; the
 * handler adds no reaction the product can see, and the await still throws the same error.
 * A normal resume records its value at the awaited expression itself (`note_a_wait_resumed`).
 */
export function note_a_wait_suspended<T>(place: number, awaited: T): T {
  if (!read_watched_recording_context()) {
    return awaited;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "await_suspended",
      place,
      make_the_data_of_a_wait_that_suspended({ awaited }),
    );
  } catch {
    // Logging never changes the product.
  }
  // DL43: this is the first moment the code waits, so the held lines go 500 ms later.
  note_a_wait_so_the_held_lines_are_sent_soon();
  try {
    if (typeof awaited === "object" && awaited !== null && Object.getPrototypeOf(awaited) === Promise.prototype) {
      Promise.prototype.then.call(awaited, undefined, (error: unknown) => {
        try {
          make_one_line_where_this_flow_stands_now(
            "await_resumed",
            place,
            make_the_data_of_a_wait_that_resumed({ settled_with: { left_by_error: error } }),
          );
        } catch {
          // Logging never changes the product.
        }
      });
    }
  } catch {
    // Logging never changes the product.
  }
  return awaited;
}

/** A wait answered: the value it gave, handed back unchanged. */
export function note_a_wait_resumed<T>(place: number, gave: T): T {
  if (!read_watched_recording_context()) {
    return gave;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "await_resumed",
      place,
      make_the_data_of_a_wait_that_resumed({ settled_with: { gave } }),
    );
  } catch {
    // Logging never changes the product.
  }
  return gave;
}

/* ---------- yield_suspended and yield_resumed ---------- */

/** The yield a call is suspended at, waiting for the resume that will finish its line. */
type SuspendedYieldOfOneCall = {
  place_of_the_resumed_line: number;
};

const suspended_yield_by_call = new WeakMap<CallFrame, SuspendedYieldOfOneCall>();

/** A yield gave a value out: recorded, and the value handed back unchanged. */
export function note_a_yield_suspended<T>(
  place: number,
  place_of_the_resumed_line: number,
  gave_out: T,
): T {
  if (!read_watched_recording_context()) {
    return gave_out;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "yield_suspended",
      place,
      make_the_data_of_a_yield_that_suspended({ gave_out }),
    );
  } catch {
    // Logging never changes the product.
  }
  try {
    const frame = read_current_frame_of_this_flow();
    if (frame) {
      suspended_yield_by_call.set(frame, { place_of_the_resumed_line });
    }
  } catch {
    // Logging never changes the product.
  }
  return gave_out;
}

/** A yield was resumed normally: the value that came back, handed on unchanged. */
export function note_a_yield_resumed<T>(place: number, got_back: T): T {
  if (!read_watched_recording_context()) {
    return got_back;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "yield_resumed",
      place,
      make_the_data_of_a_yield_that_resumed({ settled_with: { got_back } }),
    );
  } catch {
    // Logging never changes the product.
  }
  return got_back;
}

/**
 * The resume of a suspended yield, called by the generator method that runs before the body
 * continues. A `next` resume writes nothing here: the marked source writes the value that came
 * back. A `throw` and a `return` never reach the marked source's own note, so their error and
 * the value the generator was closed with are written here.
 */
export function note_the_resume_of_a_suspended_yield(
  frame: CallFrame,
  method_name: "next" | "throw" | "return",
  argument: unknown,
): void {
  let state: SuspendedYieldOfOneCall | undefined;
  try {
    state = suspended_yield_by_call.get(frame);
    if (!state) {
      return;
    }
    suspended_yield_by_call.delete(frame);
  } catch {
    return;
  }
  if (method_name === "next" || !read_watched_recording_context()) {
    return;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "yield_resumed",
      state.place_of_the_resumed_line,
      make_the_data_of_a_yield_that_resumed(
        method_name === "throw"
          ? { settled_with: { left_by_error: argument } }
          : { settled_with: { closed_early_with: argument } },
      ),
    );
  } catch {
    // Logging never changes the product.
  }
}

/* ---------- threw, caught and finally_ran ---------- */

/**
 * Throws the error again, unchanged. Marked code that must leave a block by its error calls
 * this instead of writing a second `throw`: the error keeps its identity and its stack, and the
 * function's own `left_from_line` stays at the line of the throw that really ran.
 */
export function throw_the_error_again(error: unknown): never {
  throw error;
}

/** A throw statement ran: the error is recorded and thrown unchanged. */
export function note_a_threw<T>(place: number, error: T): T {
  if (!read_watched_recording_context()) {
    return error;
  }
  try {
    make_one_line_where_this_flow_stands_now("threw", place, make_the_data_of_a_throw({ error }));
  } catch {
    // Logging never changes the product.
  }
  return error;
}

/** A catch caught an error: the same error is recorded and handed on unchanged. */
export function note_a_caught<T>(place: number, error: T): T {
  if (!read_watched_recording_context()) {
    return error;
  }
  try {
    make_one_line_where_this_flow_stands_now("caught", place, make_the_data_of_a_catch({ error }));
  } catch {
    // Logging never changes the product.
  }
  return error;
}

/** A finally block ran, after the end of its block, a return or an error. */
export function note_a_finally_ran(place: number, ran_after: string): void {
  if (!read_watched_recording_context()) {
    return;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "finally_ran",
      place,
      make_the_data_of_a_finally_that_ran({ ran_after }),
    );
  } catch {
    // Logging never changes the product.
  }
}
