import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a local_changed line (table 1.4): `old` is the value before the write and is
 * absent the first time that variable is written in that call; `new` is the value it got;
 * `belongs_to` is the call that owns the variable, the one that declared it. Both values are
 * copied by table 1.3 under the variable's own name, so a secret variable is hidden.
 */
export function make_the_data_of_a_local_that_changed(input: {
  old_value_when_not_the_first_time: { value: unknown } | undefined;
  new_value: unknown;
  variable_name: string;
  belongs_to: string;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (input.old_value_when_not_the_first_time) {
    data.old = copy_a_value_for_a_line(
      input.old_value_when_not_the_first_time.value,
      input.variable_name,
    );
  }
  data.new = copy_a_value_for_a_line(input.new_value, input.variable_name);
  data.belongs_to = input.belongs_to;
  return data;
}
