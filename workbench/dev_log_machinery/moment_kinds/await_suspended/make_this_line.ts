import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of an await_suspended line (table 1.4): `on` is the value that was waited on,
 * copied by table 1.3 and hidden by DL30 - a promise is `[promise #12]`.
 */
export function make_the_data_of_a_wait_that_suspended(input: {
  awaited: unknown;
}): Record<string, unknown> {
  return { on: copy_a_value_for_a_line(input.awaited, "on") };
}
