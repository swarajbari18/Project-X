import type {
  BatchAcceptanceBody,
  WhichWatchedRecordingTier,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * One delivery answer (:747). Every answer carries `code_record_of_this_build_is_kept`: true
 * when the service holds the code record of the delivery's build, false when it does not (:756).
 */
export function build_batch_acceptance_response(
  accepted_line_count: number,
  tier: WhichWatchedRecordingTier,
  key: {
    recording_key_for_tier_1?: string;
    ephemeral_watch_key?: string;
    code_record_of_this_build_is_kept: boolean;
  },
): Response {
  const body: BatchAcceptanceBody = {
    accepted_line_count,
    which_watched_recording_tier: tier,
    recording_key_for_tier_1: key.recording_key_for_tier_1,
    ephemeral_watch_key: key.ephemeral_watch_key,
    code_record_of_this_build_is_kept: key.code_record_of_this_build_is_kept,
  };
  return Response.json(body, { status: 200 });
}
