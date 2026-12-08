import type {
  BatchAcceptanceBody,
  WhichWatchedRecordingTier,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export function build_batch_acceptance_response(
  accepted_line_count: number,
  tier: WhichWatchedRecordingTier,
  key: { recording_key_for_tier_1?: string; ephemeral_watch_key?: string },
): Response {
  const body: BatchAcceptanceBody = {
    accepted_line_count,
    which_watched_recording_tier: tier,
    recording_key_for_tier_1: key.recording_key_for_tier_1,
    ephemeral_watch_key: key.ephemeral_watch_key,
  };
  return Response.json(body, { status: 200 });
}