import { types as node_types } from "node:util";

import {
  read_current_frame_of_this_flow,
  type CallFrame,
} from "./maintain_call_tree_state_for_run";
import { make_one_line_where_this_flow_stands_now } from "./make_one_line";
import { read_watched_recording_context } from "./read_watched_recording_context";
import {
  make_the_data_of_a_constructor_that_was_born,
  make_the_given_of_a_constructor,
} from "../moment_kinds/constructor_born/make_this_line";
import { make_the_data_of_a_getter_that_was_read } from "../moment_kinds/getter_read/make_this_line";
import {
  make_the_data_of_a_setter_that_was_written,
  make_the_given_of_a_setter,
} from "../moment_kinds/setter_write/make_this_line";
import { make_the_data_of_a_field_that_changed } from "../moment_kinds/field_changed/make_this_line";
import { make_the_data_of_a_local_that_changed } from "../moment_kinds/local_changed/make_this_line";

/**
 * The runtime half of the five kinds of piece 10.5 - what changed: objects, fields, variables,
 * getters and setters. Every line is made inside the call that used the changed thing (DL11,
 * table 1.4: a getter, setter or constructor opens no call of its own), every value is copied by
 * table 1.3 and hidden by DL30, and nothing here ever changes what the product returns or throws.
 *
 * The marked code reaches these helpers as members of `run_call_inside_its_frame`, the helper it
 * already imports, so a marked file needs no new import for them.
 */

/* ---------- constructor_born ---------- */

export type ConstructorBeingBorn = {
  place: number;
  given_parts: string[];
  made_through: string | undefined;
  checked_by: string | undefined;
  waiting_constructors: number;
  whether_failed: boolean;
  whether_written: boolean;
  constructing_function: unknown;
  class_name: string;
};

/** The constructors of objects being made now, innermost last. One object's chain shares one record. */
const constructors_being_born: ConstructorBeingBorn[] = [];

type NewSiteNote = {
  made_through: string | undefined;
  checked_by: string | undefined;
  taken: boolean;
};

/** What each `new` being made can add to the object its constructor will build. */
const new_site_notes: NewSiteNote[] = [];

function take_the_new_site_note(): { made_through: string | undefined; checked_by: string | undefined } | undefined {
  for (let index = new_site_notes.length - 1; index >= 0; index -= 1) {
    const note = new_site_notes[index]!;
    if (!note.taken) {
      note.taken = true;
      return { made_through: note.made_through, checked_by: note.checked_by };
    }
  }
  return undefined;
}

/**
 * Runs one `new` expression, so the constructor it calls can say the static method the `new`
 * ran inside and the check that ran before it. A `new` of unwatched code adds nothing, and the
 * note is always taken away again.
 */
export function make_a_new_object<T>(
  made_through: string | undefined,
  checked_by: string | undefined,
  make_it: () => T,
): T {
  if (!read_watched_recording_context()) {
    return make_it();
  }
  const note: NewSiteNote = { made_through, checked_by, taken: false };
  new_site_notes.push(note);
  try {
    return make_it();
  } finally {
    const index = new_site_notes.lastIndexOf(note);
    if (index >= 0) {
      new_site_notes.splice(index, 1);
    }
  }
}

/**
 * Opens one constructor: records its inputs in call order and joins the record of the object it
 * builds. A constructor reached by `super(...)` is the same object's chain: its new.target is the
 * same constructor as the record's, and it is another class of the chain. A `new` inside a
 * constructor is a new object, even of the same class: then it gets its own record.
 */
export function begin_a_constructor(
  place: number,
  given_by_name: ReadonlyArray<readonly [string, unknown]>,
  new_target: unknown,
  class_name: string,
): ConstructorBeingBorn | undefined {
  if (!read_watched_recording_context()) {
    return undefined;
  }
  try {
    const note = take_the_new_site_note();
    const given = make_the_given_of_a_constructor(given_by_name);
    const top = constructors_being_born[constructors_being_born.length - 1];
    if (
      top &&
      !top.whether_written &&
      top.constructing_function === new_target &&
      top.class_name !== class_name
    ) {
      if (given) {
        top.given_parts.push(given);
      }
      top.waiting_constructors += 1;
      return top;
    }
    const record: ConstructorBeingBorn = {
      place,
      given_parts: given ? [given] : [],
      made_through: note?.made_through,
      checked_by: note?.checked_by,
      waiting_constructors: 1,
      whether_failed: false,
      whether_written: false,
      constructing_function: new_target,
      class_name,
    };
    constructors_being_born.push(record);
    return record;
  } catch {
    return undefined;
  }
}

/**
 * Closes one constructor. The last constructor of the chain writes the one line, with the
 * object copied there. A chain that left by error writes no line: the object never reached its
 * caller.
 */
export function finish_a_constructor(
  record: ConstructorBeingBorn | undefined,
  whether_left_by_error: boolean,
  get_object: () => unknown,
): void {
  if (!record) {
    return;
  }
  record.waiting_constructors -= 1;
  if (whether_left_by_error) {
    record.whether_failed = true;
  }
  if (record.waiting_constructors > 0 || record.whether_written) {
    return;
  }
  record.whether_written = true;
  const index = constructors_being_born.lastIndexOf(record);
  if (index >= 0) {
    constructors_being_born.splice(index, 1);
  }
  if (record.whether_failed) {
    return;
  }
  try {
    const object = get_object();
    if (object !== null && (typeof object === "object" || typeof object === "function")) {
      // The object's class is a watched class from now on: its fields are watched everywhere.
      const constructor = (object as { constructor?: unknown }).constructor;
      if (typeof constructor === "function") {
        watched_constructors.add(constructor);
      }
    }
    make_one_line_where_this_flow_stands_now(
      "constructor_born",
      record.place,
      make_the_data_of_a_constructor_that_was_born({
        object,
        given: record.given_parts.filter((part) => part.length > 0).join(", "),
        made_through: record.made_through,
        checked_by: record.checked_by,
      }),
    );
  } catch {
    // Logging never changes what the product does.
  }
}

/* ---------- getter_read and setter_write ---------- */

/** Records one read of a getter, with the answer or with the error, and gives the reader the same answer. */
export function note_a_getter_read<T>(place: number, receiver: unknown, read_it: () => T): T {
  if (!read_watched_recording_context()) {
    return read_it();
  }
  let answer: T;
  try {
    answer = read_it();
  } catch (error) {
    try {
      make_one_line_where_this_flow_stands_now(
        "getter_read",
        place,
        make_the_data_of_a_getter_that_was_read({ receiver, settled_with: { left_by_error: error } }),
      );
    } catch {
      // Logging never changes what the product does.
    }
    throw error;
  }
  try {
    make_one_line_where_this_flow_stands_now(
      "getter_read",
      place,
      make_the_data_of_a_getter_that_was_read({ receiver, settled_with: { answer } }),
    );
  } catch {
    // Logging never changes what the product does.
  }
  return answer;
}

/**
 * Records one write through a setter: the inputs as they were given, the object, and the error
 * when the setter threw. The setter still throws the same error to its writer.
 */
export function note_a_setter_write<T>(
  place: number,
  receiver: unknown,
  given_by_name: ReadonlyArray<readonly [string, unknown]>,
  write_it: () => T,
): T {
  if (!read_watched_recording_context()) {
    return write_it();
  }
  const given = make_the_given_of_a_setter(given_by_name);
  try {
    const answer = write_it();
    try {
      make_one_line_where_this_flow_stands_now(
        "setter_write",
        place,
        make_the_data_of_a_setter_that_was_written({ receiver, given, settled_with: { wrote: true } }),
      );
    } catch {
      // Logging never changes what the product does.
    }
    return answer;
  } catch (error) {
    try {
      make_one_line_where_this_flow_stands_now(
        "setter_write",
        place,
        make_the_data_of_a_setter_that_was_written({ receiver, given, settled_with: { left_by_error: error } }),
      );
    } catch {
      // Logging never changes what the product does.
    }
    throw error;
  }
}

/* ---------- field_changed ---------- */

/**
 * The classes a run has made objects of. A write to an object of one of them is a write to a
 * watched object, wherever the write is written. The mark fills it when the source already says
 * the object is watched; the runtime fills it as objects of watched classes are made.
 */
const watched_constructors = new WeakSet<Function>();

function descriptor_of_the_field_on_the_chain(
  receiver: object,
  field: PropertyKey,
): PropertyDescriptor | undefined {
  let object: object | null = receiver;
  while (object) {
    const descriptor = Object.getOwnPropertyDescriptor(object, field);
    if (descriptor) {
      return descriptor;
    }
    object = Object.getPrototypeOf(object);
  }
  return undefined;
}

function whether_the_object_is_watched(receiver: object, whether_the_mark_resolved_it: boolean): boolean {
  if (whether_the_mark_resolved_it) {
    return true;
  }
  const constructor = (receiver as { constructor?: unknown }).constructor;
  return typeof constructor === "function" && watched_constructors.has(constructor);
}

/**
 * Runs one write to a field exactly as written, and records it when the object is a watched
 * object and the field is an own data field: the object, the old value, and the new one, or that
 * it was deleted. A write through a getter or setter is not a data-field write and is left to
 * those kinds. The write's own value (the assignment's answer, the delete's boolean, the
 * increment's answer) is returned unchanged.
 */
export function note_a_field_write<T>(
  place: number,
  receiver: unknown,
  field: unknown,
  whether_the_mark_resolved_it: boolean,
  whether_delete: boolean,
  write_it: (receiver: any, field: any) => T,
): T {
  const key = field as PropertyKey;
  let whether_to_record = false;
  let old_value: unknown;
  try {
    if (
      read_watched_recording_context() &&
      receiver !== null &&
      (typeof receiver === "object" || typeof receiver === "function") &&
      // A Proxy would run traps for every descriptor read; the write is left as written.
      !(typeof node_types.isProxy === "function" && node_types.isProxy(receiver))
    ) {
      const object = receiver as object;
      const descriptor = descriptor_of_the_field_on_the_chain(object, key);
      const whether_data_field = !descriptor || (!descriptor.get && !descriptor.set);
      whether_to_record =
        whether_data_field && whether_the_object_is_watched(object, whether_the_mark_resolved_it);
      if (whether_to_record) {
        old_value = (object as Record<PropertyKey, unknown>)[key];
      }
    }
  } catch {
    whether_to_record = false;
  }
  const result = write_it(receiver, field);
  try {
    if (whether_to_record) {
      const object = receiver as object;
      const constructor = (object as { constructor?: unknown }).constructor;
      if (typeof constructor === "function") {
        watched_constructors.add(constructor);
      }
      make_one_line_where_this_flow_stands_now(
        "field_changed",
        place,
        make_the_data_of_a_field_that_changed({
          receiver: object,
          field_name: String(key),
          old_value,
          new_value: whether_delete ? undefined : (object as Record<PropertyKey, unknown>)[key],
          whether_deleted: whether_delete,
        }),
      );
    }
  } catch {
    // Logging never changes what the product does.
  }
  return result;
}

/* ---------- local_changed ---------- */

type StateOfOneCall = Map<string, { value: unknown }>;

/** One state per open call per variable, kept on the frame that owns the variable. */
const changed_locals_by_call = new WeakMap<CallFrame, StateOfOneCall>();

/** The last write of each declaration, for a variable whose owning call has already closed. */
const last_write_of_a_declaration = new Map<string, { owner_call_id: string; value: unknown }>();

/**
 * The state of one variable is of one run: a new run must not read an old run's last value as
 * its own first write's `old`.
 */
function key_of_a_declaration_in_this_run(declaration_key: string): string {
  const context = read_watched_recording_context();
  const run = !context
    ? "no-recording"
    : context.which_watched_recording_tier === "tier_1"
      ? `tier1:${context.recording_key_for_tier_1}`
      : `tier2:${context.ephemeral_watch_key_for_tier_2}`;
  return `${run}\u0000${declaration_key}`;
}

function state_of_a_call(frame: CallFrame): StateOfOneCall {
  let state = changed_locals_by_call.get(frame);
  if (!state) {
    state = new Map();
    changed_locals_by_call.set(frame, state);
  }
  return state;
}

function frame_holding_the_state_of(declaration_key: string): CallFrame | undefined {
  for (let frame = read_current_frame_of_this_flow(); frame; frame = frame.parent) {
    if (changed_locals_by_call.get(frame)?.has(declaration_key)) {
      return frame;
    }
  }
  return undefined;
}

function frame_of_the_declaring_function(declaring_function_name: string): CallFrame | undefined {
  if (!declaring_function_name) {
    return undefined;
  }
  for (let frame = read_current_frame_of_this_flow(); frame; frame = frame.parent) {
    if (frame.function_name === declaring_function_name) {
      return frame;
    }
  }
  return undefined;
}

function the_write_state_of(
  declaration_key: string,
  declaring_function_name: string,
): {
  owner_frame: CallFrame | undefined;
  owner_call_id: string;
  old_value: { value: unknown } | undefined;
} {
  const frame =
    frame_holding_the_state_of(declaration_key) ?? frame_of_the_declaring_function(declaring_function_name);
  if (frame) {
    return {
      owner_frame: frame,
      owner_call_id: frame.call_id,
      old_value: changed_locals_by_call.get(frame)?.get(declaration_key),
    };
  }
  const last = last_write_of_a_declaration.get(key_of_a_declaration_in_this_run(declaration_key));
  if (last) {
    return {
      owner_frame: undefined,
      owner_call_id: last.owner_call_id,
      old_value: { value: last.value },
    };
  }
  // Nothing has recorded this variable yet: the write runs in the call it is written in, and
  // that is the best owner the runtime knows (a parameter of the running function, say).
  const current = read_current_frame_of_this_flow();
  return {
    owner_frame: current,
    owner_call_id: current?.call_id ?? "0",
    old_value: undefined,
  };
}

function record_the_new_value(
  declaration_key: string,
  owner_frame: CallFrame | undefined,
  owner_call_id: string,
  value: unknown,
): void {
  if (owner_frame) {
    state_of_a_call(owner_frame).set(declaration_key, { value });
  }
  last_write_of_a_declaration.set(key_of_a_declaration_in_this_run(declaration_key), { owner_call_id, value });
}

/**
 * Records the first write of a declared local: the declaration itself, a `catch` binding, a
 * loop's binding. The first time it has no `old`; a later write (a loop's next round, say) has
 * the value before it. Returns the value unchanged.
 *
 * It records any write whose new value is already known, the write staying written where the
 * product wrote it, so an `await` or `yield` in it never moves into a closure of the mark.
 */
export function note_a_declared_local<T>(
  place: number,
  declaration_key: string,
  variable_name: string,
  declaring_function_name: string,
  new_value: T,
): T {
  if (!read_watched_recording_context()) {
    return new_value;
  }
  try {
    const state = the_write_state_of(declaration_key, declaring_function_name);
    record_the_new_value(declaration_key, state.owner_frame, state.owner_call_id, new_value);
    make_one_line_where_this_flow_stands_now(
      "local_changed",
      place,
      make_the_data_of_a_local_that_changed({
        old_value_when_not_the_first_time: state.old_value,
        new_value,
        variable_name,
        belongs_to: state.owner_call_id,
      }),
    );
  } catch {
    // Logging never changes what the product does.
  }
  return new_value;
}

/**
 * Runs one write to a local exactly as written, records it with the value it had and the value
 * it got, and returns what the write returned (a postfix `++` gives the old value, an assignment
 * gives the assigned one). A write that throws records nothing.
 *
 * Only a write that cannot hold an `await` or `yield` is given to it: the write of a postfix
 * `++`/`--`, whose expression answers the old value.
 */
export function note_a_local_write<T>(
  place: number,
  declaration_key: string,
  variable_name: string,
  declaring_function_name: string,
  write_it: () => T,
  read_after: () => unknown,
): T {
  if (!read_watched_recording_context()) {
    return write_it();
  }
  let state: ReturnType<typeof the_write_state_of> | undefined;
  try {
    state = the_write_state_of(declaration_key, declaring_function_name);
  } catch {
    state = undefined;
  }
  const result = write_it();
  try {
    const new_value = read_after();
    if (state) {
      record_the_new_value(declaration_key, state.owner_frame, state.owner_call_id, new_value);
      make_one_line_where_this_flow_stands_now(
        "local_changed",
        place,
        make_the_data_of_a_local_that_changed({
          old_value_when_not_the_first_time: state.old_value,
          new_value,
          variable_name,
          belongs_to: state.owner_call_id,
        }),
      );
    }
  } catch {
    // Logging never changes what the product does.
  }
  return result;
}
