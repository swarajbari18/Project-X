import { WatchedRecordingContext } from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";

export function build_tier_1_watched_recording_context_for_ceremony(fields: {
  thing_name: string;
  attempt_number_for_thing: number;
  recording_key: string;
  how_started: string;
}): WatchedRecordingContext {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: fields.recording_key,
    ephemeral_watch_key_for_tier_2: "",
    thing_name_for_home_row: fields.thing_name,
    attempt_number_for_thing: fields.attempt_number_for_thing,
    how_this_run_was_started_when_known: fields.how_started,
  });
}
