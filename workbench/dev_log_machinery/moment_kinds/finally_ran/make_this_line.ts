/**
 * The `data` of a finally_ran line (table 1.4): `ran_after` says what ended the block the
 * finally belongs to - `the end of the block`, `a return` or `an error`.
 */
export function make_the_data_of_a_finally_that_ran(input: {
  ran_after: string;
}): Record<string, unknown> {
  return { ran_after: input.ran_after };
}
