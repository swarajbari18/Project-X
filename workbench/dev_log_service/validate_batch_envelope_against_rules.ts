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
  return validate_the_fragment_numbers_of_the_lines_in_one_batch(envelope.lines);
}

/**
 * A fragment is numbered 0 to n-1 and says n; the fragments of one line agree on n; no fragment
 * appears twice in one batch. Fragments of one line may arrive in different batches, so a batch
 * is judged only on what it holds.
 */
function validate_the_fragment_numbers_of_the_lines_in_one_batch(
  lines: DevLogLineRow[],
): { ok: true } | { ok: false; reason: string } {
  const count_said_by_each_line = new Map<string, number>();
  const fragments_seen = new Set<string>();
  for (const line of lines) {
    if (typeof line.logical_line_id !== "string" || !line.logical_line_id) {
      return { ok: false, reason: "a line has no logical_line_id" };
    }
    if (!Number.isInteger(line.fragment_count) || line.fragment_count < 1) {
      return { ok: false, reason: `line ${line.logical_line_id} says it has ${String(line.fragment_count)} fragments; a line has at least 1` };
    }
    if (!Number.isInteger(line.fragment_index) || line.fragment_index < 0 || line.fragment_index >= line.fragment_count) {
      return {
        ok: false,
        reason: `line ${line.logical_line_id} has a fragment numbered ${String(line.fragment_index)}, outside 0 to ${line.fragment_count - 1}`,
      };
    }
    const count_said_before = count_said_by_each_line.get(line.logical_line_id);
    if (count_said_before !== undefined && count_said_before !== line.fragment_count) {
      return {
        ok: false,
        reason: `line ${line.logical_line_id} has fragments that disagree on how many fragments there are (${count_said_before} and ${line.fragment_count})`,
      };
    }
    count_said_by_each_line.set(line.logical_line_id, line.fragment_count);
    const fragment = `${line.logical_line_id}\u0000${line.fragment_index}`;
    if (fragments_seen.has(fragment)) {
      return { ok: false, reason: `line ${line.logical_line_id} has fragment ${line.fragment_index} twice in one batch` };
    }
    fragments_seen.add(fragment);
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