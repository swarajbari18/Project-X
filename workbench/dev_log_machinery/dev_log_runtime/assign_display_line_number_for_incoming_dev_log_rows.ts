import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

function compare_rows_for_display_order(
  a: DevLogLineRow,
  b: DevLogLineRow,
): number {
  const byCall = Number(a.call) - Number(b.call);
  if (byCall !== 0) {
    return byCall;
  }
  return Number(a.position) - Number(b.position);
}

export function assign_display_line_number_for_incoming_dev_log_rows(
  existingRows: Array<DevLogLineRow & { display_line_number: number }>,
  incomingRows: DevLogLineRow[],
): Array<DevLogLineRow & { display_line_number: number }> {
  const sortedIncoming = [...incomingRows].sort(compare_rows_for_display_order);
  const maxExisting =
    existingRows.reduce(
      (max, row) => Math.max(max, row.display_line_number),
      0,
    ) ?? 0;
  const tailAppend = sortedIncoming.every((row) => {
    if (existingRows.length === 0) {
      return true;
    }
    return compare_rows_for_display_order(row, existingRows.at(-1)!) >= 0;
  });
  if (tailAppend) {
    return sortedIncoming.map((row, index) => ({
      ...row,
      display_line_number: maxExisting + index + 1,
    }));
  }
  const result: Array<DevLogLineRow & { display_line_number: number }> = [];
  let display = 1;
  for (const row of sortedIncoming) {
    result.push({ ...row, display_line_number: display++ });
  }
  for (const row of existingRows) {
    result.push({
      ...row,
      display_line_number: display++,
    });
  }
  return result;
}