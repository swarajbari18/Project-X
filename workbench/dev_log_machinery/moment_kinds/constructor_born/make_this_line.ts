import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `given` of a constructor_born line (table 1.4): each constructor's inputs by name, in the
 * order the function declares them, joined by `, `, with the constructors in the order they were
 * called. The parts of the constructors of one object are joined by the runtime.
 */
export function make_the_given_of_a_constructor(
  given_by_name: ReadonlyArray<readonly [string, unknown]>,
): string {
  return given_by_name
    .map(([name, value]) => `${name} ${copy_a_value_for_a_line(value, name)}`)
    .join(", ");
}

/**
 * The `data` of a constructor_born line (table 1.4): `object` is the object's copy text
 * (table 1.3), `given` holds every constructor's arguments in chain order, `made_through` is
 * `Class.staticMethod` only when the `new` ran inside a static method of the class, and
 * `checked_by` is the check that ran before `new` inside the static `create` method, absent when
 * the object was made by `new` directly. The object's fields are in the order they were set, and
 * `given` is in the order the constructors were called: two different facts.
 */
export function make_the_data_of_a_constructor_that_was_born(input: {
  object: unknown;
  given: string;
  made_through: string | undefined;
  checked_by: string | undefined;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    object: copy_a_value_for_a_line(input.object, "object"),
    given: input.given,
  };
  if (input.made_through !== undefined) {
    data.made_through = input.made_through;
  }
  if (input.checked_by !== undefined) {
    data.checked_by = input.checked_by;
  }
  return data;
}
