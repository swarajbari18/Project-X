import { apply_dev_log_depth_and_stage_gate } from "./apply_dev_log_depth_and_stage_gate";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import {
  append_dev_log_line_row,
  set_recording_context_snapshot_for_batch,
} from "./hold_dev_log_lines_until_send";
import {
  place_of_a_line_made_now_in_this_flow,
  read_call_tree_state_of_this_flow,
  type PlaceOfALine,
} from "./maintain_call_tree_state_for_run";
import {
  read_watched_recording_context,
  WatchedRecordingContext,
} from "./read_watched_recording_context";
import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

/**
 * Writes one line of the recording this flow belongs to, at the place the caller names. Used by
 * every way a line is made (injected moments, semantic lines, the opening and closing of a call).
 * Returns whether a line was written. A recording that is off, a line the gate drops, and any
 * fault while writing all mean no line and never an error in product code.
 */
export function write_one_dev_log_line_at_a_place(
  moment_kind: string,
  payload: Record<string, unknown> | undefined,
  where: string,
  place: PlaceOfALine,
): boolean {
  try {
    const context = read_watched_recording_context();
    if (!context) {
      return false;
    }
    const gate = apply_dev_log_depth_and_stage_gate(
      moment_kind,
      payload,
      context.which_watched_recording_tier,
    );
    if (gate.decision === "dropped") {
      return false;
    }
    set_recording_context_snapshot_for_batch(context.toSnapshot());
    const runField =
      context.which_watched_recording_tier === "tier_1"
        ? context.recording_key_for_tier_1
        : "";
    const row: DevLogLineRow = {
      run: runField,
      call: place.call,
      called_by: place.called_by,
      position: place.position,
      part: place.part,
      where,
      moment: moment_kind,
      logical_line_id: mint_time_ordered_unique_string(),
      fragment_index: 0,
      fragment_count: 1,
      payload: gate.redacted_payload ?? {},
    };
    append_dev_log_line_row(row);
    read_call_tree_state_of_this_flow()?.signal_a_change();
    return true;
  } catch {
    return false;
  }
}

/**
 * The injected hook for every moment that is not the opening or closing of a call: the line
 * belongs to the call the current flow is running in (or to no call). The opening and closing of
 * a call go through `run_call_inside_its_frame`; a went-in or came-out line handed here is not
 * a call (there is no body to run inside a frame), so it is refused, not recorded.
 */
export function record_dev_log_moment(
  moment_kind: string,
  payload: Record<string, unknown> | undefined,
  where: string,
): void {
  try {
    if (moment_kind === "function_went_in" || moment_kind === "function_came_out") {
      write_one_dev_log_line_at_a_place(
        "refused",
        {
          rule_id_or_plan_rule_name: "calls_open_and_close_through_run_call_inside_its_frame",
          refusal_message_in_product_words:
            `A ${moment_kind} line was handed to record_dev_log_moment directly. A call is opened and closed only by run_call_inside_its_frame, which runs the call's body inside its frame; the line was not recorded.`,
          outcome: "refused",
        },
        where,
        place_of_a_line_made_now_in_this_flow(""),
      );
      return;
    }
    const part_hint = typeof payload?.part === "string" ? payload.part : "";
    write_one_dev_log_line_at_a_place(
      moment_kind,
      payload,
      where,
      place_of_a_line_made_now_in_this_flow(part_hint),
    );
  } catch {
    // Logging never changes what the product does.
  }
}

export function build_tier_2_watched_recording_context_for_scratch(
  thingName = "scratch_gate_watch",
): WatchedRecordingContext {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
    thing_name_for_home_row: thingName,
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "scratch_http_fetch",
  });
}
