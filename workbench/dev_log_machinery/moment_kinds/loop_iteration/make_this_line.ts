import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a loop_iteration line (table 1.4): `round` is the round's number, from 1, and
 * `with` holds the loop's own variables for that round as `name value`, in the order they were
 * declared, joined by `, ` - each copied by table 1.3 and hidden by DL30 under its own name.
 */
export function make_the_data_of_a_loop_iteration(input: {
  round: number;
  with_by_name: ReadonlyArray<readonly [string, unknown]>;
}): Record<string, unknown> {
  return {
    round: input.round,
    with: input.with_by_name
      .map(([name, value]) => `${name} ${copy_a_value_for_a_line(value, name)}`)
      .join(", "),
  };
}
