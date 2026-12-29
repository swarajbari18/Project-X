import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import workbenchProgram from "../../workbench_program/serve_workbench_program_worker";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  poll_home,
  read_run_store_lines,
  the_latest_tile_of_thing,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";
import {
  assert_one_seed_attempt_is_watched,
} from "./seed_watched";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.5-seed-watched: one attempt of each seed story, read from the run store and the deliveries
 * its watched code made. The seed story's watched sample must make an object and change it, so
 * the row is not vacuous; every stored change is a table 1.4 kind with the new fields, every
 * refusal is a mark on its line, and no moment is written by hand.
 *
 * The seed runs through the workbench program's own seed route, as 10.3-seed-runs-end runs it;
 * the lines are read from the run store, and the deliveries from the dev log service binding the
 * seed sends through.
 */
const gate_env = env as unknown as GateEnvForStoryOnHomeRows;
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

const SEED_ROUTE =
  "http://bench.test/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual";

/** The two seed stories, in the order the seed route runs them. */
const SEED_STORIES = ["laptop_home_visual_seed_story", "whiteboard_tour_seed_story"] as const;

type OneSeedAttemptRead = {
  story: string;
  stored_lines: Array<Record<string, unknown>>;
};

let attempts: OneSeedAttemptRead[] = [];
let delivered_line_identities: Set<string> = new Set();

async function run_one_attempt_of_each_seed_story(): Promise<void> {
  const delivered: string[] = [];
  const seed_env = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        const for_reading = request.clone();
        try {
          const envelope = (await for_reading.json()) as DevLogBatchEnvelope;
          for (const line of envelope.lines ?? []) {
            delivered.push(`${String(line.program ?? "")}\u0000${String(line.number ?? "")}`);
          }
        } catch {
          // A body the seed did not send as a delivery envelope adds nothing.
        }
        return gate_env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  const response = await workbenchProgram.fetch(
    new Request(SEED_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
    seed_env as never,
  );
  if (!response.ok) {
    throw new Error(`The seed route failed (${response.status}: ${await response.text()}).`);
  }
  delivered_line_identities = new Set(delivered);
  const answer = await poll_home(gate_env);
  attempts = [];
  for (const story of SEED_STORIES) {
    const tile = the_latest_tile_of_thing(answer, story, "10.5-seed-watched");
    attempts.push({
      story,
      stored_lines: await read_run_store_lines(gate_env, tile.recording_key),
    });
  }
}

describe("10.5-seed-watched", () => {
  it("each seed story's attempt is watched, every change a table 1.4 kind, no moment written by hand", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        await run_one_attempt_of_each_seed_story();
      },
      expect_the_row: async () => {
        for (const attempt of attempts) {
          assert_one_seed_attempt_is_watched(
            attempt.story,
            attempt.stored_lines,
            delivered_line_identities,
          );
        }
      },
    });
  });
});
