import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a branch_taken line (table 1.4): `value` is the value the branch decided on,
 * copied by table 1.3 and hidden by DL30 under its own field name; `way` is the way it took, as
 * plain text - the matched case's text, `default` when no case matched, `then` or `else` for a
 * conditional expression.
 */
export function make_the_data_of_a_branch_that_was_taken(input: {
  value: unknown;
  way: string;
}): Record<string, unknown> {
  return {
    value: copy_a_value_for_a_line(input.value, "value"),
    way: input.way,
  };
}
