import {
  close_the_frame_of_a_call,
  open_a_call_in_this_flow,
  place_of_a_line_inside_a_frame,
  place_of_a_line_made_now_in_this_flow,
  run_inside_the_frame_of_a_call,
  type CallFrame,
} from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import { write_one_dev_log_line_at_a_place } from "./record_dev_log_moment";

/**
 * Opens a call, runs its body inside the call's frame, and closes the call when its work has
 * settled. The injected code of every watched function, method, accessor and const arrow calls
 * this with the body as a closure, so `this`, `arguments`, `new.target` and `super` keep their
 * meaning.
 *
 * What the product sees never changes: the same value, the same promise object, the same thrown
 * error object. Logging problems never reach product code.
 *
 * - The call is made inside the current frame of this flow of execution (or under the call
 *   above this program when there is none). The body runs inside the new frame, so everything
 *   the body starts (an `await` continuation, a `.then` callback, a timer callback) finds this
 *   frame as the call that made whatever it calls next.
 * - The call finishes when its work has settled: when the body returned or threw and, when the
 *   body returned a native promise, when that promise has been fulfilled or rejected (a
 *   rejection writes `threw` first). Only a native promise is watched (its prototype is
 *   `Promise.prototype`); a promise-like object or a promise subclass is returned untouched and
 *   never has its `then` called, and the call finishes when the body returns.
 * - A payload that carries no `part` makes no frame: the call is invisible, the body runs as
 *   written, the calls it makes hang under the caller, and one machinery `refused` line is
 *   written.
 */
export function run_call_inside_its_frame<T>(
  moment_kind: string,
  payload: Record<string, unknown>,
  where: string,
  body: () => T,
): T {
  const frame = open_the_call_and_write_its_went_in_line(moment_kind, payload, where, true);
  if (!frame) {
    return body();
  }
  let result: T;
  try {
    result = run_inside_the_frame_of_a_call(frame, body);
  } catch (error) {
    write_that_the_call_threw(frame, payload, where);
    write_that_the_call_came_out_and_close_it(frame, payload, where);
    throw error;
  }
  if (whether_value_is_a_native_promise(result)) {
    watch_a_native_promise_until_it_settles(frame, payload, where, result);
    return result;
  }
  write_that_the_call_came_out_and_close_it(frame, payload, where);
  return result;
}

/**
 * The same for a generator or async generator function. The outer plain function the injector
 * leaves in its place calls this with a closure that makes the generator object from the
 * original `function*` body.
 *
 * The call is made now, when the generator function is called. The generator object the
 * product gets back is the object the original would have returned: its own `next`, `throw`
 * and `return` are replaced by versions that run the original method inside the call's frame
 * (whoever calls them), and that write `function_came_out` when one of them reports done,
 * throws, or closes the generator with `return`. A generator that is never finished writes no
 * `function_came_out`. A resume that is running keeps the recording open; a generator that is
 * waiting for its next `next` does not.
 *
 * `the_generator_function` (the plain function itself, when it has a `prototype`) lets the
 * generator object keep the chain the original would have had: `generator instanceof
 * the_generator_function` stays true.
 */
export function run_generator_call_inside_its_frame<G extends object>(
  moment_kind: string,
  payload: Record<string, unknown>,
  where: string,
  make_the_generator_object: () => G,
  the_generator_function?: Function,
): G {
  const frame = open_the_call_and_write_its_went_in_line(moment_kind, payload, where, false);
  if (!frame) {
    return make_the_generator_object();
  }
  let generator: G;
  try {
    generator = run_inside_the_frame_of_a_call(frame, make_the_generator_object);
  } catch (error) {
    write_that_the_call_threw(frame, payload, where);
    write_that_the_call_came_out_and_close_it(frame, payload, where);
    throw error;
  }
  try {
    keep_the_chain_of_the_original_generator_function(generator, the_generator_function);
    const whether_async = typeof (generator as Record<symbol, unknown>)[Symbol.asyncIterator] === "function";
    const control = { a_sync_resume_is_running: false };
    for (const method_name of ["next", "throw", "return"] as const) {
      replace_the_generator_method_with_one_that_runs_in_the_frame(
        generator,
        method_name,
        frame,
        payload,
        where,
        whether_async,
        control,
      );
    }
  } catch {
    // Logging never changes what the product gets back.
  }
  return generator;
}

/* ---------- opening and closing ---------- */

function open_the_call_and_write_its_went_in_line(
  moment_kind: string,
  payload: Record<string, unknown> | undefined,
  where: string,
  counts_as_open_work: boolean,
): CallFrame | undefined {
  try {
    if (!read_watched_recording_context()) {
      return undefined;
    }
    const part = payload?.part;
    if (typeof part !== "string" || part.trim() === "") {
      write_one_dev_log_line_at_a_place(
        "refused",
        {
          rule_id_or_plan_rule_name: "a_call_carries_the_part_it_belongs_to",
          refusal_message_in_product_words: `A ${moment_kind} line for "${String(payload?.name ?? "")}" carried no part, so no call was opened for it and its body ran as written. The compile step writes the part from the component_name in the program's workbench.toml.`,
          outcome: "refused",
        },
        where,
        place_of_a_line_made_now_in_this_flow(""),
      );
      return undefined;
    }
    const frame = open_a_call_in_this_flow(part, counts_as_open_work);
    const written = write_one_dev_log_line_at_a_place(
      moment_kind,
      payload,
      where,
      { call: frame.call_id, called_by: frame.called_by, position: frame.position, part: frame.part },
    );
    if (!written) {
      close_the_frame_of_a_call(frame);
      return undefined;
    }
    return frame;
  } catch {
    return undefined;
  }
}

function name_only(payload: Record<string, unknown> | undefined): Record<string, unknown> {
  return { name: payload?.name ?? "" };
}

function write_that_the_call_threw(frame: CallFrame, payload: Record<string, unknown>, where: string): void {
  if (frame.closed) {
    // A call that has come out writes nothing more: no threw line after its came_out.
    return;
  }
  try {
    write_one_dev_log_line_at_a_place("threw", name_only(payload), where, place_of_a_line_inside_a_frame(frame));
  } catch {
    // Logging never changes what the product does.
  }
}

/** The came-out line is written first and the call is closed after it, so a drain that wakes on the close finds the line. */
function write_that_the_call_came_out_and_close_it(
  frame: CallFrame,
  payload: Record<string, unknown>,
  where: string,
): void {
  try {
    if (frame.closed) {
      return;
    }
    write_one_dev_log_line_at_a_place(
      "function_came_out",
      name_only(payload),
      where,
      place_of_a_line_inside_a_frame(frame),
    );
  } catch {
    // Logging never changes what the product does.
  } finally {
    try {
      close_the_frame_of_a_call(frame);
    } catch {
      // Logging never changes what the product does.
    }
  }
}

/* ---------- settling ---------- */

function whether_value_is_a_native_promise(value: unknown): value is Promise<unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Promise.prototype;
}

/**
 * Observes the promise without replacing it. A rejection writes `threw` first. The promise the
 * product returned is the promise the caller gets.
 */
function watch_a_native_promise_until_it_settles(
  frame: CallFrame,
  payload: Record<string, unknown>,
  where: string,
  promise: Promise<unknown>,
): void {
  try {
    Promise.prototype.then.call(
      promise,
      () => {
        write_that_the_call_came_out_and_close_it(frame, payload, where);
      },
      () => {
        write_that_the_call_threw(frame, payload, where);
        write_that_the_call_came_out_and_close_it(frame, payload, where);
      },
    );
  } catch {
    write_that_the_call_came_out_and_close_it(frame, payload, where);
  }
}

/* ---------- generators ---------- */

function keep_the_chain_of_the_original_generator_function(generator: object, the_generator_function: Function | undefined): void {
  if (!the_generator_function) {
    return;
  }
  const prototype_of_the_function = (the_generator_function as { prototype?: unknown }).prototype;
  if (typeof prototype_of_the_function !== "object" || prototype_of_the_function === null) {
    return;
  }
  const what_the_inner_generator_object_came_from = Object.getPrototypeOf(generator);
  const what_every_generator_inherits_from = Object.getPrototypeOf(what_the_inner_generator_object_came_from);
  if (what_the_inner_generator_object_came_from === prototype_of_the_function) {
    return;
  }
  if (Object.getPrototypeOf(prototype_of_the_function) !== what_every_generator_inherits_from) {
    Object.setPrototypeOf(prototype_of_the_function, what_every_generator_inherits_from);
  }
  if (Object.prototype.hasOwnProperty.call(prototype_of_the_function, "constructor")
    && (prototype_of_the_function as { constructor: unknown }).constructor === the_generator_function) {
    // A generator function's prototype object has no `constructor`; the plain function the injector left holds one.
    delete (prototype_of_the_function as { constructor?: unknown }).constructor;
  }
  Object.setPrototypeOf(generator, prototype_of_the_function);
}

function replace_the_generator_method_with_one_that_runs_in_the_frame(
  generator: object,
  method_name: "next" | "throw" | "return",
  frame: CallFrame,
  payload: Record<string, unknown>,
  where: string,
  whether_async: boolean,
  control: { a_sync_resume_is_running: boolean },
): void {
  const original = (generator as Record<string, unknown>)[method_name];
  if (typeof original !== "function") {
    return;
  }
  const state = frame.state;
  const method_that_runs_inside_the_frame = function (this: unknown, ...args: unknown[]): unknown {
    if (frame.closed || (!whether_async && control.a_sync_resume_is_running)) {
      // A generator that has finished, or one that is asked to resume while it is running (the
      // engine throws for that): nothing more is recorded for the call.
      return Reflect.apply(original, this, args);
    }
    state.begin_a_resume_that_is_running();
    let result: unknown;
    if (!whether_async) {
      control.a_sync_resume_is_running = true;
    }
    try {
      result = run_inside_the_frame_of_a_call(frame, () => Reflect.apply(original, this, args));
    } catch (error) {
      control.a_sync_resume_is_running = false;
      write_that_the_call_threw(frame, payload, where);
      write_that_the_call_came_out_and_close_it(frame, payload, where);
      state.end_a_resume_that_was_running();
      throw error;
    }
    control.a_sync_resume_is_running = false;
    if (whether_async) {
      if (whether_value_is_a_native_promise(result)) {
        try {
          Promise.prototype.then.call(
            result,
            (step: unknown) => {
              if ((step as { done?: boolean } | undefined)?.done === true) {
                write_that_the_call_came_out_and_close_it(frame, payload, where);
              }
              state.end_a_resume_that_was_running();
            },
            () => {
              write_that_the_call_threw(frame, payload, where);
              write_that_the_call_came_out_and_close_it(frame, payload, where);
              state.end_a_resume_that_was_running();
            },
          );
        } catch {
          state.end_a_resume_that_was_running();
        }
        return result;
      }
      state.end_a_resume_that_was_running();
      return result;
    }
    if ((result as { done?: boolean } | undefined)?.done === true) {
      write_that_the_call_came_out_and_close_it(frame, payload, where);
    }
    state.end_a_resume_that_was_running();
    return result;
  };
  Object.defineProperty(generator, method_name, {
    value: method_that_runs_inside_the_frame,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}
