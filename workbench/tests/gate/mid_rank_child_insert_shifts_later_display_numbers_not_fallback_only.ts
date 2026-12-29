import { a_delivery, a_line, type DeliveryForGate } from "./harness_for_run_store_rows";

export function locked_parent_pair_before_mid_rank_child(): DeliveryForGate {
  return a_delivery([
    a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
    a_line({ number: 2, moment: "function_came_out", call: "1", position: "2" }),
  ]);
}

export function locked_mid_rank_child_line(): DeliveryForGate {
  return a_delivery([
    a_line({ number: 3, moment: "function_went_in", call: "2", called_by: "1", position: "1" }),
  ]);
}

export function assert_mid_rank_child_used_shift_and_bumped_parent_came_out(
  path: string,
  lines: Array<{ number: number; display_line_number: number }>,
): void {
  if (path !== "shift_on_insert") {
    throw new Error(
      `Mid-rank child insert must use the shift path; got ${path}. A fallback-only non-fast build must fail this check.`,
    );
  }
  const by_number = new Map(lines.map((row) => [row.number, row.display_line_number]));
  if (by_number.get(1) !== 1) {
    throw new Error(`Parent went-in must stay at display 1 after mid-rank child insert; got ${by_number.get(1)}.`);
  }
  if (by_number.get(3) !== 2) {
    throw new Error(`Mid-rank child must land at display 2; got ${by_number.get(3)}.`);
  }
  if (by_number.get(2) !== 3) {
    throw new Error(`Parent came-out must shift from 2 to 3; got ${by_number.get(2)}.`);
  }
}
