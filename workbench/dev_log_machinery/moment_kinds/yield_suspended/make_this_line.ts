import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a yield_suspended line (table 1.4): `gave_out` is the value the yield gave out,
 * copied by table 1.3 and hidden by DL30.
 */
export function make_the_data_of_a_yield_that_suspended(input: {
  gave_out: unknown;
}): Record<string, unknown> {
  return { gave_out: copy_a_value_for_a_line(input.gave_out, "gave_out") };
}
