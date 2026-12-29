import { types as node_types } from "node:util";

import { program_prefix_of_this_isolate } from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import { hide_secrets_while_copying } from "./hide_secrets_while_copying";
import {
  stored_value_mark,
  SYMBOL_KEY_OF_THE_PRIVATE_FIELDS_READER,
} from "./types_for_dev_log_line_and_envelope";

/**
 * DL36, DL37 and table 1.3: one full copy of a value as it was at that moment.
 *
 * - Text, number, true or false, null are copied as themselves. A text over 200 characters
 *   becomes a stored value: the line holds `{"$stored_value": 7}`, and the text is kept with the
 *   delivery's values.
 * - Lists, plain objects, maps, sets, dates, errors and bytes are copied whole, at any depth.
 * - Each object gets a number the first time this program sees it, and keeps it. An object that
 *   an earlier run already numbered is marked "made before this run".
 * - A function is `[function reserve]`; a request or response shows its method and address or
 *   status and "body not read"; a promise is `[promise #12]`; an object inside itself is
 *   `[same object as #5 above]`; a getter on a plain object is `[getter, not run]`; any other
 *   platform object is `ClassName #N`; a value whose copying fails is
 *   `[could not be copied: reason]`.
 * - No secret is copied (DL30): hiding happens here, while the copy is made.
 *
 * The text of a copied value: a text is JSON-quoted; a list is `[item,item]`; a plain object is
 * `{key:value}`, a key JSON-quoted only when it is not a plain name; a map is `Map{key=>value}`,
 * a set `Set{item}`, a date `Date(ISO text)`, an error `Name: message{fields}`, bytes
 * `[bytes: base64]`; a class object is `ClassName #N{fields}`.
 */

const LONGEST_TEXT_KEPT_INLINE = 200;

/**
 * The fault a gate row switches on to prove its check: the copy is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type CopyFaultForOneGateRow =
  | "none"
  | "copy_a_proxy_as_if_it_were_a_plain_object"
  | "drop_the_extra_fields_beside_a_builtin_part";

let copy_fault_for_the_gate_row: CopyFaultForOneGateRow = "none";

export function switch_the_copy_fault_for_one_gate_row(fault: CopyFaultForOneGateRow): void {
  copy_fault_for_the_gate_row = fault;
}

type StoredValueInThisProgram = {
  program: string;
  value_number: number;
  text: string;
  sent: boolean;
};

type CopyStateForOneProgram = {
  object_numbers: WeakMap<object, number>;
  next_object_number: number;
  object_numbers_made_before_this_run: Set<number>;
  value_number_by_text: Map<string, number>;
  values: Map<number, StoredValueInThisProgram>;
  next_value_number: number;
};

/** Module state is per isolate, so it is per program: one isolate sends one program prefix. */
const state_by_program = new Map<string, CopyStateForOneProgram>();
/** Objects numbered by any earlier run of this isolate, to mark "made before this run". */
const objects_numbered_by_an_earlier_run = new WeakSet<object>();

/**
 * One state per program per run: the law numbers objects by the first time a run sees them, so a
 * new run starts its own numbering and marks objects an earlier run numbered.
 */
function state_key_of_this_program_and_run(): string {
  const context = read_watched_recording_context();
  const run = !context
    ? "no-recording"
    : context.which_watched_recording_tier === "tier_1"
      ? `tier1:${context.recording_key_for_tier_1}`
      : `tier2:${context.ephemeral_watch_key_for_tier_2}`;
  return `${program_prefix_of_this_isolate()}\u0000${run}`;
}

function state_of_this_program(): CopyStateForOneProgram {
  const program = state_key_of_this_program_and_run();
  let state = state_by_program.get(program);
  if (!state) {
    state = {
      object_numbers: new WeakMap(),
      next_object_number: 1,
      object_numbers_made_before_this_run: new Set(),
      value_number_by_text: new Map(),
      values: new Map(),
      next_value_number: 1,
    };
    state_by_program.set(program, state);
  }
  return state;
}

function number_for_object(object: object, state: CopyStateForOneProgram): number {
  const known = state.object_numbers.get(object);
  if (known !== undefined) {
    return known;
  }
  const number = state.next_object_number;
  state.next_object_number += 1;
  state.object_numbers.set(object, number);
  if (objects_numbered_by_an_earlier_run.has(object)) {
    state.object_numbers_made_before_this_run.add(number);
  }
  objects_numbered_by_an_earlier_run.add(object);
  return number;
}

/**
 * Keeps one text as a stored value of this program, or returns the value it already has: the
 * same text is one value per program (DL36). The mark is what a line holds in its place.
 */
export function keep_a_text_as_a_stored_value(text: string): { mark: string; value_number: number } {
  const state = state_of_this_program();
  let value_number = state.value_number_by_text.get(text);
  if (value_number === undefined) {
    value_number = state.next_value_number;
    state.next_value_number += 1;
    state.value_number_by_text.set(text, value_number);
    state.values.set(value_number, {
      program: program_prefix_of_this_isolate(),
      value_number,
      text,
      sent: false,
    });
  }
  const mark = stored_value_mark(value_number);
  return { mark: `{"$stored_value":${mark.$stored_value}}`, value_number };
}

function stored_value_for_text(text: string): string {
  return keep_a_text_as_a_stored_value(text).mark;
}

/** The values this program has not sent yet, each once, in number order. */
export function take_the_unsent_values_of_this_program(): Array<{
  value_number: number;
  text: string;
}> {
  const state = state_of_this_program();
  return [...state.values.values()]
    .filter((value) => !value.sent)
    .sort((left, right) => left.value_number - right.value_number)
    .map((value) => ({ value_number: value.value_number, text: value.text }));
}

/** A value counts as sent only when its delivery was accepted. */
export function mark_these_values_sent(value_numbers: readonly number[]): void {
  const state = state_of_this_program();
  for (const value_number of value_numbers) {
    const value = state.values.get(value_number);
    if (value) {
      value.sent = true;
    }
  }
}

function copy_a_text(text: string, field_name: string): string {
  const hidden = hide_secrets_while_copying(text, field_name);
  if (hidden !== text) {
    return JSON.stringify(hidden);
  }
  if (text.length > LONGEST_TEXT_KEPT_INLINE) {
    return stored_value_for_text(text);
  }
  return JSON.stringify(text);
}

function plain_name(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function copy_fields_of_an_object(
  object: object,
  state: CopyStateForOneProgram,
  objects_on_the_way: Map<object, number>,
): string {
  const fields: string[] = [];
  // #private fields: the marked copy of the class has a symbol-keyed member that hands them out.
  try {
    const reader = (object as Record<symbol, unknown>)[Symbol.for(SYMBOL_KEY_OF_THE_PRIVATE_FIELDS_READER)];
    if (typeof reader === "function") {
      const private_fields = (reader as () => Record<string, unknown>).call(object);
      for (const [key, value] of Object.entries(private_fields ?? {})) {
        fields.push(`${key}:${copy_one_value(value, key, state, objects_on_the_way)}`);
      }
    }
  } catch {
    // A class that cannot answer leaves its private fields out; the copy of the others stands.
  }
  for (const key of Object.keys(object)) {
    if (Array.isArray(object) && /^(0|[1-9][0-9]*)$/.test(key)) {
      // An array's items are its list part, copied by the list row; only other fields are extra.
      continue;
    }
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (descriptor?.get || descriptor?.set) {
      fields.push(`${plain_name(key) ? key : JSON.stringify(key)}:[getter, not run]`);
      continue;
    }
    let value: unknown;
    try {
      value = (object as Record<string, unknown>)[key];
    } catch (error) {
      fields.push(
        `${plain_name(key) ? key : JSON.stringify(key)}:[could not be copied: ${error instanceof Error ? error.message : String(error)}]`,
      );
      continue;
    }
    fields.push(
      `${plain_name(key) ? key : JSON.stringify(key)}:${copy_one_value(value, key, state, objects_on_the_way)}`,
    );
  }
  return fields.join(",");
}

function base64_of_bytes(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function class_name_of(value: object): string {
  try {
    const constructor = (value as { constructor?: { name?: string } }).constructor;
    return constructor?.name || "Object";
  } catch {
    return "Object";
  }
}

/**
 * A plain built-in is its built-in text. An object of a watched class that extends one keeps that
 * text and adds its own fields after it, as table 1.3's watched-class row says.
 */
function text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
  object: object,
  builtin_prototype: object,
  builtin_text: string,
  number: number,
  state: CopyStateForOneProgram,
  objects_on_the_way: Map<object, number>,
): string {
  if (Object.getPrototypeOf(object) === builtin_prototype) {
    return builtin_text;
  }
  const class_part = `${class_name_of(object)} #${number}`;
  if (copy_fault_for_the_gate_row === "drop_the_extra_fields_beside_a_builtin_part") {
    return class_part;
  }
  const fields = copy_fields_of_an_object(object, state, objects_on_the_way);
  return fields ? `${class_part} ${builtin_text}{${fields}}` : `${class_part} ${builtin_text}`;
}

function copy_one_value(
  value: unknown,
  field_name: string,
  state: CopyStateForOneProgram,
  objects_on_the_way: Map<object, number>,
): string {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  if (typeof value === "string") {
    return copy_a_text(value, field_name);
  }
  if (typeof value === "number") {
    if (Number.isNaN(value)) {
      return "NaN";
    }
    if (value === Infinity) {
      return "Infinity";
    }
    if (value === -Infinity) {
      return "-Infinity";
    }
    return String(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "bigint") {
    return `${value}n`;
  }
  if (typeof value === "symbol") {
    return value.toString();
  }
  if (typeof value === "function") {
    return "[function reserve]";
  }
  if (typeof value !== "object") {
    return String(value);
  }

  const object = value as object;
  const known_number = objects_on_the_way.get(object);
  if (known_number !== undefined) {
    return `[same object as #${known_number} above]`;
  }
  const number = number_for_object(object, state);
  objects_on_the_way.set(object, number);
  try {
    // A Proxy is shown by its kind and number, never copied through: every field read,
    // prototype read or key listing on a Proxy would run its traps (table 1.3, DL4).
    if (
      copy_fault_for_the_gate_row !== "copy_a_proxy_as_if_it_were_a_plain_object" &&
      typeof node_types.isProxy === "function" &&
      node_types.isProxy(object)
    ) {
      return `Proxy #${number}`;
    }
    if (object instanceof Date) {
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Date.prototype,
        `Date(${object.toISOString()})`,
        number,
        state,
        objects_on_the_way,
      );
    }
    if (object instanceof Error) {
      const fields = copy_fields_of_an_object(object, state, objects_on_the_way);
      const class_part =
        Object.getPrototypeOf(object) === Error.prototype ? "" : `${class_name_of(object)} #${number} `;
      return `${class_part}${object.name}: ${object.message}${fields ? `{${fields}}` : ""}`;
    }
    if (object instanceof Uint8Array) {
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Uint8Array.prototype,
        `[bytes: ${base64_of_bytes(object)}]`,
        number,
        state,
        objects_on_the_way,
      );
    }
    if (typeof Request !== "undefined" && object instanceof Request) {
      const url = new URL(object.url);
      return `${object.method} ${url.pathname}${url.search} · body not read`;
    }
    if (typeof Response !== "undefined" && object instanceof Response) {
      return `${object.status} · body not read`;
    }
    if (object instanceof Promise) {
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Promise.prototype,
        `[promise #${number}]`,
        number,
        state,
        objects_on_the_way,
      );
    }
    if (object instanceof Map) {
      const entries = [...object.entries()].map(
        ([key, entry]) =>
          `${copy_one_value(key, field_name, state, objects_on_the_way)}=>${copy_one_value(entry, field_name, state, objects_on_the_way)}`,
      );
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Map.prototype,
        `Map{${entries.join(",")}}`,
        number,
        state,
        objects_on_the_way,
      );
    }
    if (object instanceof Set) {
      const items = [...object.values()].map((item) =>
        copy_one_value(item, field_name, state, objects_on_the_way),
      );
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Set.prototype,
        `Set{${items.join(",")}}`,
        number,
        state,
        objects_on_the_way,
      );
    }
    const prototype = Object.getPrototypeOf(object);
    if (prototype === Object.prototype || prototype === null) {
      return `{${copy_fields_of_an_object(object, state, objects_on_the_way)}}`;
    }
    if (Array.isArray(object)) {
      const items = object.map((item) =>
        copy_one_value(item, field_name, state, objects_on_the_way),
      );
      return text_of_a_builtin_part_with_the_extra_fields_of_a_watched_subclass(
        object,
        Array.prototype,
        `[${items.join(",")}]`,
        number,
        state,
        objects_on_the_way,
      );
    }
    const fields = copy_fields_of_an_object(object, state, objects_on_the_way);
    const made_before = state.object_numbers_made_before_this_run.has(number)
      ? " (made before this run)"
      : "";
    return `${class_name_of(object)} #${number}${made_before}{${fields}}`;
  } catch (error) {
    return `[could not be copied: ${error instanceof Error ? error.message : String(error)}]`;
  } finally {
    objects_on_the_way.delete(object);
  }
}

/**
 * Copies one value for a line, as table 1.3 says. `field_name` is the name the value is held
 * under, when it has one, so hiding can use it (DL30). Never throws.
 */
export function copy_a_value_for_a_line(value: unknown, field_name = ""): string {
  try {
    return copy_one_value(value, field_name, state_of_this_program(), new Map());
  } catch (error) {
    return `[could not be copied: ${error instanceof Error ? error.message : String(error)}]`;
  }
}
