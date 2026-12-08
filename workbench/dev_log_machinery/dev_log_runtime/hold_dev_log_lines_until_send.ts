import { AsyncLocalStorage } from "async_hooks";

import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
  WatchedRecordingContextSnapshot,
} from "./types_for_dev_log_line_and_envelope";
import { clear_call_tree_state_for_run } from "./maintain_call_tree_state_for_run";
import {
  push_dev_log_batch_to_dev_log_service,
  type DevLogServiceBindingEnv,
} from "./push_dev_log_batch_to_dev_log_service";

type BatchBuffer = {
  lines: DevLogLineRow[];
  snapshot: WatchedRecordingContextSnapshot | null;
  sequence: number;
};

const bufferStorage = new AsyncLocalStorage<BatchBuffer>();

export function run_with_dev_log_batch_buffer<T>(work: () => T): T {
  return bufferStorage.run(
    { lines: [], snapshot: null, sequence: 0 },
    work,
  );
}

function getBuffer(): BatchBuffer | undefined {
  return bufferStorage.getStore();
}

export function append_dev_log_line_row(row: DevLogLineRow): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  buffer.lines.push(row);
}

export function set_recording_context_snapshot_for_batch(
  snapshot: WatchedRecordingContextSnapshot,
): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  buffer.snapshot = snapshot;
}

export function whether_batch_has_lines(): boolean {
  return (getBuffer()?.lines.length ?? 0) > 0;
}

export async function flush_dev_log_batch_to_service(
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  const buffer = getBuffer();
  if (!buffer || buffer.lines.length === 0 || !buffer.snapshot) {
    return true;
  }
  const envelope: DevLogBatchEnvelope = {
    recording_context_snapshot: buffer.snapshot,
    lines: [...buffer.lines],
    batch_sequence_in_request: buffer.sequence++,
  };
  if (buffer.snapshot.which_watched_recording_tier === "tier_2") {
    envelope.ephemeral_watch_key =
      buffer.snapshot.ephemeral_watch_key_for_tier_2;
  }
  const accepted = await push_dev_log_batch_to_dev_log_service(env, envelope);
  if (accepted) {
    buffer.lines = [];
    clear_call_tree_state_for_run();
  }
  return accepted;
}

export function reset_dev_log_batch_buffer_for_tests(): void {
  const buffer = getBuffer();
  if (buffer) {
    buffer.lines = [];
    buffer.snapshot = null;
    buffer.sequence = 0;
  }
  clear_call_tree_state_for_run();
}