import type { DevLogLineForLayout } from "./build_call_tree_layout_from_dev_log_lines";

/**
 * Record versus view (DL28): filter which stored moments the whiteboard draws.
 * Does not change what was recorded in the run store.
 *
 * surface — components/agents/crossings (DL10)
 * detail_1 — function-level went in / came out, changed, refused, threw
 * detail_2 — full moment catalog
 */

const DETAIL_2_ONLY_MOMENTS = new Set([
  "constructor_born",
  "getter_read",
  "setter_write",
  "await_suspended",
  "await_resumed",
  "yield_suspended",
  "yield_resumed",
  "branch_taken",
  "loop_iteration",
  "local_changed",
  "moment_cap_reached",
  "loop_iteration_capped",
]);

const DETAIL_1_MOMENTS = new Set([
  "function_went_in",
  "function_came_out",
  "changed",
  "refused",
  "threw",
  "component_crossing",
  "run ended",
  "run_ended",
]);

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
    return lines.filter((line) =>
      is_component_entry_or_crossing_line(line, by_call),
    );
  }

  // detail_1 (default non-detail_2 path when depth is detail_1 or unknown-but-not-surface)
  return lines.filter((line) => {
    const moment = String(line.moment ?? "");
    if (!moment) {
      return true;
    }
    if (DETAIL_2_ONLY_MOMENTS.has(moment)) {
      return false;
    }
    return DETAIL_1_MOMENTS.has(moment);
  });
}
