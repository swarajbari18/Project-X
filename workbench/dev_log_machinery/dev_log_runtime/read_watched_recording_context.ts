import { AsyncLocalStorage } from "async_hooks";

import type { WhichWatchedRecordingTier } from "./types_for_dev_log_line_and_envelope";

const recordingContextStorage =
  new AsyncLocalStorage<WatchedRecordingContext>();

/**
 * What the runtime knows about the recording it is inside, as a validated snapshot. It is
 * created only by `create`, which checks its parts (PR17). One field table:
 *
 * - `which_watched_recording_tier`: `tier_1` (a kept attempt) or `tier_2` (a scratch watch).
 * - `recording_key_for_tier_1`: non-empty when tier 1; empty when tier 2.
 * - `ephemeral_watch_key_for_tier_2`: non-empty when tier 2; empty when tier 1 (DL34).
 * - `thing_name_for_home_row`: a tier 1 test id or story id (WR4); empty for a temporary run.
 * - `attempt_number_for_thing`: a tier 1 integer of 1 or more (WR2); 0 for a temporary run.
 * - `how_this_run_was_started_when_known`: tier 1 `from_a_terminal`, `from_vs_code`,
 *   `from_the_workbench`, `by_a_coding_agent`, or `gate`; tier 2 `scratch_http_fetch`, `alarm_retry`, or empty.
 * - `trigger_words_for_temporary_run`: the method and path that opened a temporary run, such as
 *   `POST /situation/accept_write`, or the component-declared alarm trigger words and the
 *   situation id for a retry alarm that no story started (fallback `alarm retry`); empty for a
 *   kept run.
 */
export class WatchedRecordingContext {
  readonly which_watched_recording_tier: WhichWatchedRecordingTier;
  readonly recording_key_for_tier_1: string;
  readonly ephemeral_watch_key_for_tier_2: string;
  readonly thing_name_for_home_row: string;
  readonly attempt_number_for_thing: number;
  readonly how_this_run_was_started_when_known: string;
  readonly trigger_words_for_temporary_run: string;

  private constructor(fields: {
    which_watched_recording_tier: WhichWatchedRecordingTier;
    recording_key_for_tier_1: string;
    ephemeral_watch_key_for_tier_2: string;
    thing_name_for_home_row: string;
    attempt_number_for_thing: number;
    how_this_run_was_started_when_known: string;
    trigger_words_for_temporary_run: string;
  }) {
    this.which_watched_recording_tier = fields.which_watched_recording_tier;
    this.recording_key_for_tier_1 = fields.recording_key_for_tier_1;
    this.ephemeral_watch_key_for_tier_2 = fields.ephemeral_watch_key_for_tier_2;
    this.thing_name_for_home_row = fields.thing_name_for_home_row;
    this.attempt_number_for_thing = fields.attempt_number_for_thing;
    this.how_this_run_was_started_when_known =
      fields.how_this_run_was_started_when_known;
    this.trigger_words_for_temporary_run = fields.trigger_words_for_temporary_run;
  }

  static create(fields: {
    which_watched_recording_tier: WhichWatchedRecordingTier;
    recording_key_for_tier_1: string;
    ephemeral_watch_key_for_tier_2: string;
    thing_name_for_home_row: string;
    attempt_number_for_thing: number;
    how_this_run_was_started_when_known: string;
    trigger_words_for_temporary_run?: string;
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
    return new WatchedRecordingContext({
      ...fields,
      trigger_words_for_temporary_run: fields.trigger_words_for_temporary_run ?? "",
    });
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
      trigger_words_for_temporary_run: this.trigger_words_for_temporary_run,
    };
  }
}

/** The active recording, or the absent mark. Never throws (DL7, DL4). */
export function read_watched_recording_context():
  | WatchedRecordingContext
  | undefined {
  return recordingContextStorage.getStore();
}

/** True when a recording is open in this flow. A mark reads this before it copies a value (DL7). */
export function whether_watched_recording_context_is_active(): boolean {
  return recordingContextStorage.getStore() !== undefined;
}

/** Runs `work` inside the recording. Starters and the entry wrap use it; product modules do not. */
export function run_inside_watched_recording_context<T>(
  snapshot: WatchedRecordingContext,
  work: () => T,
): T {
  return recordingContextStorage.run(snapshot, work);
}

/** A JSON string from a validated instance only, for the door to another program (WR7). */
export function serialize_watched_recording_context_for_do_door(
  snapshot: WatchedRecordingContext,
): string {
  return JSON.stringify(snapshot.toSnapshot());
}

/** Reads a door value back into a validated instance. Runs only on the workbench door path. */
export function deserialize_watched_recording_context_from_do_door(
  wire: string,
): WatchedRecordingContext {
  const parsed = JSON.parse(wire) as ReturnType<
    WatchedRecordingContext["toSnapshot"]
  >;
  return WatchedRecordingContext.create(parsed);
}
