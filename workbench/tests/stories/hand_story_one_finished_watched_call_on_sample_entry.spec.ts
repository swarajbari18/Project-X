import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  HAND_STORY_ONE_FINISHED_WATCHED_CALL_ID,
  run_hand_story_one_finished_watched_call_on_sample_entry,
} from "./hand_story_one_finished_watched_call_on_sample_entry";

describe(HAND_STORY_ONE_FINISHED_WATCHED_CALL_ID, () => {
  it("finishes one watched call on the sample entry with went in and came out in the run store", async () => {
    const result =
      await run_hand_story_one_finished_watched_call_on_sample_entry(env);
    if (!result.recording_key) {
      throw new Error("Hand story must mint a tier-1 recording key.");
    }
    if (result.went_in_count < 1 || result.came_out_count < 1) {
      throw new Error(
        "Hand story must record at least one went in and one came out.",
      );
    }
  });
});
