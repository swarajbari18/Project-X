import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a caught line (table 1.4): `error` is the caught value, copied by table 1.3 and
 * hidden by DL30. It is the same object the throw recorded, so both lines carry the same text
 * and the same number.
 */
export function make_the_data_of_a_catch(input: { error: unknown }): Record<string, unknown> {
  return { error: copy_a_value_for_a_line(input.error, "error") };
}
