import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a field_changed line (table 1.4): `on` is the object whose field changed,
 * `old` the value the field had, and `new` the value it got. `deleted` is `true` for `delete`
 * and absent otherwise; when it is `true`, `new` is absent. The field's own name is the hiding
 * name of both values, so a secret field never enters a line.
 */
export function make_the_data_of_a_field_that_changed(input: {
  receiver: unknown;
  field_name: string;
  old_value: unknown;
  new_value: unknown;
  whether_deleted: boolean;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    on: copy_a_value_for_a_line(input.receiver, "on"),
    old: copy_a_value_for_a_line(input.old_value, input.field_name),
  };
  if (input.whether_deleted) {
    data.deleted = true;
  } else {
    data.new = copy_a_value_for_a_line(input.new_value, input.field_name);
  }
  return data;
}
