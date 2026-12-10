import {
  flush_dev_log_batch_to_service,
} from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import type { DevLogServiceBindingEnv } from "../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { record_semantic_dev_log_line } from "../dev_log_machinery/dev_log_runtime/record_semantic_dev_log_line";

export type EndTier1Env = DevLogServiceBindingEnv;

/**
 * Close a tier-1 watched recording: emit run ended, then await flush to the dev log service.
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
  record_semantic_dev_log_line("run ended", payload, "0");
  await flush_dev_log_batch_to_service(env);
}
