/**
 * The `data` of a loop_iteration_capped line (table 1.4, DL29): what was limited - the rounds
 * of one call - the limit, and how many rounds had run when it was reached.
 */
export function make_the_data_of_a_round_limit(input: {
  limit: number;
  rounds_run: number;
}): Record<string, unknown> {
  return {
    limited: "rounds of one call",
    limit: input.limit,
    rounds_run: input.rounds_run,
  };
}
