import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export type RunStoreBindingEnv = {
  RUN_STORE: DurableObjectNamespace;
};

export type WhatTheRunStoreAnswered = {
  ok: boolean;
  count: number;
  run_closed: boolean;
  stored_outcome?: string;
  later_lines_not_kept: number;
};

/**
 * Hands one tier-1 delivery, with its place table and values, to the run store object named by
 * the recording key (DL19, RS1). The object decides "already saved" in the same transaction as
 * the save (DL32).
 */
export async function append_tier_1_batch_to_run_store(
  env: RunStoreBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<WhatTheRunStoreAnswered> {
  // A delivery with no lines still carries value pieces to keep (DL36); only a delivery with
  // nothing at all has nothing to do.
  if (envelope.lines.length === 0 && (envelope.values ?? []).length === 0) {
    return { ok: true, count: 0, run_closed: false, later_lines_not_kept: 0 };
  }
  const recording_key = envelope.recording.recording_key_for_tier_1;
  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
  const response = await stub.fetch("https://run-store/append", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      recording_key,
      program: envelope.program,
      part: envelope.part,
      build: envelope.build,
      places: envelope.places,
      hangs_under: envelope.hangs_under,
      lines: envelope.lines,
      values: envelope.values,
      lines_made: envelope.last?.lines_made ?? 0,
    }),
  });
  if (!response.ok) {
    return { ok: false, count: 0, run_closed: false, later_lines_not_kept: 0 };
  }
  const body = (await response.json()) as {
    stored_line_count?: number;
    run_closed?: boolean;
    stored_outcome?: string;
    later_lines_not_kept?: number;
  };
  return {
    ok: true,
    count: body.stored_line_count ?? envelope.lines.length,
    run_closed: body.run_closed === true,
    stored_outcome: body.stored_outcome,
    later_lines_not_kept: body.later_lines_not_kept ?? 0,
  };
}
