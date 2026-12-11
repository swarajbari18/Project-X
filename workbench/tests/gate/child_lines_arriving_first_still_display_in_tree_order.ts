import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/** Child batch first (arrival), then parent came-out; display must nest child under parent. */
export function locked_dl11_child_first_arrival_batches(): {
  first_batch_child_lines: DevLogLineRow[];
  second_batch_parent_came_out: DevLogLineRow[];
  already_stored_parent_went_in: DevLogLineRow;
} {
  const parent_went_in: DevLogLineRow = {
    run: "recording-for-dl11",
    call: "1",
    called_by: "0",
    position: "0",
    part: "outer_for_display_order_test",
    where: "1",
    moment: "function_went_in",
    logical_line_id: "dl11-parent-in",
    fragment_index: 0,
    fragment_count: 1,
    payload: { name: "outer_for_display_order_test" },
  };
  const child_lines: DevLogLineRow[] = [
    {
      run: "recording-for-dl11",
      call: "2",
      called_by: "1",
      position: "0",
      part: "inner_for_display_order_test",
      where: "2",
      moment: "function_went_in",
      logical_line_id: "dl11-child-in",
      fragment_index: 0,
      fragment_count: 1,
      payload: { name: "inner_for_display_order_test" },
    },
    {
      run: "recording-for-dl11",
      call: "2",
      called_by: "1",
      position: "0",
      part: "inner_for_display_order_test",
      where: "3",
      moment: "function_came_out",
      logical_line_id: "dl11-child-out",
      fragment_index: 0,
      fragment_count: 1,
      payload: { name: "inner_for_display_order_test" },
    },
  ];
  const parent_came_out: DevLogLineRow[] = [
    {
      run: "recording-for-dl11",
      call: "1",
      called_by: "0",
      position: "0",
      part: "outer_for_display_order_test",
      where: "4",
      moment: "function_came_out",
      logical_line_id: "dl11-parent-out",
      fragment_index: 0,
      fragment_count: 1,
      payload: { name: "outer_for_display_order_test" },
    },
  ];
  return {
    already_stored_parent_went_in: parent_went_in,
    first_batch_child_lines: child_lines,
    second_batch_parent_came_out: parent_came_out,
  };
}

export function assert_display_order_is_parent_child_tree(
  lines: Array<{ logical_line_id: string; display_line_number: number }>,
): void {
  const ordered = [...lines].sort(
    (a, b) => a.display_line_number - b.display_line_number,
  );
  const ids = ordered.map((row) => row.logical_line_id);
  const expected = [
    "dl11-parent-in",
    "dl11-child-in",
    "dl11-child-out",
    "dl11-parent-out",
  ];
  if (ids.join("|") !== expected.join("|")) {
    throw new Error(
      `Display order must be tree order ${expected.join(" → ")}; got ${ids.join(" → ")}.`,
    );
  }
}
