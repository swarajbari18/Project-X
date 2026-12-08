import { apply_dev_log_depth_and_stage_gate } from "./apply_dev_log_depth_and_stage_gate";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import {
  append_dev_log_line_row,
  set_recording_context_snapshot_for_batch,
} from "./hold_dev_log_lines_until_send";
import { maintain_call_tree_state_for_run } from "./maintain_call_tree_state_for_run";
import {
  read_watched_recording_context,
  WatchedRecordingContext,
} from "./read_watched_recording_context";
import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

export function record_dev_log_moment(
  moment_kind: string,
  payload: Record<string, unknown> | undefined,
  where: string,
): void {
  const context = read_watched_recording_context();
  if (!context) {
    return;
  }
  const gate = apply_dev_log_depth_and_stage_gate(
    moment_kind,
    payload,
    context.which_watched_recording_tier,
  );
  if (gate.decision === "dropped") {
    return;
  }
  const tree = maintain_call_tree_state_for_run(
    moment_kind,
    typeof payload?.part === "string" ? payload.part : "",
  );
  if ("inconsistent_stack" in tree) {
    return;
  }
  set_recording_context_snapshot_for_batch(context.toSnapshot());
  const runField =
    context.which_watched_recording_tier === "tier_1"
      ? context.recording_key_for_tier_1
      : "";
  const row: DevLogLineRow = {
    run: runField,
    call: tree.call,
    called_by: tree.called_by,
    position: tree.position,
    part: tree.part,
    where,
    moment: moment_kind,
    logical_line_id: mint_time_ordered_unique_string(),
    fragment_index: 0,
    fragment_count: 1,
    payload: gate.redacted_payload ?? {},
  };
  append_dev_log_line_row(row);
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