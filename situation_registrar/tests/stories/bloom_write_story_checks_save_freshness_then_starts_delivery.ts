/**
 * Bloom write story: tier 1 opens, Situation Durable Object runs the product
 * accept path (checks → save → freshness → start of delivery), drain evidence
 * is visible without claiming customer email, then tier 1 closes.
 *
 * Vitest stories do not hand-inject watched moments (that would fight the
 * consumer compile pipeline if those files are watched). Laptop wrangler
 * instrumentation injects went-in/came-out on product modules; here the
 * whiteboard-visible evidence is the tier-1 run plus outer_chain / tip / drain.
 */

import { begin_tier_1_watched_recording_for_thing } from "../../../workbench/starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../../workbench/starters/end_tier_1_watched_recording_with_outcome";
import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";
import { BLOOM_TEST_BUSINESS_ID } from "../../../simulated_businesses/bloom/bloom_test_business_identity";
import { build_fixture_situation_write_body } from "../gate/build_fixture_situation_write_body";
import type { SituationWriteHttpResponse } from "../../situation_durable_object";

export const BLOOM_WRITE_STORY_ID =
  "bloom_write_story_checks_save_freshness_then_starts_delivery";

export type BloomWriteStoryEnv = {
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
  SITUATION: DurableObjectNamespace;
};

export type BloomWriteStoryResult = {
  recording_key: string;
  outer_chain_steps: string[];
  tip_newest_version: number | null;
  person_file_version_held: number | undefined;
  pending_acting_hearers_after_write: string[];
  leftover_acting_hearers_after_drain: string[];
  leftover_freshness_hearers_after_drain: string[];
  drain_note: string;
  tier_1_run_store_line_count: number;
  run_ended_line_count: number;
  bloom_business_id: string;
};

const BLOOM_SITUATION_ID = "S-bloom-meera-1";
const BLOOM_PERSON_ID = "person-bloom-meera";

export async function run_bloom_write_story_checks_save_freshness_then_starts_delivery(
  env: BloomWriteStoryEnv,
): Promise<BloomWriteStoryResult> {
  const shops = load_fresh_bloom_and_bob_for_gate_and_stories();
  if (
    shops.bloom_context.which_test_business_this_call_is_for !==
    BLOOM_TEST_BUSINESS_ID
  ) {
    throw new Error(
      "Bloom write story must load Bloom’s test business context from simulated_businesses.",
    );
  }

  let recording_key = "";
  let write_response!: SituationWriteHttpResponse;
  let drain_body!: {
    leftover_acting_hearers: string[];
    leftover_freshness_hearers: string[];
    note: string;
  };

  await begin_tier_1_watched_recording_for_thing(
    env,
    {
      thing_name: BLOOM_WRITE_STORY_ID,
      how_started: "registrar_bloom_write_story",
    },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        const stub = env.SITUATION.get(
          env.SITUATION.idFromName(BLOOM_SITUATION_ID),
        );
        const raw_write = build_fixture_situation_write_body({
          situation_id: BLOOM_SITUATION_ID,
          causer_person_id: BLOOM_PERSON_ID,
          idempotency_key: "idem-bloom-write-story-1",
        });
        const accept = await stub.fetch("https://situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            raw_write,
            when: "bloom-write-story-t1",
          }),
        });
        if (!accept.ok) {
          throw new Error(
            `Bloom write story accept_write failed with HTTP ${accept.status}: ${await accept.text()}`,
          );
        }
        write_response = (await accept.json()) as SituationWriteHttpResponse;
        if (!write_response.result.ok) {
          throw new Error(
            `Bloom write through the situation Durable Object must succeed; got ${JSON.stringify(write_response.result)}.`,
          );
        }
        const drain = await stub.fetch("https://situation/drain_pending", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ situation_id: BLOOM_SITUATION_ID }),
        });
        if (!drain.ok) {
          throw new Error(
            `Bloom write story drain_pending failed with HTTP ${drain.status}.`,
          );
        }
        drain_body = (await drain.json()) as typeof drain_body;
      } finally {
        await end_tier_1_watched_recording_with_outcome(env, {
          outcome: "finished",
        });
      }
    },
  );

  const expected_chain =
    "write_checks>situation_save>save_path_freshness>notice_delivery";
  if (write_response.outer_chain_steps.join(">") !== expected_chain) {
    throw new Error(
      `Bloom write story must show checks → save → freshness → start of delivery; got ${write_response.outer_chain_steps.join(" → ")}.`,
    );
  }
  if (write_response.tip_newest_version !== 1) {
    throw new Error(
      `Bloom write story tip must hold version 1 after the save; got ${String(write_response.tip_newest_version)}.`,
    );
  }
  if (write_response.person_file_version_held !== 1) {
    throw new Error(
      `Bloom write story person-file double must hold version 1 for the causer; got ${String(write_response.person_file_version_held)}.`,
    );
  }
  if (!/no customer outbound mail/i.test(drain_body.note ?? "")) {
    throw new Error(
      "Drain evidence must say packaging doubles only with no customer outbound mail.",
    );
  }
  if (
    /outbound mail delivered|customer mail delivered/i.test(
      drain_body.note ?? "",
    )
  ) {
    throw new Error(
      "Drain evidence must not claim customer outbound mail was delivered.",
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
    throw new Error(
      "Reading the run store after the Bloom write story failed.",
    );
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
      `Bloom write story must leave tier-1 run store lines including run ended; lines=${for_recording.length}, run_ended=${run_ended_line_count}.`,
    );
  }

  return {
    recording_key,
    outer_chain_steps: write_response.outer_chain_steps,
    tip_newest_version: write_response.tip_newest_version,
    person_file_version_held: write_response.person_file_version_held,
    pending_acting_hearers_after_write:
      write_response.pending_acting_hearers_after_write,
    leftover_acting_hearers_after_drain: drain_body.leftover_acting_hearers,
    leftover_freshness_hearers_after_drain:
      drain_body.leftover_freshness_hearers,
    drain_note: drain_body.note,
    tier_1_run_store_line_count: for_recording.length,
    run_ended_line_count,
    bloom_business_id: BLOOM_TEST_BUSINESS_ID,
  };
}
