/**
 * Bloom read story: after a Bloom write on the situation Durable Object, tip
 * and person-file hold for that version are readable under tier 1.
 * See bloom write story for why stories avoid hand-injecting watched moments.
 */

import { begin_tier_1_watched_recording_for_thing } from "../../../workbench/starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../../workbench/starters/end_tier_1_watched_recording_with_outcome";
import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";
import { BLOOM_TEST_BUSINESS_ID } from "../../../simulated_businesses/bloom/bloom_test_business_identity";
import { build_fixture_situation_write_body } from "../gate/build_fixture_situation_write_body";

export const BLOOM_READ_STORY_ID =
  "bloom_read_story_tip_and_person_file_hold_for_version";

export type BloomReadStoryEnv = {
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
  SITUATION: DurableObjectNamespace;
};

export type BloomReadStoryResult = {
  recording_key: string;
  tip_newest_version: number;
  person_file_version_held: number;
  tier_1_run_store_line_count: number;
  run_ended_line_count: number;
  bloom_business_id: string;
};

const BLOOM_SITUATION_ID = "S-bloom-meera-read-1";
const BLOOM_PERSON_ID = "person-bloom-meera-read";

export async function run_bloom_read_story_tip_and_person_file_hold_for_version(
  env: BloomReadStoryEnv,
): Promise<BloomReadStoryResult> {
  const shops = load_fresh_bloom_and_bob_for_gate_and_stories();
  if (
    shops.bloom_context.which_test_business_this_call_is_for !==
    BLOOM_TEST_BUSINESS_ID
  ) {
    throw new Error(
      "Bloom read story must load Bloom’s test business context from simulated_businesses.",
    );
  }

  let recording_key = "";
  let tip_newest_version = 0;
  let person_file_version_held = 0;

  await begin_tier_1_watched_recording_for_thing(
    env,
    {
      thing_name: BLOOM_READ_STORY_ID,
      how_started: "registrar_bloom_read_story",
    },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        const stub = env.SITUATION.get(
          env.SITUATION.idFromName(BLOOM_SITUATION_ID),
        );
        const accept = await stub.fetch("https://situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            raw_write: build_fixture_situation_write_body({
              situation_id: BLOOM_SITUATION_ID,
              causer_person_id: BLOOM_PERSON_ID,
              idempotency_key: "idem-bloom-read-story-1",
            }),
            when: "bloom-read-story-t1",
          }),
        });
        if (!accept.ok) {
          throw new Error(
            `Bloom read story setup write failed with HTTP ${accept.status}.`,
          );
        }
        const accept_body = (await accept.json()) as {
          result: { ok: boolean };
        };
        if (!accept_body.result.ok) {
          throw new Error(
            `Bloom read story setup write must succeed; got ${JSON.stringify(accept_body.result)}.`,
          );
        }

        const tip_response = await stub.fetch(
          `https://situation/read_tip?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
        );
        if (!tip_response.ok) {
          throw new Error(
            `Bloom read story tip read failed with HTTP ${tip_response.status}.`,
          );
        }
        const tip_body = (await tip_response.json()) as {
          tip: { ok: true; tip: { newest_version: number } } | { ok: false };
        };
        if (!tip_body.tip.ok) {
          throw new Error(
            "Bloom read story tip must be available after the write.",
          );
        }
        tip_newest_version = tip_body.tip.tip.newest_version;

        const person_response = await stub.fetch(
          `https://situation/read_person_file_hold?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}&person_id=${encodeURIComponent(BLOOM_PERSON_ID)}`,
        );
        if (!person_response.ok) {
          throw new Error(
            `Bloom read story person-file hold failed with HTTP ${person_response.status}.`,
          );
        }
        const person_body = (await person_response.json()) as {
          version_held: number | undefined;
          note: string;
        };
        if (person_body.version_held === undefined) {
          throw new Error(
            "Bloom read story person-file double must hold a version for that situation.",
          );
        }
        person_file_version_held = person_body.version_held;
        if (!/person_file_double/i.test(person_body.note ?? "")) {
          throw new Error(
            "Person-file read must name the packaging double so neighbours are not over-claimed.",
          );
        }
      } finally {
        await end_tier_1_watched_recording_with_outcome(env, {
          outcome: "finished",
        });
      }
    },
  );

  if (tip_newest_version !== 1) {
    throw new Error(
      `Bloom read story tip must show version 1; got ${tip_newest_version}.`,
    );
  }
  if (person_file_version_held !== 1) {
    throw new Error(
      `Bloom read story person-file hold must show version 1; got ${person_file_version_held}.`,
    );
  }

  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
  const read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n: 0 }),
  });
  if (!read.ok) {
    throw new Error("Reading the run store after the Bloom read story failed.");
  }
  const body = (await read.json()) as {
    lines: Array<{ moment: string; run: string }>;
  };
  const for_recording = body.lines.filter((line) => line.run === recording_key);
  const run_ended_line_count = for_recording.filter(
    (line) => line.moment === "run ended",
  ).length;
  if (for_recording.length < 1 || run_ended_line_count < 1) {
    throw new Error(
      `Bloom read story must leave tier-1 run store lines including run ended; lines=${for_recording.length}, run_ended=${run_ended_line_count}.`,
    );
  }

  return {
    recording_key,
    tip_newest_version,
    person_file_version_held,
    tier_1_run_store_line_count: for_recording.length,
    run_ended_line_count,
    bloom_business_id: BLOOM_TEST_BUSINESS_ID,
  };
}
