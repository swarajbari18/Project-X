import { apply_dev_log_depth_and_stage_gate } from "./apply_dev_log_depth_and_stage_gate";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import {
  append_dev_log_line_row,
  set_recording_context_snapshot_for_batch,
} from "./hold_dev_log_lines_until_send";
import { maintain_call_tree_state_for_run } from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

export function record_semantic_dev_log_line(
  moment: string,
  payload: Record<string, unknown>,
  where: string,
): void {
  const context = read_watched_recording_context();
  if (!context) {
    return;
  }
  const gate = apply_dev_log_depth_and_stage_gate(
    moment,
    payload,
    context.which_watched_recording_tier,
  );
  if (gate.decision === "dropped") {
    return;
  }
  const tree = maintain_call_tree_state_for_run(moment);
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
    moment,
    logical_line_id: mint_time_ordered_unique_string(),
    fragment_index: 0,
    fragment_count: 1,
    payload: gate.redacted_payload ?? {},
  };
  append_dev_log_line_row(row);
}