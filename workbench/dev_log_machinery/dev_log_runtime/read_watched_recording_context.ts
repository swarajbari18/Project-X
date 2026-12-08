import { AsyncLocalStorage } from "async_hooks";

import type { WhichWatchedRecordingTier } from "./types_for_dev_log_line_and_envelope";

const recordingContextStorage =
  new AsyncLocalStorage<WatchedRecordingContext>();

export class WatchedRecordingContext {
  readonly which_watched_recording_tier: WhichWatchedRecordingTier;
  readonly recording_key_for_tier_1: string;
  readonly ephemeral_watch_key_for_tier_2: string;
  readonly thing_name_for_home_row: string;
  readonly attempt_number_for_thing: number;
  readonly how_this_run_was_started_when_known: string;

  private constructor(fields: {
    which_watched_recording_tier: WhichWatchedRecordingTier;
    recording_key_for_tier_1: string;
    ephemeral_watch_key_for_tier_2: string;
    thing_name_for_home_row: string;
    attempt_number_for_thing: number;
    how_this_run_was_started_when_known: string;
  }) {
    this.which_watched_recording_tier = fields.which_watched_recording_tier;
    this.recording_key_for_tier_1 = fields.recording_key_for_tier_1;
    this.ephemeral_watch_key_for_tier_2 = fields.ephemeral_watch_key_for_tier_2;
    this.thing_name_for_home_row = fields.thing_name_for_home_row;
    this.attempt_number_for_thing = fields.attempt_number_for_thing;
    this.how_this_run_was_started_when_known =
      fields.how_this_run_was_started_when_known;
  }

  static create(fields: {
    which_watched_recording_tier: WhichWatchedRecordingTier;
    recording_key_for_tier_1: string;
    ephemeral_watch_key_for_tier_2: string;
    thing_name_for_home_row: string;
    attempt_number_for_thing: number;
    how_this_run_was_started_when_known: string;
  }): WatchedRecordingContext {
    if (fields.which_watched_recording_tier === "tier_1") {
      if (!fields.recording_key_for_tier_1.trim()) {
        throw new Error(
          "tier_1 WatchedRecordingContext requires a non-empty recording key.",
        );
      }
      if (!fields.thing_name_for_home_row.trim()) {
        throw new Error(
          "tier_1 WatchedRecordingContext requires a thing name for the home row.",
        );
      }
      if (fields.attempt_number_for_thing < 1) {
        throw new Error(
          "tier_1 WatchedRecordingContext requires attempt_number_for_thing >= 1.",
        );
      }
      if (fields.ephemeral_watch_key_for_tier_2.trim()) {
        throw new Error(
          "tier_1 WatchedRecordingContext must not carry an ephemeral watch key.",
        );
      }
    } else {
      if (fields.recording_key_for_tier_1.trim()) {
        throw new Error(
          "tier_2 WatchedRecordingContext must not carry a tier-1 recording key.",
        );
      }
      if (!fields.ephemeral_watch_key_for_tier_2.trim()) {
        throw new Error(
          "tier_2 WatchedRecordingContext requires an ephemeral watch key.",
        );
      }
    }
    return new WatchedRecordingContext(fields);
  }

  toSnapshot() {
    return {
      which_watched_recording_tier: this.which_watched_recording_tier,
      recording_key_for_tier_1: this.recording_key_for_tier_1,
      ephemeral_watch_key_for_tier_2: this.ephemeral_watch_key_for_tier_2,
      thing_name_for_home_row: this.thing_name_for_home_row,
      attempt_number_for_thing: this.attempt_number_for_thing,
      how_this_run_was_started_when_known:
        this.how_this_run_was_started_when_known,
    };
  }
}

export function read_watched_recording_context():
  | WatchedRecordingContext
  | undefined {
  return recordingContextStorage.getStore();
}

export function whether_watched_recording_context_is_active(): boolean {
  return recordingContextStorage.getStore() !== undefined;
}

export function run_inside_watched_recording_context<T>(
  snapshot: WatchedRecordingContext,
  work: () => T,
): T {
  return recordingContextStorage.run(snapshot, work);
}

export function serialize_watched_recording_context_for_do_door(
  snapshot: WatchedRecordingContext,
): string {
  return JSON.stringify(snapshot.toSnapshot());
}

export function deserialize_watched_recording_context_from_do_door(
  wire: string,
): WatchedRecordingContext {
  const parsed = JSON.parse(wire) as ReturnType<
    WatchedRecordingContext["toSnapshot"]
  >;
  return WatchedRecordingContext.create(parsed);
}