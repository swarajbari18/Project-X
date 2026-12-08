export type WhichWatchedRecordingTier = "tier_1" | "tier_2";

export type DevLogLineRow = {
  run: string;
  call: string;
  called_by: string;
  position: string;
  part: string;
  where: string;
  moment: string;
  logical_line_id: string;
  fragment_index: number;
  fragment_count: number;
  payload: Record<string, unknown>;
};

export type WatchedRecordingContextSnapshot = {
  which_watched_recording_tier: WhichWatchedRecordingTier;
  recording_key_for_tier_1: string;
  ephemeral_watch_key_for_tier_2: string;
  thing_name_for_home_row: string;
  attempt_number_for_thing: number;
  how_this_run_was_started_when_known: string;
};

export type DevLogBatchEnvelope = {
  recording_context_snapshot: WatchedRecordingContextSnapshot;
  lines: DevLogLineRow[];
  batch_sequence_in_request: number;
  ephemeral_watch_key?: string;
};

export type BatchAcceptanceBody = {
  accepted_line_count: number;
  which_watched_recording_tier: WhichWatchedRecordingTier;
  recording_key_for_tier_1?: string;
  ephemeral_watch_key?: string;
  warnings?: string[];
};