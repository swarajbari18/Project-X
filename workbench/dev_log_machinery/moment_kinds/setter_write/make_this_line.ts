import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `given` of a setter_write line (table 1.4): each input by name as `name value`, in the
 * order the setter declares them, joined by `, `. A setter has one parameter, but the rule is
 * the same as a call's.
 */
export function make_the_given_of_a_setter(
  given_by_name: ReadonlyArray<readonly [string, unknown]>,
): string {
  return given_by_name
    .map(([name, value]) => `${name} ${copy_a_value_for_a_line(value, name)}`)
    .join(", ");
}

/**
 * The `data` of a setter_write line (table 1.4): `on` is the object the setter ran on and
 * `given` the inputs by name. A setter that throws ends its line by error, with `left_by_error`.
 */
export function make_the_data_of_a_setter_that_was_written(input: {
  receiver: unknown;
  given: string;
  settled_with: { wrote: true } | { left_by_error: unknown };
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    on: copy_a_value_for_a_line(input.receiver, "on"),
    given: input.given,
  };
  if ("left_by_error" in input.settled_with) {
    data.left_by_error = copy_a_value_for_a_line(
      input.settled_with.left_by_error,
      "left_by_error",
    );
  }
  return data;
}
