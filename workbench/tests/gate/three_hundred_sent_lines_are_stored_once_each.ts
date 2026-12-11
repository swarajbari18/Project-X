import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export function build_three_hundred_unique_dev_log_lines(
  recording_key: string,
): DevLogLineRow[] {
  const lines: DevLogLineRow[] = [];
  for (let i = 1; i <= 300; i += 1) {
    lines.push({
      run: recording_key,
      call: String(i),
      called_by: "0",
      position: String(i - 1),
      part: "volume_probe",
      where: String(i),
      moment: "function_went_in",
      logical_line_id: `volume-line-${i}`,
      fragment_index: 0,
      fragment_count: 1,
      payload: { name: `line_${i}` },
    });
  }
  return lines;
}

export function assert_three_hundred_lines_stored_with_no_duplicates(
  lines: Array<{ logical_line_id: string }>,
): void {
  if (lines.length !== 300) {
    throw new Error(
      `Sending 300 lines must store exactly 300 rows; stored ${lines.length}.`,
    );
  }
  const ids = new Set(lines.map((row) => row.logical_line_id));
  if (ids.size !== 300) {
    throw new Error(
      `Sending 300 lines must store 300 distinct logical line ids; got ${ids.size}.`,
    );
  }
}
