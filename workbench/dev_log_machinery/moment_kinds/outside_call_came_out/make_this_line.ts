import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of an outside_call_came_out line (table 1.4): `answer` or `left_by_error`;
 * `on_after` when the receiver changed; `saved` (table, row, field, old, new) when the call saved
 * a change. Piece 10.2 writes the answer and the error; the saved mark and the changed object
 * come with the kinds of pieces 10.5.
 */
export function make_the_data_of_an_outside_call_that_came_out(input: {
  settled_with: { answer: unknown } | { left_by_error: unknown };
}): Record<string, unknown> {
  if ("answer" in input.settled_with) {
    return { answer: copy_a_value_for_a_line(input.settled_with.answer, "answer") };
  }
  return {
    left_by_error: copy_a_value_for_a_line(input.settled_with.left_by_error, "left_by_error"),
  };
}
