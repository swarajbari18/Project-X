import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a yield_resumed line (table 1.4): `got_back` is the value a resume gave the
 * yield, `closed_early_with` the value the generator was closed with, or `error` what was thrown
 * into it - each copied by table 1.3 and hidden by DL30.
 */
export function make_the_data_of_a_yield_that_resumed(input: {
  settled_with: { got_back: unknown } | { closed_early_with: unknown } | { left_by_error: unknown };
}): Record<string, unknown> {
  if ("got_back" in input.settled_with) {
    return { got_back: copy_a_value_for_a_line(input.settled_with.got_back, "got_back") };
  }
  if ("closed_early_with" in input.settled_with) {
    return {
      closed_early_with: copy_a_value_for_a_line(input.settled_with.closed_early_with, "closed_early_with"),
    };
  }
  return { error: copy_a_value_for_a_line(input.settled_with.left_by_error, "error") };
}
