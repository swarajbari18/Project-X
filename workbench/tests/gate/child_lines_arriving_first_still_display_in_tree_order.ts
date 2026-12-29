import { a_delivery, a_line, type DeliveryForGate } from "./harness_for_run_store_rows";

/** Child batch first (arrival), then parent came-out; display must nest child under parent. */
export function locked_dl11_child_first_arrival_batches(): {
  first_delivery_child_lines: DeliveryForGate;
  second_delivery_parent_came_out: DeliveryForGate;
  already_stored_parent_went_in: DeliveryForGate;
} {
  const parent_went_in = a_delivery([
    a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
  ]);
  const child_lines = a_delivery([
    a_line({ number: 2, moment: "function_went_in", call: "2", called_by: "1", position: "1" }),
    a_line({ number: 3, moment: "function_came_out", call: "2", called_by: "1", position: "2" }),
  ]);
  const parent_came_out = a_delivery([
    a_line({ number: 4, moment: "function_came_out", call: "1", position: "2" }),
  ]);
  return {
    already_stored_parent_went_in: parent_went_in,
    first_delivery_child_lines: child_lines,
    second_delivery_parent_came_out: parent_came_out,
  };
}

export function assert_display_order_is_parent_child_tree(
  lines: Array<{ number: number; display_line_number: number }>,
): void {
  const ordered = [...lines].sort((a, b) => a.display_line_number - b.display_line_number);
  const numbers = ordered.map((row) => row.number);
  const expected = [1, 2, 3, 4];
  if (numbers.join("|") !== expected.join("|")) {
    throw new Error(
      `Display order must be tree order ${expected.join(" -> ")}; got ${numbers.join(" -> ")}.`,
    );
  }
}
