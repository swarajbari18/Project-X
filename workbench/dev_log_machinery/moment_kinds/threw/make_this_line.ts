import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a threw line (table 1.4): `error` is the thrown value, copied by table 1.3 and
 * hidden by DL30. The same object keeps its number, so the catch that catches it copies the
 * same text.
 */
export function make_the_data_of_a_throw(input: { error: unknown }): Record<string, unknown> {
  return { error: copy_a_value_for_a_line(input.error, "error") };
}
