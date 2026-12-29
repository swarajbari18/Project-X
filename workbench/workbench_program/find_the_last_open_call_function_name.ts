import type { DevLogPlaceRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * The fields of one stored line this read needs: its moment, its call, its place and where it
 * sits in display order. A stored line of the run store has all of them.
 */
type OneStoredLine = {
  moment?: string;
  call?: string;
  place?: number;
  display_line_number?: number;
};

/**
 * WR12 (:412): the function the story is waiting in, for the terminal's
 * `stopped · attempt 3 · waiting in <function>`.
 *
 * A call is open when it went in and has not come out; the story waits in the last open call in
 * display order (the innermost one still running). A call's ending is its `function_came_out` or
 * `outside_call_came_out` line (by error too); a `threw` inside a call does not end it, because
 * the call's own ending line still follows. The name comes from the place row of the line's
 * place number, which the run store keeps, so the name is there after any restart.
 */
export function find_the_last_open_call_function_name(
  lines: readonly OneStoredLine[],
  places: readonly Pick<DevLogPlaceRow, "place_number" | "function_name">[],
): string | undefined {
  const open_calls = new Map<string, { place: number; display_line_number: number }>();
  for (const line of lines) {
    const moment = String(line.moment ?? "");
    const call = String(line.call ?? "");
    if (!call) {
      continue;
    }
    if (moment === "function_went_in" || moment === "outside_call_went_in") {
      if (!open_calls.has(call)) {
        open_calls.set(call, {
          place: Number(line.place ?? 0),
          display_line_number: Number(line.display_line_number ?? 0),
        });
      }
    } else if (moment === "function_came_out" || moment === "outside_call_came_out") {
      open_calls.delete(call);
    }
  }
  let last_open:
    | { place: number; display_line_number: number }
    | undefined;
  for (const call of open_calls.values()) {
    if (!last_open || call.display_line_number > last_open.display_line_number) {
      last_open = call;
    }
  }
  if (!last_open) {
    return undefined;
  }
  const place = places.find(
    (row) => Number(row.place_number) === last_open.place,
  );
  const function_name = place?.function_name ?? "";
  return function_name === "" ? undefined : function_name;
}
