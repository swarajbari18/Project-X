/**
 * Offline checks on the two stand-in programs that write their own started and finished logs: the
 * workbench's seed stories (the laptop seed story and the four shapes of the whiteboard tour) and
 * the hand story's sample handler.
 *
 * What is observed, not reported by the code under test: each seed story attempt is run inside a
 * scratch recording and the lines a made-up dev log service really received are read back. From
 * those lines the check works out which calls went in, which came out, which part each carries,
 * which call made which, and which lines were written inside which call. The two source files are
 * also read as text: neither may hand a started or finished log to `record_dev_log_moment`.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_seed_stories_and_the_hand_story_sample_open_and_close_every_call_only_through_the_frame_helper.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  LAPTOP_HOME_VISUAL_SEED_THING_NAME,
  SEED_STORY_RUNS,
  WHITEBOARD_TOUR_SEED_THING_NAME,
} from "../../workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  name_of_the_call,
  read_the_calls_that_went_in,
  run_inside_a_scratch_recording,
  whether_a_call_was_made_directly_by,
  type CallAsRecorded,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const this_folder = path.dirname(fileURLToPath(import.meta.url));
const workbench_folder = path.resolve(this_folder, "../..");

const machinery_refusal_rule_names = new Set([
  "calls_open_and_close_through_run_call_inside_its_frame",
  "a_call_carries_the_part_it_belongs_to",
]);

type WhatOneAttemptLeft = {
  ending: unknown;
  rows: DevLogLineRow[];
  calls: CallAsRecorded[];
  names_without_came_out: string[];
  names_that_threw: string[];
};

async function run_one_attempt(thing_name: string, attempt_number: number): Promise<WhatOneAttemptLeft> {
  const run_one_attempt_of_the_story = SEED_STORY_RUNS[thing_name]!;
  const scratch = await run_inside_a_scratch_recording(() => run_one_attempt_of_the_story(attempt_number));
  const calls = read_the_calls_that_went_in(scratch.rows);
  const calls_that_came_out = new Set(scratch.rows.filter((row) => row.moment === "function_came_out").map((row) => row.call));
  const calls_that_threw = new Set(scratch.rows.filter((row) => row.moment === "threw").map((row) => row.call));
  return {
    ending: scratch.answer,
    rows: scratch.rows,
    calls,
    names_without_came_out: calls.filter((call) => !calls_that_came_out.has(call.call)).map((call) => call.name),
    names_that_threw: calls.filter((call) => calls_that_threw.has(call.call)).map((call) => call.name),
  };
}

const count_of = (calls: CallAsRecorded[], name: string) => calls.filter((call) => call.name === name).length;
const as_text = (value: unknown) => JSON.stringify(value);

function the_names_of_the_calls_that_wrote(rows: DevLogLineRow[], calls: CallAsRecorded[], moment: string): string[] {
  return rows.filter((row) => row.moment === moment).map((row) => name_of_the_call(calls, row.call));
}

function machinery_refusals_in(rows: DevLogLineRow[]): string[] {
  return rows
    .filter((row) => row.moment === "refused" && machinery_refusal_rule_names.has(String(row.payload?.rule_id_or_plan_rule_name)))
    .map((row) => String(row.payload?.refusal_message_in_product_words));
}

function every_call_carries_a_part(calls: CallAsRecorded[]): boolean {
  return calls.length > 0 && calls.every((call) => typeof call.part === "string" && call.part.trim() !== "");
}

/* ---------- the laptop seed story ---------- */
for (const attempt_number of [1, 2]) {
  const odd = attempt_number % 2 === 1;
  const attempt = await run_one_attempt(LAPTOP_HOME_VISUAL_SEED_THING_NAME, attempt_number);
  const label = `Laptop seed story, attempt ${attempt_number}`;
  expect_that(
    `${label}: the run is stored with its calls opened and closed (went in and came out for every call) and no machinery refusal`,
    attempt.calls.length > 0 && attempt.names_without_came_out.length === 0 && machinery_refusals_in(attempt.rows).length === 0,
    `calls ${attempt.calls.length}; without came_out: ${as_text(attempt.names_without_came_out)}; machinery refusals: ${machinery_refusals_in(attempt.rows).length}`,
  );
  expect_that(
    `${label}: every call carries a part, and the parts are the three seed parts plus the story part entered a second time`,
    every_call_carries_a_part(attempt.calls) &&
      as_text([...new Set(attempt.calls.map((call) => call.part))].sort()) ===
        as_text(["seed businesses", "seed records", "seed story"]),
    as_text([...new Set(attempt.calls.map((call) => call.part))].sort()),
  );
  expect_that(
    `${label}: run_seed_story is the one call made by nobody inside the recording, and its four steps are made directly by it`,
    attempt.calls.filter((call) => call.called_by === "0").map((call) => call.name).join() === "run_seed_story" &&
      ["create_seed_businesses", "save_seed_situation", "read_seed_situation", "check_situation_belongs_to_business"].every((name) =>
        whether_a_call_was_made_directly_by(attempt.calls, name, "run_seed_story"),
      ),
    as_text(attempt.calls.map((call) => `${call.name}<-${name_of_the_call(attempt.calls, call.called_by)}`)),
  );
  expect_that(
    `${label}: ${odd ? "seven" : "four"} calls to create_one_seed_customer, each made directly by create_seed_businesses`,
    count_of(attempt.calls, "create_one_seed_customer") === (odd ? 7 : 4) &&
      whether_a_call_was_made_directly_by(attempt.calls, "create_one_seed_customer", "create_seed_businesses"),
    `${count_of(attempt.calls, "create_one_seed_customer")}`,
  );
  expect_that(
    `${label}: the changes are written inside the calls that make them (businesses_loaded in create_seed_businesses, situation_status in save_seed_situation)`,
    as_text(the_names_of_the_calls_that_wrote(attempt.rows, attempt.calls, "changed").sort()) ===
      as_text(["create_seed_businesses", "save_seed_situation"]),
    as_text(the_names_of_the_calls_that_wrote(attempt.rows, attempt.calls, "changed")),
  );
  expect_that(
    `${label}: ${odd ? "no refusal of the seed's own rule" : "one refusal of the seed's own rule, written inside check_situation_belongs_to_business"}`,
    as_text(
      attempt.rows
        .filter((row) => row.moment === "refused" && row.payload?.rule_id_or_plan_rule_name === "seed_reads_only_its_own_business")
        .map((row) => name_of_the_call(attempt.calls, row.call)),
    ) === as_text(odd ? [] : ["check_situation_belongs_to_business"]),
    "",
  );
  expect_that(`${label}: the story ends as finished`, as_text(attempt.ending) === as_text({ outcome: "finished" }), as_text(attempt.ending));
}

/* ---------- the whiteboard tour: four shapes ---------- */
const the_four_parts_of_the_tour = ["seed businesses", "seed records", "seed story"];
for (const attempt_number of [1, 2, 3, 4]) {
  const shape = attempt_number;
  const attempt = await run_one_attempt(WHITEBOARD_TOUR_SEED_THING_NAME, attempt_number);
  const label = `Whiteboard tour, shape ${shape}`;
  expect_that(
    `${label}: no machinery refusal, every call carries a part, run_tour_story is the one call made by nobody inside the recording`,
    machinery_refusals_in(attempt.rows).length === 0 &&
      every_call_carries_a_part(attempt.calls) &&
      attempt.calls.filter((call) => call.called_by === "0").map((call) => call.name).join() === "run_tour_story" &&
      attempt.calls.every((call) => the_four_parts_of_the_tour.includes(call.part)),
    `machinery refusals: ${machinery_refusals_in(attempt.rows).length}; calls: ${as_text(attempt.calls.map((call) => `${call.name} (${call.part})`))}`,
  );
  expect_that(
    `${label}: load_tour_businesses is made by run_tour_story, with ${shape === 2 ? "three" : "eight"} reads of a setting and check_business_is_open made by it`,
    whether_a_call_was_made_directly_by(attempt.calls, "load_tour_businesses", "run_tour_story") &&
      count_of(attempt.calls, "read_one_business_setting") === (shape === 2 ? 3 : 8) &&
      whether_a_call_was_made_directly_by(attempt.calls, "read_one_business_setting", "load_tour_businesses") &&
      whether_a_call_was_made_directly_by(attempt.calls, "check_business_is_open", "load_tour_businesses"),
    as_text(attempt.calls.map((call) => `${call.name}<-${name_of_the_call(attempt.calls, call.called_by)}`)),
  );
  expect_that(
    `${label}: create_situation_record, index_situation_for_search are made by open_tour_situation, and tell_story_the_situation_is_ready by index_situation_for_search`,
    whether_a_call_was_made_directly_by(attempt.calls, "open_tour_situation", "run_tour_story") &&
      whether_a_call_was_made_directly_by(attempt.calls, "create_situation_record", "open_tour_situation") &&
      whether_a_call_was_made_directly_by(attempt.calls, "index_situation_for_search", "open_tour_situation") &&
      whether_a_call_was_made_directly_by(attempt.calls, "tell_story_the_situation_is_ready", "index_situation_for_search"),
    as_text(attempt.calls.map((call) => `${call.name}<-${name_of_the_call(attempt.calls, call.called_by)}`)),
  );
  if (shape === 1 || shape === 2) {
    expect_that(
      `${label}: every call comes out, the story ends as finished, and ${shape === 2 ? "send_welcome_message is made and notify_owner is not" : "notify_owner is made and send_welcome_message is not"}`,
      attempt.names_without_came_out.length === 0 &&
        as_text(attempt.ending) === as_text({ outcome: "finished" }) &&
        count_of(attempt.calls, shape === 2 ? "send_welcome_message" : "notify_owner") === 1 &&
        count_of(attempt.calls, shape === 2 ? "notify_owner" : "send_welcome_message") === 0 &&
        whether_a_call_was_made_directly_by(attempt.calls, shape === 2 ? "send_welcome_message" : "notify_owner", "run_tour_story") &&
        whether_a_call_was_made_directly_by(attempt.calls, "close_tour_situation", "run_tour_story") &&
        attempt.names_that_threw.length === 0,
      `without came_out: ${as_text(attempt.names_without_came_out)}; ending ${as_text(attempt.ending)}; calls ${as_text(attempt.calls.map((call) => call.name))}`,
    );
    expect_that(
      `${label}: the changes are written inside create_situation_record, close_tour_situation and check_business_is_open; the refusal inside check_bloom_reads_only_bloom`,
      as_text(the_names_of_the_calls_that_wrote(attempt.rows, attempt.calls, "changed").sort()) ===
        as_text(["check_business_is_open", "close_tour_situation", "create_situation_record"]) &&
        as_text(
          attempt.rows
            .filter((row) => row.moment === "refused" && row.payload?.rule_id_or_plan_rule_name === "seed_reads_only_its_own_business")
            .map((row) => name_of_the_call(attempt.calls, row.call)),
        ) === as_text(["check_bloom_reads_only_bloom"]),
      as_text(the_names_of_the_calls_that_wrote(attempt.rows, attempt.calls, "changed")),
    );
  }
  if (shape === 3) {
    const the_four_that_threw = ["tell_story_the_situation_is_ready", "index_situation_for_search", "open_tour_situation", "run_tour_story"];
    expect_that(
      `${label}: the error leaves tell_story_the_situation_is_ready, index_situation_for_search, open_tour_situation and run_tour_story in that order: each writes threw and then came_out, and the story ends as an error`,
      as_text(attempt.names_that_threw.sort()) === as_text([...the_four_that_threw].sort()) &&
        the_four_that_threw.every((name) => {
          const call = attempt.calls.find((candidate) => candidate.name === name)!;
          const place_of_threw = attempt.rows.findIndex((row) => row.moment === "threw" && row.call === call.call);
          const place_of_came_out = attempt.rows.findIndex((row) => row.moment === "function_came_out" && row.call === call.call);
          return place_of_threw >= 0 && place_of_came_out > place_of_threw;
        }) &&
        as_text(
          attempt.rows
            .filter((row) => row.moment === "threw")
            .map((row) => name_of_the_call(attempt.calls, row.call)),
        ) === as_text(the_four_that_threw) &&
        attempt.names_without_came_out.length === 0 &&
        as_text(attempt.ending) ===
          as_text({ outcome: "error", error_message: "situation index is full: no room for situation S-7" }),
      `threw: ${as_text(attempt.rows.filter((row) => row.moment === "threw").map((row) => name_of_the_call(attempt.calls, row.call)))}; ending ${as_text(attempt.ending)}`,
    );
    expect_that(
      `${label}: nothing after the error is made (no notify_owner, no send_welcome_message, no close_tour_situation)`,
      count_of(attempt.calls, "notify_owner") + count_of(attempt.calls, "send_welcome_message") + count_of(attempt.calls, "close_tour_situation") === 0,
      as_text(attempt.calls.map((call) => call.name)),
    );
  }
  if (shape === 4) {
    expect_that(
      `${label}: run_tour_story and wait_for_owner_reply went in and never come out (the run is stopped while it waits), wait_for_owner_reply is made by run_tour_story, and every other call came out`,
      as_text(attempt.names_without_came_out.sort()) === as_text(["run_tour_story", "wait_for_owner_reply"]) &&
        whether_a_call_was_made_directly_by(attempt.calls, "wait_for_owner_reply", "run_tour_story") &&
        as_text(attempt.ending) === as_text({ outcome: "stopped" }) &&
        attempt.names_that_threw.length === 0,
      `without came_out: ${as_text(attempt.names_without_came_out)}; ending ${as_text(attempt.ending)}`,
    );
  }
}

/* ---------- the two source files ---------- */
for (const [what, relative_path] of [
  ["The seed file", "workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts"],
  ["The hand story's sample handler", "tests/stories/harness/sample_watched_entry_for_hand_stories/sample_watched_business_handler.ts"],
] as const) {
  const text = fs.readFileSync(path.join(workbench_folder, relative_path), "utf8");
  expect_that(
    `${what} hands no started or finished log to record_dev_log_moment, and imports the frame helper`,
    !/record_dev_log_moment\s*\(\s*["'`]function_(went_in|came_out)["'`]/.test(text) &&
      !/const\s+(went_in|came_out|threw)\s*=/.test(text) &&
      text.includes("run_call_inside_its_frame"),
    relative_path,
  );
}

console.log(`(node ${process.version})`);
finish_the_check_and_set_the_exit_code();
