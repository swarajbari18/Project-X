/**
 * The `data` of a `run ended` line (table 1.4): the outcome, and the error message when the
 * outcome is error. On an alarm's own kept run it also holds `joined_to_recording_key`,
 * `joined_to_attempt_number`, `set_at` and `rang_at`; those come with piece 10.7.
 */
export function make_the_data_of_a_run_that_ended(outcome: {
  outcome: "finished" | "error" | "stopped";
  error_message?: string;
}): Record<string, unknown> {
  const data: Record<string, unknown> = { outcome: outcome.outcome };
  if (outcome.outcome === "error" && outcome.error_message) {
    data.error_message = outcome.error_message;
  }
  return data;
}
