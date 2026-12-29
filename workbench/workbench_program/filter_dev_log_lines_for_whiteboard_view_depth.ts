import { moment_kind_entry } from "../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import type { DevLogLineForLayout } from "./build_call_tree_layout_from_dev_log_lines";

/**
 * Record versus view (DL28): filter which stored moments the whiteboard draws.
 * Does not change what was recorded in the run store.
 *
 * The depth of each kind is read from `list_of_moment_kinds.ts`, the one list of kinds (DL41):
 * surface keeps components, agents and crossings; detail_1 keeps what the list draws at
 * detail_1; detail_2 keeps everything.
 */

type ViewDepth = "surface" | "detail_1" | "detail_2";

/**
 * The least depth that draws this kind. A kind the list does not hold yet (an old moment name
 * such as `changed`) is drawn at detail_1, as before.
 */
function least_depth_that_draws(moment: string): ViewDepth {
  return moment_kind_entry(moment)?.least_view_depth_that_draws_it ?? "detail_1";
}

function part_for_call(
  call_id: string,
  by_call: Map<string, DevLogLineForLayout>,
): string {
  return String(by_call.get(call_id)?.part ?? "");
}

function is_component_entry_or_crossing_line(
  line: DevLogLineForLayout,
  by_call: Map<string, DevLogLineForLayout>,
): boolean {
  const moment = String(line.moment ?? "");
  if (moment === "component_crossing") {
    return true;
  }
  if (moment !== "function_went_in" && moment !== "function_came_out") {
    return false;
  }
  const call_id = String(line.call ?? "");
  const parent = String(line.called_by ?? "");
  if (!parent || parent === "0") {
    return true;
  }
  const child_part = String(line.part ?? "") || part_for_call(call_id, by_call);
  const parent_part = part_for_call(parent, by_call);
  return Boolean(child_part && parent_part && child_part !== parent_part);
}

export function filter_dev_log_lines_for_whiteboard_view_depth(
  lines: readonly DevLogLineForLayout[],
  which_view_depth_on_whiteboard: string,
): DevLogLineForLayout[] {
  const depth = which_view_depth_on_whiteboard.trim() || "detail_2";
  if (depth === "detail_2") {
    return [...lines];
  }

  const by_call = new Map<string, DevLogLineForLayout>();
  for (const line of lines) {
    const call_id = String(line.call ?? "");
    if (call_id && !by_call.has(call_id)) {
      by_call.set(call_id, line);
    }
  }

  if (depth === "surface") {
    return lines.filter(
      (line) =>
        least_depth_that_draws(String(line.moment ?? "")) === "surface" ||
        is_component_entry_or_crossing_line(line, by_call),
    );
  }

  // detail_1: every kind the list draws at detail_1 (or shallower), and nothing deeper.
  return lines.filter((line) => {
    const moment = String(line.moment ?? "");
    if (!moment) {
      return true;
    }
    return least_depth_that_draws(moment) !== "detail_2";
  });
}
