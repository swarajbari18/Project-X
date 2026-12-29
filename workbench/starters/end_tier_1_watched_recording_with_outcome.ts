import {
  send_the_held_lines_once_and_close_the_recording,
  wait_until_no_call_of_this_recording_is_open,
} from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { make_one_line } from "../dev_log_machinery/dev_log_runtime/make_one_line";
import type { DevLogServiceBindingEnv } from "../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { make_the_data_of_a_run_that_ended } from "../dev_log_machinery/moment_kinds/run_ended/make_this_line";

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
  /** Fields the ending carries beside the outcome, such as an alarm's join (DL42, :422). */
  extra_fields: Record<string, unknown> = {},
): Promise<void> {
  await wait_until_no_call_of_this_recording_is_open();
  make_one_line({
    moment: "run ended",
    place: 0,
    call: "0",
    called_by: "0",
    position: "0",
    data: make_the_data_of_a_run_that_ended(outcome, extra_fields),
  });
  await send_the_held_lines_once_and_close_the_recording(env);
}
