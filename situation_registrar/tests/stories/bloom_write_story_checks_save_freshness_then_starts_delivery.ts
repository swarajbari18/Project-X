/**
 * Bloom write story: tier 1 opens, the Situation store Durable Object runs the
 * product accept path (checks → save → freshness → start of delivery), the
 * person-file store holds the saved version, drain evidence is visible without
 * claiming customer email, then tier 1 closes.
 *
 * Vitest stories do not hand-inject watched moments (that would fight the
 * consumer compile pipeline if those files are watched). Laptop wrangler
 * instrumentation injects went-in/came-out on product modules; here the
 * whiteboard-visible evidence is the tier-1 run plus outer_chain / tip / drain.
 */

import { runInDurableObject } from "cloudflare:test";

import { begin_tier_1_watched_recording_for_thing } from "../../../workbench/starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../../workbench/starters/end_tier_1_watched_recording_with_outcome";
import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";
import { BLOOM_TEST_BUSINESS_ID } from "../../../simulated_businesses/bloom/bloom_test_business_identity";
import { build_fixture_situation_write_body } from "../gate/build_fixture_situation_write_body";
import type { SituationWriteHttpResponse } from "../../situation_durable_object";
import {
  create_business_register_store_object,
  create_person_file_store_object,
  create_situation_store_object,
} from "../../shapes/create_store_objects";
import {
  read_the_private_door_settings,
  set_the_private_door_settings_header_on,
} from "../../the_private_doors_settings";

export const BLOOM_WRITE_STORY_ID =
  "bloom_write_story_checks_save_freshness_then_starts_delivery";

export type BloomWriteStoryEnv = {
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
  SITUATION_STORE: DurableObjectNamespace;
  PERSON_FILE_STORE: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE: DurableObjectNamespace;
  TEND_SHOP: string;
  TEND_AUTHOR: string;
};

export type BloomWriteStoryResult = {
  recording_key: string;
  outer_chain_steps: string[];
  tip_newest_version: number | null;
  person_file_version_held: number | undefined;
  pending_acting_hearers_after_write: string[];
  drain_ok: boolean;
  drain_still_pending_count: number | undefined;
  tier_1_run_store_line_count: number;
  run_ended_line_count: number;
  bloom_business_id: string;
};

const BLOOM_SITUATION_ID = "S-bloom-meera-1";
const BLOOM_PERSON_ID = "person-bloom-meera";

/**
 * The write answer the four-store situation object gives: the product write
 * answer without the old object’s person-file and retry-alarm fields, which
 * are read from their own objects instead.
 */
type TheSituationStoreWriteAnswer = Pick<
  SituationWriteHttpResponse,
  | "result"
  | "outer_chain_steps"
  | "pending_acting_hearers_after_write"
  | "pending_freshness_hearers_after_write"
  | "tip_newest_version"
>;

type TheDrainAnswer = {
  ok: boolean;
  delivered_count?: number;
  still_pending_count?: number;
  retry_alarm_armed?: boolean;
  reason?: string;
  detail?: string;
};

/**
 * Every request to a store object carries the private door settings header,
 * built from this story Worker’s TEND_SHOP and TEND_AUTHOR vars.
 */
function headers_for_a_store_object_request(
  env: BloomWriteStoryEnv,
): Record<string, string> {
  const settings = read_the_private_door_settings({ vars: env });
  if (!settings.ok) {
    throw new Error(
      `The Bloom write story env must carry TEND_SHOP and TEND_AUTHOR; ${settings.detail ?? settings.reason_kind}.`,
    );
  }
  const headers = new Headers({ "content-type": "application/json" });
  set_the_private_door_settings_header_on(headers, settings.settings);
  return Object.fromEntries(headers.entries());
}

/**
 * This Vitest pool hands a Durable Object its id rebuilt from the id string, so
 * `state.id.name` is empty at the object even when the stub was made with the
 * create-door name; `getByName` answers the same empty name. The object-name
 * check is law, so the story puts the create-door name on each object’s own
 * state once, before the product path runs. Its storage, its env, and the
 * product code that answers stay the real ones.
 */
async function give_the_object_its_create_door_name(
  stub: DurableObjectStub,
  object_name: string,
): Promise<void> {
  await runInDurableObject(stub, (_instance, state) => {
    if (state.id.name === object_name) {
      return;
    }
    const original_id = state.id;
    Object.defineProperty(state, "id", {
      value: {
        name: object_name,
        toString: () => original_id.toString(),
        equals: (other: DurableObjectId) => original_id.equals(other),
      },
      configurable: true,
    });
  });
}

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

  const created_situation = create_situation_store_object({
    shop: env.TEND_SHOP,
    situation_id: BLOOM_SITUATION_ID,
  });
  if (!created_situation.ok) {
    throw new Error(
      `The Bloom write story needs a valid situation store object name; ${created_situation.detail ?? created_situation.reason_kind}.`,
    );
  }
  const created_person_file = create_person_file_store_object({
    shop: env.TEND_SHOP,
    person_id: BLOOM_PERSON_ID,
  });
  if (!created_person_file.ok) {
    throw new Error(
      `The Bloom write story needs a valid person-file store object name; ${created_person_file.detail ?? created_person_file.reason_kind}.`,
    );
  }
  const created_register = create_business_register_store_object({
    shop: env.TEND_SHOP,
  });
  if (!created_register.ok) {
    throw new Error(
      `The Bloom write story needs a valid business-register store object name; ${created_register.detail ?? created_register.reason_kind}.`,
    );
  }

  let recording_key = "";
  let write_response!: TheSituationStoreWriteAnswer;
  let person_file_version_held: number | undefined;
  let drain_answer!: TheDrainAnswer;

  await begin_tier_1_watched_recording_for_thing(
    env,
    {
      thing_name: BLOOM_WRITE_STORY_ID,
      how_started: "registrar_bloom_write_story",
    },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        const situation_object = env.SITUATION_STORE.get(
          env.SITUATION_STORE.idFromName(created_situation.value.object_name),
        );
        const person_file_object = env.PERSON_FILE_STORE.get(
          env.PERSON_FILE_STORE.idFromName(created_person_file.value.object_name),
        );
        const register_object = env.BUSINESS_REGISTER_STORE.get(
          env.BUSINESS_REGISTER_STORE.idFromName(created_register.value.object_name),
        );
        await give_the_object_its_create_door_name(
          situation_object,
          created_situation.value.object_name,
        );
        await give_the_object_its_create_door_name(
          person_file_object,
          created_person_file.value.object_name,
        );
        await give_the_object_its_create_door_name(
          register_object,
          created_register.value.object_name,
        );

        const raw_write = build_fixture_situation_write_body({
          situation_id: BLOOM_SITUATION_ID,
          belongs_to_person_id: BLOOM_PERSON_ID,
          caused_by: { kind: "person", person_id: BLOOM_PERSON_ID },
          idempotency_key: "idem-bloom-write-story-1",
        });
        const accept = await situation_object.fetch(
          `https://situation/accept_write?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
          {
            method: "POST",
            headers: headers_for_a_store_object_request(env),
            body: JSON.stringify({
              raw_write,
              when: "bloom-write-story-t1",
            }),
          },
        );
        if (!accept.ok) {
          throw new Error(
            `Bloom write story accept_write failed with HTTP ${accept.status}: ${await accept.text()}`,
          );
        }
        write_response = (await accept.json()) as TheSituationStoreWriteAnswer;
        if (!write_response.result.ok) {
          throw new Error(
            `Bloom write through the situation Durable Object must succeed; got ${JSON.stringify(write_response.result)}.`,
          );
        }

        const person_read = await person_file_object.fetch(
          `https://person-file/read_person_file_hold?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
          { headers: headers_for_a_store_object_request(env) },
        );
        if (!person_read.ok) {
          throw new Error(
            `Bloom write story person-file hold read failed with HTTP ${person_read.status}.`,
          );
        }
        const person_body = (await person_read.json()) as {
          version_held: number | null;
        };
        person_file_version_held = person_body.version_held ?? undefined;

        const drain = await situation_object.fetch(
          "https://situation/drain_pending",
          {
            method: "POST",
            headers: headers_for_a_store_object_request(env),
            body: JSON.stringify({ situation_id: BLOOM_SITUATION_ID }),
          },
        );
        if (!drain.ok) {
          throw new Error(
            `Bloom write story drain_pending failed with HTTP ${drain.status}.`,
          );
        }
        drain_answer = ((await drain.json()) as { drain: TheDrainAnswer }).drain;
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
  if (person_file_version_held !== 1) {
    throw new Error(
      `Bloom write story person-file store must hold version 1 for the person the situation belongs to; got ${String(person_file_version_held)}.`,
    );
  }
  if (drain_answer.ok !== true) {
    throw new Error(
      `Bloom write story drain_pending must run the delivery drain; got ${JSON.stringify(drain_answer)}.`,
    );
  }
  const drain_answer_keys = Object.keys(drain_answer).sort().join(",");
  if (
    drain_answer_keys !==
    "delivered_count,ok,retry_alarm_armed,still_pending_count"
  ) {
    throw new Error(
      `Drain evidence must be the real delivery drain answer with no extra claim; got keys ${drain_answer_keys}.`,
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
    lines: Array<{ moment: string; program: string }>;
  };
  const for_recording = body.lines;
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
    person_file_version_held,
    pending_acting_hearers_after_write:
      write_response.pending_acting_hearers_after_write,
    drain_ok: drain_answer.ok,
    drain_still_pending_count: drain_answer.still_pending_count,
    tier_1_run_store_line_count: for_recording.length,
    run_ended_line_count,
    bloom_business_id: BLOOM_TEST_BUSINESS_ID,
  };
}
