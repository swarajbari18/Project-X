import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export function locked_parent_pair_before_mid_rank_child(): DevLogLineRow[] {
  return [
    {
      run: "recording-for-rs8",
      call: "1",
      called_by: "0",
      position: "0",
      part: "outer",
      where: "1",
      moment: "function_went_in",
      logical_line_id: "rs8-parent-in",
      fragment_index: 0,
      fragment_count: 1,
      payload: {},
    },
    {
      run: "recording-for-rs8",
      call: "1",
      called_by: "0",
      position: "0",
      part: "outer",
      where: "9",
      moment: "function_came_out",
      logical_line_id: "rs8-parent-out",
      fragment_index: 0,
      fragment_count: 1,
      payload: {},
    },
  ];
}

export function locked_mid_rank_child_line(): DevLogLineRow[] {
  return [
    {
      run: "recording-for-rs8",
      call: "2",
      called_by: "1",
      position: "0",
      part: "inner",
      where: "5",
      moment: "function_went_in",
      logical_line_id: "rs8-child-in",
      fragment_index: 0,
      fragment_count: 1,
      payload: {},
    },
  ];
}

export function assert_mid_rank_child_used_shift_and_bumped_parent_came_out(
  path: string,
  lines: Array<{ logical_line_id: string; display_line_number: number }>,
): void {
  if (path !== "shift_on_insert") {
    throw new Error(
      `Mid-rank child insert must use the shift path; got ${path}. A fallback-only non-fast build must fail this check.`,
    );
  }
  const by_id = new Map(
    lines.map((row) => [row.logical_line_id, row.display_line_number]),
  );
  if (by_id.get("rs8-parent-in") !== 1) {
    throw new Error(
      `Parent went-in must stay at display 1 after mid-rank child insert; got ${by_id.get("rs8-parent-in")}.`,
    );
  }
  if (by_id.get("rs8-child-in") !== 2) {
    throw new Error(
      `Mid-rank child must land at display 2; got ${by_id.get("rs8-child-in")}.`,
    );
  }
  if (by_id.get("rs8-parent-out") !== 3) {
    throw new Error(
      `Parent came-out must shift from 2 to 3; got ${by_id.get("rs8-parent-out")}.`,
    );
  }
}
