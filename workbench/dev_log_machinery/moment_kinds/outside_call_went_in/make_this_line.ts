import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of an outside_call_went_in line (table 1.4): `on` is the object the call was made
 * on, `given` the inputs, and `into_program` says whether the call crossed into another watched
 * program through the recording door.
 */
export function make_the_data_of_an_outside_call_that_went_in(input: {
  receiver: unknown;
  arguments_given: readonly unknown[];
  whether_it_crossed_into_another_program: boolean;
}): Record<string, unknown> {
  return {
    on: copy_a_value_for_a_line(input.receiver, "on"),
    given: input.arguments_given
      .map((argument, index) => copy_a_value_for_a_line(argument, `arg${index}`))
      .join(", "),
    into_program: input.whether_it_crossed_into_another_program,
  };
}
