import { WatchedRecordingContext as WatchedRecordingContextForValidation } from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * Whole delivery good, or refused (400, nothing stored). The delivery is checked by its shape:
 * every object lists exactly the fields the law gives it, the wire version is 2, the recording
 * names its tier and its key, and each line and value is complete.
 */

const DELIVERY_KEYS = new Set([
  "wire_version",
  "recording",
  "build",
  "part",
  "program",
  "places",
  "hangs_under",
  "delivery_number",
  "lines",
  "values",
  "dropped_before",
  "last",
  "code_record",
]);

const CODE_RECORD_KEYS = new Set([
  "build",
  "file",
  "file_text",
  "file_text_piece",
  "file_text_pieces",
  "functions",
  "places",
  "startup_values",
]);

const STARTUP_VALUE_KEYS = new Set(["name", "text", "piece", "pieces"]);

const RECORDING_KEYS = new Set([
  "which_watched_recording_tier",
  "recording_key_for_tier_1",
  "ephemeral_watch_key_for_tier_2",
  "thing_name_for_home_row",
  "attempt_number_for_thing",
  "how_this_run_was_started_when_known",
  "trigger_words_for_temporary_run",
]);

const LINE_KEYS = new Set([
  "program",
  "number",
  "moment",
  "place",
  "call",
  "called_by",
  "position",
  "time",
  "data",
]);

const VALUE_KEYS = new Set(["program", "value_number", "piece", "pieces", "text"]);

const HANGS_UNDER_KEYS = new Set(["call", "position"]);

const PLACE_KEYS = new Set([
  "place_number",
  "file",
  "line",
  "function_name",
  "class_name",
  "name",
  "kind_word",
  "source_text_of_the_test",
  "written_types",
  "written_inside",
  "asks_an_ai_model",
]);

function has_only_keys(object: unknown, allowed: Set<string>): boolean {
  return (
    Boolean(object) &&
    typeof object === "object" &&
    !Array.isArray(object) &&
    Object.keys(object as Record<string, unknown>).every((key) => allowed.has(key))
  );
}

function is_a_whole_number(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value);
}

export function validate_batch_envelope_against_rules(
  envelope: DevLogBatchEnvelope,
  options: { whether_the_required_delivery_fields_are_required?: boolean } = {},
): { ok: true } | { ok: false; reason: string } {
  const whether_required = options.whether_the_required_delivery_fields_are_required !== false;
  const raw = envelope as unknown as Record<string, unknown>;
  if (!has_only_keys(raw, DELIVERY_KEYS)) {
    return { ok: false, reason: "batch delivery has unknown keys" };
  }
  if (raw.wire_version !== 2) {
    return { ok: false, reason: "batch delivery must have wire_version 2" };
  }
  if (whether_required) {
    // Whole delivery good, or refused: the delivery shape's own fields are all required.
    if (typeof raw.build !== "string") {
      return { ok: false, reason: "batch delivery is missing its build" };
    }
    if (typeof raw.part !== "string") {
      return { ok: false, reason: "batch delivery is missing its part" };
    }
    // The program that opened the run sends "" as its program, so empty is a value, not a miss.
    if (typeof raw.program !== "string") {
      return { ok: false, reason: "batch delivery is missing its program" };
    }
    if (
      !raw.hangs_under ||
      typeof raw.hangs_under !== "object" ||
      !has_only_keys(raw.hangs_under, HANGS_UNDER_KEYS) ||
      typeof (raw.hangs_under as Record<string, unknown>).call !== "string" ||
      !is_a_whole_number((raw.hangs_under as Record<string, unknown>).position)
    ) {
      return { ok: false, reason: "batch delivery is missing its hangs_under call and position" };
    }
    if (!is_a_whole_number(raw.delivery_number) || (raw.delivery_number as number) < 0) {
      return { ok: false, reason: "batch delivery is missing its delivery number" };
    }
    if (!Array.isArray(raw.places)) {
      return { ok: false, reason: "batch delivery is missing its places" };
    }
    if (!Array.isArray(raw.values)) {
      return { ok: false, reason: "batch delivery is missing its values" };
    }
  }
  const recording = envelope.recording;
  if (!has_only_keys(recording, RECORDING_KEYS)) {
    return { ok: false, reason: "recording has unknown keys" };
  }
  try {
    // The same rules as the runtime's context: a tier 2 delivery may not carry a tier 1 key.
    WatchedRecordingContextForValidation.create(recording);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  if (recording.which_watched_recording_tier === "tier_1") {
    if (!recording.recording_key_for_tier_1) {
      return { ok: false, reason: "tier_1 recording is missing its recording key" };
    }
  } else if (recording.which_watched_recording_tier === "tier_2") {
    if (!recording.ephemeral_watch_key_for_tier_2) {
      return { ok: false, reason: "tier_2 recording is missing its ephemeral watch key" };
    }
  } else {
    return { ok: false, reason: "recording names no tier" };
  }
  if (!Array.isArray(envelope.lines)) {
    return { ok: false, reason: "batch delivery has no lines" };
  }
  for (const line of envelope.lines) {
    if (!has_only_keys(line, LINE_KEYS)) {
      return { ok: false, reason: "line has unknown keys" };
    }
    if (!line.program || !is_a_whole_number(line.number) || line.number < 1) {
      return { ok: false, reason: "line is missing its program or a positive number" };
    }
    if (typeof line.moment !== "string" || !line.moment) {
      return { ok: false, reason: "line is missing its moment" };
    }
    if (!is_a_whole_number(line.place) || line.place < 0) {
      return { ok: false, reason: "line is missing its place number" };
    }
    if (
      typeof line.call !== "string" ||
      typeof line.called_by !== "string" ||
      typeof line.position !== "string" ||
      typeof line.time !== "number" ||
      !line.data ||
      typeof line.data !== "object"
    ) {
      return { ok: false, reason: "line is missing its call, called_by, position, time or data" };
    }
  }
  for (const value of envelope.values ?? []) {
    if (!has_only_keys(value, VALUE_KEYS)) {
      return { ok: false, reason: "value piece has unknown keys" };
    }
    if (
      !value.program ||
      !is_a_whole_number(value.value_number) ||
      !is_a_whole_number(value.piece) ||
      !is_a_whole_number(value.pieces) ||
      typeof value.text !== "string"
    ) {
      return { ok: false, reason: "value piece is incomplete" };
    }
  }
  for (const place of envelope.places ?? []) {
    if (!has_only_keys(place, PLACE_KEYS)) {
      return { ok: false, reason: "place row has unknown keys" };
    }
    if (!is_a_whole_number(place.place_number) || place.place_number < 1) {
      return { ok: false, reason: "place row has no place number" };
    }
  }
  if (raw.code_record !== undefined) {
    const part = raw.code_record as Record<string, unknown>;
    if (!has_only_keys(part, CODE_RECORD_KEYS)) {
      return { ok: false, reason: "code record part has unknown keys" };
    }
    if (typeof part.build !== "string" || typeof part.file !== "string") {
      return { ok: false, reason: "code record part is missing its build or file" };
    }
    if (
      typeof part.file_text !== "string" ||
      !is_a_whole_number(part.file_text_piece) ||
      !is_a_whole_number(part.file_text_pieces) ||
      (part.file_text_pieces as number) < 0 ||
      (part.file_text_piece as number) < 0 ||
      ((part.file_text_pieces as number) === 0 && (part.file_text_piece as number) !== 0)
    ) {
      return { ok: false, reason: "code record part is missing its file text pieces" };
    }
    if (!Array.isArray(part.functions) || !Array.isArray(part.places) || !Array.isArray(part.startup_values)) {
      return { ok: false, reason: "code record part is missing its functions, places or start-up values" };
    }
    for (const value of part.startup_values) {
      if (
        !has_only_keys(value, STARTUP_VALUE_KEYS) ||
        typeof (value as Record<string, unknown>).name !== "string" ||
        typeof (value as Record<string, unknown>).text !== "string" ||
        !is_a_whole_number((value as Record<string, unknown>).piece) ||
        !is_a_whole_number((value as Record<string, unknown>).pieces)
      ) {
        return { ok: false, reason: "start-up value piece is incomplete" };
      }
    }
  }
  return { ok: true };
}
