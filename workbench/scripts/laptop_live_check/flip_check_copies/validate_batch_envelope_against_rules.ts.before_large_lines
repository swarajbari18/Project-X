import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

const ENVELOPE_KEYS = new Set([
  "recording_context_snapshot",
  "lines",
  "batch_sequence_in_request",
  "ephemeral_watch_key",
]);

const SNAPSHOT_KEYS = new Set([
  "which_watched_recording_tier",
  "recording_key_for_tier_1",
  "ephemeral_watch_key_for_tier_2",
  "thing_name_for_home_row",
  "attempt_number_for_thing",
  "how_this_run_was_started_when_known",
]);

const LINE_KEYS = new Set([
  "run",
  "call",
  "called_by",
  "position",
  "part",
  "where",
  "moment",
  "logical_line_id",
  "fragment_index",
  "fragment_count",
  "payload",
]);

function hasOnlyKeys(
  obj: Record<string, unknown>,
  allowed: Set<string>,
): boolean {
  return Object.keys(obj).every((key) => allowed.has(key));
}

export function validate_batch_envelope_against_rules(
  envelope: DevLogBatchEnvelope,
): { ok: true } | { ok: false; reason: string } {
  const raw = envelope as unknown as Record<string, unknown>;
  if (!hasOnlyKeys(raw, ENVELOPE_KEYS)) {
    return { ok: false, reason: "batch envelope has unknown keys" };
  }
  const snap = envelope.recording_context_snapshot;
  if (!hasOnlyKeys(snap as unknown as Record<string, unknown>, SNAPSHOT_KEYS)) {
    return { ok: false, reason: "recording context snapshot has unknown keys" };
  }
  for (const line of envelope.lines) {
    if (!hasOnlyKeys(line as unknown as Record<string, unknown>, LINE_KEYS)) {
      return { ok: false, reason: "line row has unknown keys" };
    }
    try {
      validate_line_tier_rules(envelope, line);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, reason: message };
    }
  }
  return { ok: true };
}

function validate_line_tier_rules(
  envelope: DevLogBatchEnvelope,
  line: DevLogLineRow,
): void {
  const tier = envelope.recording_context_snapshot.which_watched_recording_tier;
  if (tier === "tier_1") {
    const key = envelope.recording_context_snapshot.recording_key_for_tier_1;
    if (!key) {
      throw new Error("tier_1 envelope missing recording key");
    }
    if (line.run !== key) {
      throw new Error("tier_1 line run field must match recording key");
    }
  } else {
    if (line.run !== "") {
      throw new Error("tier_2 line run field must be empty");
    }
    const watch =
      envelope.ephemeral_watch_key ??
      envelope.recording_context_snapshot.ephemeral_watch_key_for_tier_2;
    if (!watch) {
      throw new Error("tier_2 envelope missing ephemeral watch key");
    }
  }
}