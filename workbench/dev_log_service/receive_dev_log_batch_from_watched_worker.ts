import {
  append_tier_1_batch_to_run_store,
  type WhatTheRunStoreAnswered,
} from "./append_tier_1_batch_to_run_store";
import { build_batch_acceptance_response } from "./build_batch_acceptance_response";
import { enforce_active_profile_for_scratch } from "./enforce_active_profile_for_scratch";
import {
  append_tier_2_line_rows_to_ephemeral_bucket,
  bytes_kept_by_ephemeral_bucket,
} from "./ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket";
import {
  record_ephemeral_watch_key_for_poll_discovery,
  whether_ephemeral_watch_key_was_removed_for_good,
} from "./record_ephemeral_watch_key_for_poll_discovery";
import { validate_batch_envelope_against_rules } from "./validate_batch_envelope_against_rules";
import { bundled_profile_config_for_id } from "../config/profile_configs_bundled_beside_jsonc_for_worker";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export type DevLogServiceReceiveEnv = {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_ACTIVE_PROFILE?: string;
  /** Set only by a gate row's own start command, to switch one product fault on. Never set for a watched run. */
  WORKBENCH_GATE_FAULT_FOR_ONE_ROW?: string;
};

/**
 * The fault a gate row switches on to prove its check: the receive path is the real one, with one
 * law broken on purpose. Only a gate row calls the switch, or passes the start-command var.
 */
export type SavedLedgerFaultForOneGateRow = "none" | "keep_the_scratch_key_in_the_ledger";

let saved_ledger_fault_for_the_gate_row: SavedLedgerFaultForOneGateRow = "none";

export function switch_the_saved_ledger_fault_for_one_gate_row(fault: SavedLedgerFaultForOneGateRow): void {
  saved_ledger_fault_for_the_gate_row = fault;
}

function whether_the_gate_fault_saves_the_scratch_key(env: DevLogServiceReceiveEnv): boolean {
  return (
    saved_ledger_fault_for_the_gate_row === "keep_the_scratch_key_in_the_ledger" ||
    env.WORKBENCH_GATE_FAULT_FOR_ONE_ROW === "keep_the_scratch_key_in_the_ledger"
  );
}

/** The three endings the workbench knows (DL18). Anything else is kept and shows `ending not known`. */
function whether_the_workbench_knows_the_ending(outcome: unknown): boolean {
  return outcome === "finished" || outcome === "error" || outcome === "stopped";
}

/**
 * One plain line when the ending this delivery carried is the one the run store kept, and its
 * outcome is none of the three the workbench knows (DL18, RS10). A second ending changes
 * nothing, so it is not announced again. The message is the workbench's own, not a test's.
 */
function say_when_the_kept_ending_is_one_the_workbench_does_not_know(
  envelope: DevLogBatchEnvelope,
  append: WhatTheRunStoreAnswered,
): void {
  const ending_line = envelope.lines.find(
    (line) => line.moment === "run ended" || line.moment === "run_ended",
  );
  if (!ending_line) {
    return;
  }
  const outcome = (ending_line.data as { outcome?: unknown } | undefined)?.outcome;
  const stored_outcome = typeof outcome === "string" ? outcome : undefined;
  if (append.stored_outcome !== stored_outcome) {
    return;
  }
  if (whether_the_workbench_knows_the_ending(outcome)) {
    return;
  }
  console.log(
    `The program ${envelope.program} ended a run with an outcome that the workbench does not know. The run is kept and shows "ending not known".`,
  );
}

/**
 * Check, then scratch profile, then store, then answer. There is no coordinator: the store
 * decides "already saved" in the same transaction as the save (DL32).
 */
export async function receive_dev_log_batch_from_watched_worker(
  env: DevLogServiceReceiveEnv,
  envelope: DevLogBatchEnvelope,
): Promise<Response> {
  // A delivery may carry only value pieces: a text is sent before the line that holds its mark
  // (DL36), so the text can fill a delivery on its own. Only a delivery with nothing is empty.
  if (!envelope.lines.length && !(envelope.values ?? []).length) {
    return new Response(null, { status: 204 });
  }
  try {
    const validation = validate_batch_envelope_against_rules(envelope);
    if (!validation.ok) {
      return new Response(validation.reason, { status: 400 });
    }
  } catch (error) {
    return new Response(error instanceof Error ? error.message : String(error), { status: 400 });
  }
  const tier = envelope.recording.which_watched_recording_tier;
  const scratch = enforce_active_profile_for_scratch(tier, env);
  if (!scratch.ok) {
    return new Response("scratch watches forbidden for active profile", { status: 403 });
  }

  if (tier === "tier_1") {
    const append = await append_tier_1_batch_to_run_store(env, envelope);
    if (!append.ok) {
      return new Response("tier 1 append failed", { status: 500 });
    }
    const answer = build_batch_acceptance_response(append.count, tier, {
      recording_key_for_tier_1: envelope.recording.recording_key_for_tier_1,
    }) as Response;
    if (append.run_closed) {
      const body = (await answer.clone().json()) as Record<string, unknown>;
      return Response.json({
        ...body,
        run_closed: true,
        stored_outcome: append.stored_outcome,
        later_lines_not_kept: append.later_lines_not_kept,
      });
    }
    say_when_the_kept_ending_is_one_the_workbench_does_not_know(envelope, append);
    return answer;
  }

  const ephemeral_watch_key = envelope.recording.ephemeral_watch_key_for_tier_2;
  // A temporary run whose bucket was deleted (its tab was closed) is answered as accepted,
  // with nothing kept and nothing listed.
  if (whether_ephemeral_watch_key_was_removed_for_good(ephemeral_watch_key)) {
    return build_batch_acceptance_response(0, tier, { ephemeral_watch_key });
  }
  const profile = bundled_profile_config_for_id(env.WORKBENCH_ACTIVE_PROFILE ?? "laptop_quiet");
  const cap = Number(profile.maximum_temporary_line_bytes_kept_by_the_log_service ?? 64 * 1024 * 1024);
  const bytes_coming = envelope.lines.reduce((total, line) => total + JSON.stringify(line).length, 0);
  if (bytes_kept_by_ephemeral_bucket(ephemeral_watch_key) + bytes_coming > cap) {
    return new Response("temporary memory is full", { status: 507 });
  }
  const accepted = append_tier_2_line_rows_to_ephemeral_bucket(
    ephemeral_watch_key,
    envelope.lines,
    envelope.places,
    envelope.values,
    envelope.recording.trigger_words_for_temporary_run,
    envelope.part,
  );
  // The key joins the poll's list only now that its lines are stored, so a poll that lists the
  // key can already read them.
  if (accepted > 0) {
    record_ephemeral_watch_key_for_poll_discovery(ephemeral_watch_key);
  }
  if (whether_the_gate_fault_saves_the_scratch_key(env)) {
    // The fault a gate row switches on: the temporary run's key is saved as if it were a kept
    // run's, so it is in the log service's persisted storage. A watched run never switches it on.
    await append_tier_1_batch_to_run_store(env, {
      ...envelope,
      recording: { ...envelope.recording, recording_key_for_tier_1: ephemeral_watch_key },
    });
  }
  return build_batch_acceptance_response(accepted, tier, { ephemeral_watch_key });
}
