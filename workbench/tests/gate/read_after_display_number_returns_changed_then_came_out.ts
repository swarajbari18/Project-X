import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

function line(
  over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "logical_line_id" | "moment">,
): DevLogLineRow {
  return {
    run: "recording-for-rs4",
    call: "1",
    called_by: "0",
    position: "0",
    part: "probe",
    where: "1",
    fragment_index: 0,
    fragment_count: 1,
    payload: {},
    ...over,
  };
}

export function locked_rs4_seed_lines(): DevLogLineRow[] {
  return [
    line({
      logical_line_id: "rs4-went-in",
      moment: "function_went_in",
      where: "1",
      call: "1",
    }),
    line({
      logical_line_id: "rs4-changed",
      moment: "changed",
      where: "2",
      call: "1",
      payload: {
        field_name_in_product_words: "status",
        value_before: "open",
        value_after: "closed",
      },
    }),
    line({
      logical_line_id: "rs4-came-out",
      moment: "function_came_out",
      where: "3",
      call: "1",
    }),
  ];
}

export function assert_after_display_number_1_is_changed_then_came_out(
  lines: Array<{ moment: string; logical_line_id: string }>,
): void {
  if (lines.length !== 2) {
    throw new Error(
      `After display number 1 the run store must return exactly two lines (changed then came out); got ${lines.length}.`,
    );
  }
  if (lines[0]!.moment !== "changed" || lines[0]!.logical_line_id !== "rs4-changed") {
    throw new Error(
      `First line after display number 1 must be the changed moment (rs4-changed); got ${lines[0]!.moment} / ${lines[0]!.logical_line_id}.`,
    );
  }
  if (
    lines[1]!.moment !== "function_came_out" ||
    lines[1]!.logical_line_id !== "rs4-came-out"
  ) {
    throw new Error(
      `Second line after display number 1 must be function_came_out (rs4-came-out); got ${lines[1]!.moment} / ${lines[1]!.logical_line_id}.`,
    );
  }
}

export function wrong_after_n_order_that_would_pass_a_loose_gate(): Array<{
  moment: string;
  logical_line_id: string;
}> {
  return [
    { moment: "function_came_out", logical_line_id: "rs4-came-out" },
    { moment: "changed", logical_line_id: "rs4-changed" },
  ];
}
