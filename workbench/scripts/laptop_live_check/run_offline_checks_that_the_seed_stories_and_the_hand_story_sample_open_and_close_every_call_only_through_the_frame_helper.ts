/**
 * DL1: machinery makes every line, and calls are opened and closed only by the frame helper. The
 * seed stories and the hand story sample never open a call by hand, and a seeded run's lines all
 * belong to a call that went in first.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_seed_stories_and_the_hand_story_sample_open_and_close_every_call_only_through_the_frame_helper.ts
 */
import fs from "node:fs";
import path from "node:path";

import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import {
  LAPTOP_HOME_VISUAL_SEED_THING_NAME,
  SEED_STORY_RUNS,
} from "../../workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual";

const workbenchRoot = path.resolve(import.meta.dirname, "../..");

const files_that_must_only_use_the_frame_helper = [
  "workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts",
  "tests/stories/hand_story_one_finished_watched_call_on_sample_entry.ts",
  "tests/stories/harness/sample_watched_entry_for_hand_stories/sample_watched_entry_worker.ts",
  "tests/stories/harness/sample_watched_entry_for_hand_stories/sample_watched_business_handler.ts",
];

async function main(): Promise<void> {
  for (const relative of files_that_must_only_use_the_frame_helper) {
    const text = fs.readFileSync(path.join(workbenchRoot, relative), "utf8");
    expect_that(
      `${relative} never opens or closes a call by hand`,
      !/\bopen_a_call_in_this_flow\s*\(/.test(text) && !/\bclose_the_frame_of_a_call\s*\(/.test(text),
      "it names the call-tree functions directly",
    );
  }

  const { rows } = await run_inside_a_scratch_recording(() => {
    SEED_STORY_RUNS[LAPTOP_HOME_VISUAL_SEED_THING_NAME]!(1);
    SEED_STORY_RUNS[LAPTOP_HOME_VISUAL_SEED_THING_NAME]!(2);
  });
  const opened = new Set(rows.filter((row) => row.moment === "function_went_in").map((row) => row.call));
  const linesOfUnknownCalls = rows.filter(
    (row) => row.call !== "0" && !opened.has(row.call),
  );
  expect_that(
    "Every seeded line belongs to a call that went in first",
    linesOfUnknownCalls.length === 0,
    linesOfUnknownCalls.map((row) => `${row.moment}:${row.call}`).join(", "),
  );
  const wentIn = rows.filter((row) => row.moment === "function_went_in");
  const cameOut = rows.filter((row) => row.moment === "function_came_out");
  expect_that(
    "Every seeded call that went in also came out",
    wentIn.length > 0 && wentIn.length === cameOut.length,
    `${wentIn.length} went in, ${cameOut.length} came out`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
