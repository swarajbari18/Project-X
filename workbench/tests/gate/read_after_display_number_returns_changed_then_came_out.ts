import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

function line(
  over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "number" | "moment">,
): DevLogLineRow {
  return {
    program: "gate-program-for-rs4-",
    call: "1",
    called_by: "0",
    position: "0",
    place: 0,
    time: 1,
    data: {},
    ...over,
  };
}

export function locked_rs4_seed_lines(): DevLogLineRow[] {
  return [
    line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
    line({
      number: 2,
      moment: "changed",
      call: "1",
      position: "1",
      data: { field_name_in_product_words: "status", value_before: "open", value_after: "closed" },
    }),
    line({ number: 3, moment: "function_came_out", call: "1", position: "2" }),
  ];
}

export function assert_after_display_number_1_is_changed_then_came_out(
  lines: Array<{ moment: string; number: number }>,
): void {
  if (lines.length !== 2) {
    throw new Error(
      `After display number 1 the run store must return exactly two lines (changed then came out); got ${lines.length}.`,
    );
  }
  if (lines[0]!.moment !== "changed" || lines[0]!.number !== 2) {
    throw new Error(
      `First line after display number 1 must be the changed moment (line 2); got ${lines[0]!.moment} / ${lines[0]!.number}.`,
    );
  }
  if (lines[1]!.moment !== "function_came_out" || lines[1]!.number !== 3) {
    throw new Error(
      `Second line after display number 1 must be function_came_out (line 3); got ${lines[1]!.moment} / ${lines[1]!.number}.`,
    );
  }
}

export function wrong_after_n_order_that_would_pass_a_loose_gate(): Array<{
  moment: string;
  number: number;
}> {
  return [
    { moment: "function_came_out", number: 3 },
    { moment: "changed", number: 2 },
  ];
}
