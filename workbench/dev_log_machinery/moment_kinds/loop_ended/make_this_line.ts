/**
 * The `data` of a loop_ended line (table 1.4): `rounds` is the real number of rounds the loop
 * ran, `ended_by` why it ended (its own condition, `break`, `return`, `error`), and
 * `rounds_recorded` how many of those rounds have a loop_iteration line. When a limit hid any
 * work (DL29), the counts it did not record are here too: saves, refusals and errors.
 */
export function make_the_data_of_a_loop_that_ended(input: {
  rounds: number;
  ended_by: string;
  rounds_recorded: number;
  counts_not_recorded?: { saves: number; refusals: number; errors: number };
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    rounds: input.rounds,
    ended_by: input.ended_by,
    rounds_recorded: input.rounds_recorded,
  };
  if (input.counts_not_recorded) {
    data.saves_not_recorded = input.counts_not_recorded.saves;
    data.refusals_not_recorded = input.counts_not_recorded.refusals;
    data.errors_not_recorded = input.counts_not_recorded.errors;
  }
  return data;
}
