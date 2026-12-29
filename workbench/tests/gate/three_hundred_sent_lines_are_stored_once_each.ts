import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { a_line } from "./harness_for_run_store_rows";

export function build_three_hundred_unique_dev_log_lines(): DevLogLineRow[] {
  const lines: DevLogLineRow[] = [];
  for (let i = 1; i <= 300; i += 1) {
    lines.push(
      a_line({
        number: i,
        moment: "function_went_in",
        call: String(i),
        called_by: "0",
        position: String(i - 1),
      }),
    );
  }
  return lines;
}

export function assert_three_hundred_lines_stored_with_no_duplicates(
  lines: Array<{ program: string; number: number }>,
): void {
  if (lines.length !== 300) {
    throw new Error(`Sending 300 lines must store exactly 300 rows; stored ${lines.length}.`);
  }
  const identities = new Set(lines.map((row) => `${row.program}\u0000${row.number}`));
  if (identities.size !== 300) {
    throw new Error(`Sending 300 lines must store 300 distinct (program, number) identities; got ${identities.size}.`);
  }
}
