import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of an await_resumed line (table 1.4): `gave` is the value the wait answered with,
 * or `error` is what it was refused with - each copied by table 1.3 and hidden by DL30.
 */
export function make_the_data_of_a_wait_that_resumed(input: {
  settled_with: { gave: unknown } | { left_by_error: unknown };
}): Record<string, unknown> {
  return "gave" in input.settled_with
    ? { gave: copy_a_value_for_a_line(input.settled_with.gave, "gave") }
    : { error: copy_a_value_for_a_line(input.settled_with.left_by_error, "error") };
}
