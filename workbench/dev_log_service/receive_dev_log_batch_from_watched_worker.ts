import { append_tier_1_batch_to_run_store } from "./append_tier_1_batch_to_run_store";
import { build_batch_acceptance_response } from "./build_batch_acceptance_response";
import { dedupe_lines_before_append } from "./dedupe_lines_before_append";
import { enforce_active_profile_for_scratch } from "./enforce_active_profile_for_scratch";
import { append_tier_2_line_rows_to_ephemeral_bucket } from "./ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket";
import {
  record_ephemeral_watch_key_for_poll_discovery,
  whether_ephemeral_watch_key_was_removed_for_good,
} from "./record_ephemeral_watch_key_for_poll_discovery";
import { validate_batch_envelope_against_rules } from "./validate_batch_envelope_against_rules";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export type DevLogServiceReceiveEnv = {
  DEV_LOG_COORDINATOR: DurableObjectNamespace;
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_ACTIVE_PROFILE?: string;
};

export async function receive_dev_log_batch_from_watched_worker(
  env: DevLogServiceReceiveEnv,
  envelope: DevLogBatchEnvelope,
): Promise<Response> {
  if (!envelope.lines.length) {
    return new Response(null, { status: 204 });
  }
  try {
    const validation = validate_batch_envelope_against_rules(envelope);
    if (!validation.ok) {
      return new Response(validation.reason, { status: 400 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(message, { status: 400 });
  }
  const tier = envelope.recording_context_snapshot.which_watched_recording_tier;
  const scratch = enforce_active_profile_for_scratch(tier, env);
  if (!scratch.ok) {
    return new Response("scratch watches forbidden for active profile", {
      status: 403,
    });
  }
  const recording_key_for_tier_1 =
    tier === "tier_1" ? envelope.recording_context_snapshot.recording_key_for_tier_1 : undefined;
  const ephemeral_watch_key =
    tier === "tier_2"
      ? (envelope.ephemeral_watch_key ?? envelope.recording_context_snapshot.ephemeral_watch_key_for_tier_2)
      : undefined;
  // A temporary run whose bucket was deleted (its tab was closed) is answered as accepted, with
  // nothing kept and nothing listed: the sender has nothing to retry and the key stays gone.
  if (ephemeral_watch_key !== undefined && whether_ephemeral_watch_key_was_removed_for_good(ephemeral_watch_key)) {
    return build_batch_acceptance_response(0, tier, { ephemeral_watch_key });
  }
  const dedupe = await dedupe_lines_before_append(env, envelope);
  if (!dedupe.ok) {
    return new Response("coordinator unavailable", { status: dedupe.status });
  }
  const newLines = dedupe.new_lines;
  if (newLines.length === 0) {
    return build_batch_acceptance_response(0, tier, { recording_key_for_tier_1, ephemeral_watch_key });
  }
  let accepted = 0;
  if (tier === "tier_1") {
    const append = await append_tier_1_batch_to_run_store(
      env,
      envelope.recording_context_snapshot.recording_key_for_tier_1,
      newLines,
    );
    if (!append.ok) {
      return new Response("tier 1 append failed", { status: 500 });
    }
    accepted = append.count;
  } else {
    // The bucket may have been deleted while this delivery waited on the dedupe ledger.
    if (whether_ephemeral_watch_key_was_removed_for_good(ephemeral_watch_key!)) {
      return build_batch_acceptance_response(0, tier, { ephemeral_watch_key });
    }
    accepted = append_tier_2_line_rows_to_ephemeral_bucket(ephemeral_watch_key!, newLines);
    // The key joins the poll's list only now that its lines are stored, so a poll that lists the
    // key can already read them.
    if (accepted > 0) {
      record_ephemeral_watch_key_for_poll_discovery(ephemeral_watch_key!);
    }
  }
  // Written in the ledger only now that the fragments are stored. When this write fails the
  // fragments are still stored and the answer is still an accept: a sender that retries sends
  // them again and the store itself keeps each fragment once.
  try {
    await dedupe.record_these_lines_as_stored();
  } catch {
    // The ledger is only the first gate; the stores are the last.
  }
  return build_batch_acceptance_response(accepted, tier, { recording_key_for_tier_1, ephemeral_watch_key });
}