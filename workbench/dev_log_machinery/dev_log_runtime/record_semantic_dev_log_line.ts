import { place_of_a_line_made_now_in_this_flow } from "./maintain_call_tree_state_for_run";
import { write_one_dev_log_line_at_a_place } from "./record_dev_log_moment";

/**
 * Internal manual and machinery line builder (changed, refused, crossing, run ended). The line
 * belongs to the call the current flow is running in, or to no call (call 0) when the flow has
 * no open call, as the `run ended` line written by a starter does. Never throws.
 */
export function record_semantic_dev_log_line(
  moment: string,
  payload: Record<string, unknown>,
  where: string,
): void {
  try {
    write_one_dev_log_line_at_a_place(
      moment,
      payload,
      where,
      place_of_a_line_made_now_in_this_flow(""),
    );
  } catch {
    // Logging never changes what the product does.
  }
}
