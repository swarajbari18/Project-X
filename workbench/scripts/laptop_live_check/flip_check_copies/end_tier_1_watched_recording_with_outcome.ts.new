import {
  send_the_held_lines_once_and_close_the_recording,
  wait_until_no_call_of_this_recording_is_open,
} from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import type { DevLogServiceBindingEnv } from "../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { record_semantic_dev_log_line } from "../dev_log_machinery/dev_log_runtime/record_semantic_dev_log_line";

export type EndTier1Env = DevLogServiceBindingEnv;

/**
 * Close a tier-1 watched recording. Waits until no call of the recording is open (no clock), so
 * the lines of a call that a callback started after the product returned are held before the
 * end; writes `run ended`; sends what is held once and awaits it; then closes the recording, so
 * `run ended` is the last line stored and a line written after the end is dropped.
 */
export async function end_tier_1_watched_recording_with_outcome(
  env: EndTier1Env,
  outcome: {
    outcome: "finished" | "error" | "stopped";
    error_message?: string;
  },
): Promise<void> {
  const payload: Record<string, unknown> = { outcome: outcome.outcome };
  if (outcome.outcome === "error" && outcome.error_message) {
    payload.error_message = outcome.error_message;
  }
  await wait_until_no_call_of_this_recording_is_open();
  record_semantic_dev_log_line("run ended", payload, "0");
  await send_the_held_lines_once_and_close_the_recording(env);
}
