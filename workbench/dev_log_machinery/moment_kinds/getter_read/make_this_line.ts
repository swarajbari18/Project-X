import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a getter_read line (table 1.4): `on` is the object the getter ran on, and
 * `answer` is what it gave. A getter that throws ends its line by error, with `left_by_error` in
 * place of `answer`.
 */
export function make_the_data_of_a_getter_that_was_read(input: {
  receiver: unknown;
  settled_with: { answer: unknown } | { left_by_error: unknown };
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    on: copy_a_value_for_a_line(input.receiver, "on"),
  };
  if ("answer" in input.settled_with) {
    data.answer = copy_a_value_for_a_line(input.settled_with.answer, "answer");
  } else {
    data.left_by_error = copy_a_value_for_a_line(
      input.settled_with.left_by_error,
      "left_by_error",
    );
  }
  return data;
}
