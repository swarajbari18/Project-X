import {
  close_the_frame_of_a_call,
  open_a_call_in_this_flow,
  read_current_frame_of_this_flow,
  run_inside_the_frame_of_a_call,
  type CallFrame,
} from "./maintain_call_tree_state_for_run";
import { make_one_line } from "./make_one_line";
import { read_watched_recording_context } from "./read_watched_recording_context";
import { part_of_this_program_from_the_build } from "./make_one_line";
import { make_the_data_of_a_function_that_went_in } from "../moment_kinds/function_went_in/make_this_line";
import { make_the_data_of_a_function_that_came_out } from "../moment_kinds/function_came_out/make_this_line";
import { make_the_data_of_an_outside_call_that_went_in } from "../moment_kinds/outside_call_went_in/make_this_line";
import { make_the_data_of_an_outside_call_that_came_out } from "../moment_kinds/outside_call_came_out/make_this_line";
import {
  begin_a_constructor,
  finish_a_constructor,
  make_a_new_object,
  note_a_declared_local,
  note_a_field_write,
  note_a_getter_read,
  note_a_local_write,
  note_a_setter_write,
} from "./make_the_lines_of_what_changed";
import { copy_a_value_for_a_line } from "./copy_a_value_for_a_line";
import { write_the_recording_door_value } from "./recording_door";
import {
  note_a_branch_taken,
  note_a_caught,
  note_a_conditional_branch,
  note_a_finally_ran,
  note_a_loop_ended,
  note_a_loop_iteration,
  note_a_threw,
  note_a_wait_resumed,
  note_a_wait_suspended,
  note_a_yield_resumed,
  note_a_yield_suspended,
  note_the_resume_of_a_suspended_yield,
  throw_the_error_again,
} from "./make_the_lines_of_how_it_decided_repeated_waited_and_failed";
import {
  finish_a_round_that_was_not_recorded,
  note_a_call_closed_within_its_limits,
  note_a_call_opened_within_its_limits,
  note_a_round_within_its_limits,
  take_the_counts_the_limit_did_not_record,
} from "./keep_within_the_limits";

export type KindsOfOneCall = {
  went_in_kind: string;
  came_out_kind: string;
};

/**
 * The fault a gate row switches on to prove its check: the frame helper is the real one, with one
 * law broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type FrameFaultForOneGateRow =
  | "none"
  | "write_the_promise_instead_of_its_answer"
  | "write_only_the_went_in_line"
  | "drop_left_by_error";

let frame_fault_for_the_gate_row: FrameFaultForOneGateRow = "none";

export function switch_the_frame_fault_for_one_gate_row(fault: FrameFaultForOneGateRow): void {
  frame_fault_for_the_gate_row = fault;
}

/**
 * Opens a call, runs its body inside the call's frame, and closes the call when its work has
 * settled. The marked code of every watched function calls this with the body as a closure, so
 * `this`, `arguments`, `new.target` and `super` keep their meaning.
 *
 * What the product sees never changes: the same value, the same promise object, the same thrown
 * error object. Logging problems never reach product code.
 *
 * - The call is made inside the current frame of this flow (or under the call above this program
 *   when there is none). The body runs inside the new frame, so everything the body starts finds
 *   this frame as the call that made whatever it calls next.
 * - The call finishes when its work has settled: when the body returned or threw and, when the
 *   body returned a native promise, when that promise was fulfilled or rejected. Only a native
 *   promise is watched; a promise-like object or a subclass is returned untouched.
 * - `given` is asked once, at entry, for the inputs by name.
 * - `left_from_line` says, when the call is written with it, the line of the return or throw that
 *   ran, or the function's last line when it ran off its end (table 1.4).
 */
function run_one_call_inside_its_frame<T>(
  kinds: KindsOfOneCall,
  place: number,
  function_name: string,
  receiver: unknown,
  whether_it_is_a_method: boolean,
  given: () => ReadonlyArray<readonly [string, unknown]>,
  body: () => T,
  left_from_line?: () => number,
): T {
  const frame = open_the_call_and_write_its_went_in_line({
    kinds,
    place,
    function_name,
    whether_it_is_a_method,
    make_the_data: (frame) =>
      make_the_data_of_a_function_that_went_in({
        function_name,
        whether_it_is_a_method,
        receiver,
        given_by_name: given(),
        level: frame.level,
      }),
  });
  if (!frame) {
    return body();
  }
  if (left_from_line) {
    left_from_line_by_call.set(frame.call_id, left_from_line);
  }
  let result: T;
  try {
    result = run_inside_the_frame_of_a_call(frame, body);
  } catch (error) {
    write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { left_by_error: error });
    throw error;
  }
  if (whether_value_is_a_native_promise(result)) {
    if (frame_fault_for_the_gate_row === "write_the_promise_instead_of_its_answer") {
      // The fault: the answer is written now, as the promise, instead of when it settles.
      write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer: result });
    } else {
      watch_a_native_promise_until_it_settles(frame, kinds, place, receiver, whether_it_is_a_method, result);
    }
    return result;
  }
  write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer: result });
  return result;
}

/* ---------- the line a call came from, and the line it called from ---------- */

/**
 * The line of each call expression about to be made, one stack for each caller, noted by the
 * marked caller's code just before the call and taken by the call it makes. Keyed by the
 * caller's call id, so a call made in another flow never takes it.
 */
const call_lines_waiting_by_caller = new Map<string, number[]>();

/**
 * Notes the line of a call expression being made (table 1.4, `called_at_line`): the marked
 * caller's own line, taken by the call it is about to make. A call from outside watched code
 * notes nothing, so the first call of a recording has no `called_at_line`.
 */
export function note_the_line_of_a_call_being_made(line: number): void {
  const caller = read_current_frame_of_this_flow();
  if (!caller) {
    return;
  }
  const waiting = call_lines_waiting_by_caller.get(caller.call_id) ?? [];
  waiting.push(line);
  call_lines_waiting_by_caller.set(caller.call_id, waiting);
}

function take_the_line_of_the_call_being_made(caller_call_id: string): number | undefined {
  const waiting = call_lines_waiting_by_caller.get(caller_call_id);
  const line = waiting?.pop();
  if (waiting && waiting.length === 0) {
    call_lines_waiting_by_caller.delete(caller_call_id);
  }
  return line;
}

/** The line each open call's answer will have left from, until its came-out line is written. */
const left_from_line_by_call = new Map<string, () => number>();

/* ---------- the limits of a call, DL29 ---------- */

/**
 * One round of a loop: the call's round counter goes up, and a round over the limit makes no
 * line and stays open until the next round or the loop's ending finishes it.
 */
function note_a_loop_iteration_within_its_limits(
  place: number,
  round: number,
  with_by_name: ReadonlyArray<readonly [string, unknown]>,
): boolean {
  return note_a_round_within_its_limits(place, () =>
    note_a_loop_iteration(place, round, with_by_name),
  );
}

/**
 * A loop ended: the line carries the real rounds and recorded rounds the marked loop counted,
 * and the saves, refusals and errors a limit hid, when it hid any.
 */
function note_a_loop_ended_within_its_limits(
  place: number,
  rounds: number,
  ended_by: string,
  rounds_recorded: number,
): void {
  note_a_loop_ended(
    place,
    rounds,
    ended_by,
    rounds_recorded,
    take_the_counts_the_limit_did_not_record(),
  );
}

/**
 * The frame helper with its call-line note beside it. Marked code imports the helper by name
 * and nothing else, so the note hangs on the helper it already imports. The five change kinds of
 * piece 10.5 and the ten kinds of piece 10.6 hang here too, for the same reason: a marked file
 * imports this helper already, and no line of the mark step has to learn a new import for them.
 */
export const run_call_inside_its_frame = Object.assign(run_one_call_inside_its_frame, {
  note_the_line_of_a_call_being_made,
  begin_a_constructor,
  finish_a_constructor,
  make_a_new_object,
  note_a_getter_read,
  note_a_setter_write,
  note_a_field_write,
  note_a_declared_local,
  note_a_local_write,
  note_a_branch_taken,
  note_a_conditional_branch,
  note_a_loop_iteration: note_a_loop_iteration_within_its_limits,
  note_a_loop_ended: note_a_loop_ended_within_its_limits,
  finish_a_round_that_was_not_recorded,
  note_a_wait_suspended,
  note_a_wait_resumed,
  note_a_yield_suspended,
  note_a_yield_resumed,
  note_a_threw,
  note_a_caught,
  note_a_finally_ran,
  throw_the_error_again,
});

/**
 * The same for a call of watched code into code that is not watched. The call is one call of
 * the tree; its lines are the outside-call kinds. Before the call, a recording door value is
 * written on a request handed to a binding that has `fetch`, and any door value that came from
 * outside is removed first (WR7). `args` is read and written before the call, so the call uses
 * the very arguments the line copied.
 */
export function run_an_outside_call_inside_its_frame<T>(
  place: number,
  name: string,
  receiver: unknown,
  args: unknown[],
  call: () => T,
): T {
  const crossed = prepare_a_request_for_another_program(receiver, args);
  const kinds: KindsOfOneCall = {
    went_in_kind: "outside_call_went_in",
    came_out_kind: "outside_call_came_out",
  };
  const frame = open_the_call_and_write_its_went_in_line({
    kinds,
    place,
    function_name: name,
    whether_it_is_a_method: true,
    whether_an_outside_call: true,
    make_the_data: () =>
      make_the_data_of_an_outside_call_that_went_in({
        receiver,
        arguments_given: args,
        whether_it_crossed_into_another_program: crossed,
      }),
  });
  if (!frame) {
    return call();
  }
  // :371 - the receiver's text before the call, copied by the same copy code that copies it
  // after, so a change in place (a map or set keeps its identity) is still seen.
  const receiver_text_before = copy_a_value_for_a_line(receiver, "on");
  let result: T;
  try {
    result = run_inside_the_frame_of_a_call(frame, call);
  } catch (error) {
    write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, false, { left_by_error: error }, true, receiver_text_before);
    throw error;
  }
  if (whether_value_is_a_native_promise(result)) {
    watch_a_native_promise_until_it_settles(frame, kinds, place, receiver, false, result, true, receiver_text_before);
    return result;
  }
  write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, false, { answer: result }, true, receiver_text_before);
  return result;
}

/**
 * The same for a generator or async generator function. The call is made now, when the
 * generator function is called. The generator object the product gets back is the object the
 * original would have returned: its own `next`, `throw` and `return` are replaced by versions
 * that run the original method inside the call's frame and write the came-out line when one of
 * them reports done, throws, or closes the generator with `return`. A resume that is running
 * keeps the recording open; a generator waiting for its next `next` does not.
 */
export function run_generator_call_inside_its_frame<G extends object>(
  kinds: KindsOfOneCall,
  place: number,
  function_name: string,
  receiver: unknown,
  whether_it_is_a_method: boolean,
  given: () => ReadonlyArray<readonly [string, unknown]>,
  make_the_generator_object: () => G,
  the_generator_function?: Function,
  left_from_line?: () => number,
): G {
  const frame = open_the_call_and_write_its_went_in_line({
    kinds,
    place,
    function_name,
    whether_it_is_a_method,
    make_the_data: (frame) =>
      make_the_data_of_a_function_that_went_in({
        function_name,
        whether_it_is_a_method,
        receiver,
        given_by_name: given(),
        level: frame.level,
      }),
    counts_as_open_work: false,
  });
  if (!frame) {
    return make_the_generator_object();
  }
  if (left_from_line) {
    left_from_line_by_call.set(frame.call_id, left_from_line);
  }
  let generator: G;
  try {
    generator = run_inside_the_frame_of_a_call(frame, make_the_generator_object);
  } catch (error) {
    write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { left_by_error: error });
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
        kinds,
        place,
        receiver,
        whether_it_is_a_method,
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

function open_the_call_and_write_its_went_in_line(options: {
  kinds: KindsOfOneCall;
  place: number;
  function_name: string;
  whether_it_is_a_method: boolean;
  make_the_data: (frame: CallFrame) => Record<string, unknown>;
  counts_as_open_work?: boolean;
  whether_an_outside_call?: boolean;
}): CallFrame | undefined {
  /* The note of the call being made belongs to a watched call only: an outside call must not
     take it, or the watched call it stands beside (in an argument, say) would lose its line. */
  const caller_frame = read_current_frame_of_this_flow();
  const called_at_line =
    options.kinds.went_in_kind === "function_went_in" && caller_frame
      ? take_the_line_of_the_call_being_made(caller_frame.call_id)
      : undefined;
  if (!read_watched_recording_context()) {
    return undefined;
  }
  const frame = open_a_call_in_this_flow(
    part_of_this_program_from_the_build(),
    options.function_name,
    options.counts_as_open_work ?? true,
    options.whether_an_outside_call ?? false,
  );
  note_a_call_opened_within_its_limits(frame, caller_frame, options.place);
  try {
    const data = options.make_the_data(frame);
    if (options.kinds.went_in_kind === "function_went_in" && called_at_line !== undefined) {
      // The line of the call expression in the caller's file, absent for the first call of a
      // recording (no caller) (table 1.4).
      data.called_at_line = called_at_line;
    }
    const written = make_one_line({
      moment: options.kinds.went_in_kind,
      place: options.place,
      call: frame.call_id,
      called_by: frame.called_by,
      position: frame.position,
      data,
    });
    if (!written) {
      if (close_the_frame_of_a_call(frame)) {
        note_a_call_closed_within_its_limits(frame);
      }
      return undefined;
    }
    return frame;
  } catch {
    if (close_the_frame_of_a_call(frame)) {
      note_a_call_closed_within_its_limits(frame);
    }
    return undefined;
  }
}

/* ---------- the saved mark ---------- */

/**
 * The records whose `saved` mark was already written, keyed by the `changes_saved` list object
 * (:379). A caller that passes the same answer on shows the record in its own copied answer but
 * gets no second mark.
 */
const change_records_already_marked = new WeakSet<object>();

/** The reason kind of an entry that carries neither old nor new (:381). */
const REASON_KIND_OF_AN_EMPTY_CHANGE_ENTRY = "change_entry_has_neither_old_nor_new";

/**
 * The `saved` mark (:375-383): the answer is an object with a field `changes_saved`, a list of
 * `{ table, row, field, old, new }`, read from the answer the runtime already holds, with no
 * second read. `row`, `old` and `new` are copied by the value-text rule; `table` and `field` are
 * plain text. One mark per record, on the innermost line only. An entry carrying neither old nor
 * new is a fault, recorded as a refused mark with the law's reason kind, never silently.
 */
function add_the_saved_mark_of_the_answer(data: Record<string, unknown>, answer: unknown): void {
  try {
    if (!answer || typeof answer !== "object") {
      return;
    }
    // Read the field itself, never through a getter: copying never runs a getter (DL4).
    const descriptor = Object.getOwnPropertyDescriptor(answer, "changes_saved");
    if (!descriptor || !("value" in descriptor)) {
      return;
    }
    const changes_saved = descriptor.value;
    if (!Array.isArray(changes_saved) || change_records_already_marked.has(changes_saved)) {
      return;
    }
    change_records_already_marked.add(changes_saved);
    const saved: Array<Record<string, unknown>> = [];
    for (const entry of changes_saved) {
      const record =
        entry && typeof entry === "object" && !Array.isArray(entry)
          ? (entry as Record<string, unknown>)
          : null;
      const whether_old_is_there = record
        ? Object.prototype.hasOwnProperty.call(record, "old")
        : false;
      const whether_new_is_there = record
        ? Object.prototype.hasOwnProperty.call(record, "new")
        : false;
      if (!record || (!whether_old_is_there && !whether_new_is_there)) {
        note_the_empty_change_entry(data);
        continue;
      }
      const one: Record<string, unknown> = {
        table: String(record.table ?? ""),
        row: copy_a_value_for_a_line(record.row, "row"),
        field: String(record.field ?? ""),
      };
      if (whether_old_is_there) {
        one.old = copy_a_value_for_a_line(record.old, "old");
      }
      if (whether_new_is_there) {
        one.new = copy_a_value_for_a_line(record.new, "new");
      }
      saved.push(one);
    }
    if (saved.length > 0) {
      data.saved = saved;
    }
  } catch {
    // Logging never changes the product.
  }
}

/** An entry with neither old nor new is a refused mark, never a silent drop (:381). */
function note_the_empty_change_entry(data: Record<string, unknown>): void {
  if (data.refused === undefined) {
    data.refused = REASON_KIND_OF_AN_EMPTY_CHANGE_ENTRY;
  }
}

/** The came-out line is written first and the call is closed after it, so a drain that wakes on the close finds the line. */
function write_that_the_call_came_out_and_close_it(
  frame: CallFrame,
  kinds: KindsOfOneCall,
  place: number,
  receiver: unknown,
  whether_it_is_a_method: boolean,
  settled_with: { answer: unknown } | { left_by_error: unknown },
  whether_an_outside_call = false,
  receiver_text_before?: string,
): void {
  const left_from_line = left_from_line_by_call.get(frame.call_id);
  left_from_line_by_call.delete(frame.call_id);
  try {
    if (frame.closed) {
      return;
    }
    if (whether_an_outside_call && frame_fault_for_the_gate_row === "write_only_the_went_in_line") {
      // The fault: an outside call's ending is never written. The finally still closes the frame.
      return;
    }
    const settled_with_for_the_line =
      frame_fault_for_the_gate_row === "drop_left_by_error" && "left_by_error" in settled_with
        ? { answer: undefined }
        : settled_with;
    let data: Record<string, unknown>;
    if (whether_an_outside_call) {
      data = make_the_data_of_an_outside_call_that_came_out({
        settled_with: settled_with_for_the_line,
        receiver,
        receiver_text_before,
      });
    } else {
      data = make_the_data_of_a_function_that_came_out({
        settled_with: settled_with_for_the_line,
        whether_it_is_a_method,
        receiver,
      });
      if ("answer" in settled_with_for_the_line) {
        add_the_saved_mark_of_the_answer(data, settled_with_for_the_line.answer);
      }
    }
    if (left_from_line && !whether_an_outside_call) {
      const line = left_from_line();
      if (typeof line === "number" && Number.isFinite(line)) {
        // The line of the return or throw that ran, or the function's last line (table 1.4).
        data.left_from_line = line;
      }
    }
    make_one_line({
      moment: kinds.came_out_kind,
      place,
      call: frame.call_id,
      called_by: frame.called_by,
      position: String(frame.next_position++),
      data,
    });
  } catch {
    // Logging never changes what the product does.
  } finally {
    try {
      if (close_the_frame_of_a_call(frame)) {
        note_a_call_closed_within_its_limits(frame);
      }
    } catch {
      // Logging never changes what the product does.
    }
  }
}

/* ---------- the door ---------- */

const RECORDING_DOOR_HEADER = "x-workbench-recording-door";

/**
 * The fault a gate row switches on to prove its check: the door is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type DoorFaultForOneGateRow = "none" | "keep_the_forged_door_value";

let door_fault_for_the_gate_row: DoorFaultForOneGateRow = "none";

export function switch_the_door_fault_for_one_gate_row(fault: DoorFaultForOneGateRow): void {
  door_fault_for_the_gate_row = fault;
}

/**
 * Removes a recording door value that arrived from outside, and writes the real one when this
 * flow has a recording. Only a request handed to something with `fetch` is touched. Returns
 * whether a door value was written.
 */
function prepare_a_request_for_another_program(receiver: unknown, args: unknown[]): boolean {
  try {
    if (!receiver || typeof (receiver as { fetch?: unknown }).fetch !== "function") {
      return false;
    }
    const first = args[0];
    if (typeof Request === "undefined" || !(first instanceof Request)) {
      return false;
    }
    const headers = new Headers(first.headers);
    if (door_fault_for_the_gate_row !== "keep_the_forged_door_value") {
      headers.delete(RECORDING_DOOR_HEADER);
    }
    let wrote = false;
    if (read_watched_recording_context()) {
      const wire = write_the_recording_door_value();
      if (wire !== undefined) {
        headers.set(RECORDING_DOOR_HEADER, wire);
        wrote = true;
      }
    }
    args[0] = new Request(first, { headers });
    return wrote;
  } catch {
    return false;
  }
}

/* ---------- settling ---------- */

function whether_value_is_a_native_promise(value: unknown): value is Promise<unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Promise.prototype;
}

/** Observes the promise without replacing it. The promise the product returned is the promise the caller gets. */
function watch_a_native_promise_until_it_settles(
  frame: CallFrame,
  kinds: KindsOfOneCall,
  place: number,
  receiver: unknown,
  whether_it_is_a_method: boolean,
  promise: Promise<unknown>,
  whether_an_outside_call = false,
  receiver_text_before?: string,
): void {
  try {
    Promise.prototype.then.call(
      promise,
      (answer: unknown) => {
        write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer }, whether_an_outside_call, receiver_text_before);
      },
      (error: unknown) => {
        write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { left_by_error: error }, whether_an_outside_call, receiver_text_before);
      },
    );
  } catch {
    write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer: undefined }, whether_an_outside_call, receiver_text_before);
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
  if (
    Object.prototype.hasOwnProperty.call(prototype_of_the_function, "constructor") &&
    (prototype_of_the_function as { constructor: unknown }).constructor === the_generator_function
  ) {
    delete (prototype_of_the_function as { constructor?: unknown }).constructor;
  }
  Object.setPrototypeOf(generator, prototype_of_the_function);
}

function replace_the_generator_method_with_one_that_runs_in_the_frame(
  generator: object,
  method_name: "next" | "throw" | "return",
  frame: CallFrame,
  kinds: KindsOfOneCall,
  place: number,
  receiver: unknown,
  whether_it_is_a_method: boolean,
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
      return Reflect.apply(original, this, args);
    }
    state.begin_a_resume_that_is_running();
    let result: unknown;
    if (!whether_async) {
      control.a_sync_resume_is_running = true;
    }
    try {
      result = run_inside_the_frame_of_a_call(frame, () => {
        // A `throw` or a `return` into a suspended yield never reaches the marked source's own
        // note of what came back, so the resume writes the error or the closing value here,
        // before the body runs. A `next` writes nothing: the marked source writes its value.
        note_the_resume_of_a_suspended_yield(frame, method_name, args[0]);
        return Reflect.apply(original, this, args);
      });
    } catch (error) {
      control.a_sync_resume_is_running = false;
      write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { left_by_error: error });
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
                write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer: (step as { value?: unknown }).value });
              }
              state.end_a_resume_that_was_running();
            },
            (error: unknown) => {
              write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { left_by_error: error });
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
      write_that_the_call_came_out_and_close_it(frame, kinds, place, receiver, whether_it_is_a_method, { answer: (result as { value?: unknown }).value });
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
