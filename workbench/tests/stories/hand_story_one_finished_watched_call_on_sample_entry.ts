import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { handle_one_finished_watched_shop_call } from "./harness/sample_watched_entry_for_hand_stories/sample_watched_business_handler";

export const HAND_STORY_ONE_FINISHED_WATCHED_CALL_ID =
  "hand_story_one_finished_watched_call_on_sample_entry";

export type HandStoryEnv = {
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
};

export type HandStoryResult = {
  recording_key: string;
  went_in_count: number;
  came_out_count: number;
};

/**
 * One finished watched call on the sample entry: starters open tier 1, the
 * sample handler runs, starters close, then the run store must hold went in
 * and came out for that recording.
 */
export async function run_hand_story_one_finished_watched_call_on_sample_entry(
  env: HandStoryEnv,
): Promise<HandStoryResult> {
  let recording_key = "";
  await begin_tier_1_watched_recording_for_thing(
    env,
    {
      thing_name: HAND_STORY_ONE_FINISHED_WATCHED_CALL_ID,
      how_started: "hand_story",
    },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        const response = handle_one_finished_watched_shop_call();
        if (!response.ok) {
          throw new Error(
            "Sample watched entry must return ok for the one finished watched call story.",
          );
        }
      } finally {
        await end_tier_1_watched_recording_with_outcome(env, {
          outcome: "finished",
        });
      }
    },
  );

  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
  const read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
  });
  if (!read.ok) {
    throw new Error(
      "Reading the run store after the hand story watched call failed.",
    );
  }
  const body = (await read.json()) as {
    lines: Array<{ moment: string }>;
  };
  // The store object is named by the recording key, so every line it answers belongs to this run.
  const for_recording = body.lines;
  const went_in_count = for_recording.filter(
    (line) => line.moment === "function_went_in",
  ).length;
  const came_out_count = for_recording.filter(
    (line) => line.moment === "function_came_out",
  ).length;
  if (went_in_count < 1 || came_out_count < 1) {
    throw new Error(
      `Hand story must leave at least one function_went_in and one function_came_out in the run store; went_in=${went_in_count}, came_out=${came_out_count}.`,
    );
  }
  return { recording_key, went_in_count, came_out_count };
}
