/**
 * Bloom read story: after a Bloom write on the Situation store Durable Object,
 * the tip and the person-file hold for that version are read from their own
 * objects under tier 1.
 * See bloom write story for why stories avoid hand-injecting watched moments.
 */

import { runInDurableObject } from "cloudflare:test";

import { begin_tier_1_watched_recording_for_thing } from "../../../workbench/starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../../workbench/starters/end_tier_1_watched_recording_with_outcome";
import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";
import { BLOOM_TEST_BUSINESS_ID } from "../../../simulated_businesses/bloom/bloom_test_business_identity";
import { build_fixture_situation_write_body } from "../gate/build_fixture_situation_write_body";
import {
  create_business_register_store_object,
  create_person_file_store_object,
  create_situation_store_object,
} from "../../shapes/create_store_objects";
import {
  read_the_private_door_settings,
  set_the_private_door_settings_header_on,
} from "../../the_private_doors_settings";

export const BLOOM_READ_STORY_ID =
  "bloom_read_story_tip_and_person_file_hold_for_version";

export type BloomReadStoryEnv = {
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

/**
 * Every request to a store object carries the private door settings header,
 * built from this story Worker’s TEND_SHOP and TEND_AUTHOR vars.
 */
function headers_for_a_store_object_request(
  env: BloomReadStoryEnv,
): Record<string, string> {
  const settings = read_the_private_door_settings({ vars: env });
  if (!settings.ok) {
    throw new Error(
      `The Bloom read story env must carry TEND_SHOP and TEND_AUTHOR; ${settings.detail ?? settings.reason_kind}.`,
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

  const created_situation = create_situation_store_object({
    shop: env.TEND_SHOP,
    situation_id: BLOOM_SITUATION_ID,
  });
  if (!created_situation.ok) {
    throw new Error(
      `The Bloom read story needs a valid situation store object name; ${created_situation.detail ?? created_situation.reason_kind}.`,
    );
  }
  const created_person_file = create_person_file_store_object({
    shop: env.TEND_SHOP,
    person_id: BLOOM_PERSON_ID,
  });
  if (!created_person_file.ok) {
    throw new Error(
      `The Bloom read story needs a valid person-file store object name; ${created_person_file.detail ?? created_person_file.reason_kind}.`,
    );
  }
  const created_register = create_business_register_store_object({
    shop: env.TEND_SHOP,
  });
  if (!created_register.ok) {
    throw new Error(
      `The Bloom read story needs a valid business-register store object name; ${created_register.detail ?? created_register.reason_kind}.`,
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

        const accept = await situation_object.fetch(
          `https://situation/accept_write?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
          {
            method: "POST",
            headers: headers_for_a_store_object_request(env),
            body: JSON.stringify({
              raw_write: build_fixture_situation_write_body({
                situation_id: BLOOM_SITUATION_ID,
                belongs_to_person_id: BLOOM_PERSON_ID,
                caused_by: { kind: "person", person_id: BLOOM_PERSON_ID },
                idempotency_key: "idem-bloom-read-story-1",
              }),
              when: "bloom-read-story-t1",
            }),
          },
        );
        if (!accept.ok) {
          throw new Error(
            `Bloom read story setup write failed with HTTP ${accept.status}: ${await accept.text()}`,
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

        const tip_response = await situation_object.fetch(
          `https://situation/read_tip?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
          { headers: headers_for_a_store_object_request(env) },
        );
        if (!tip_response.ok) {
          throw new Error(
            `Bloom read story tip read failed with HTTP ${tip_response.status}.`,
          );
        }
        const tip_body = (await tip_response.json()) as {
          tip: { newest_version: number };
        };
        tip_newest_version = tip_body.tip.newest_version;

        const person_response = await person_file_object.fetch(
          `https://person-file/read_person_file_hold?situation_id=${encodeURIComponent(BLOOM_SITUATION_ID)}`,
          { headers: headers_for_a_store_object_request(env) },
        );
        if (!person_response.ok) {
          throw new Error(
            `Bloom read story person-file hold failed with HTTP ${person_response.status}.`,
          );
        }
        const person_body = (await person_response.json()) as {
          version_held: number | null;
        };
        if (person_body.version_held === null) {
          throw new Error(
            "Bloom read story person-file store must hold a version for that situation.",
          );
        }
        person_file_version_held = person_body.version_held;
        const person_answer_keys = Object.keys(person_body).sort().join(",");
        if (person_answer_keys !== "version_held") {
          throw new Error(
            `Person-file read must be the real store’s answer, { version_held }; got keys ${person_answer_keys}.`,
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
    lines: Array<{ moment: string; program: string }>;
  };
  const for_recording = body.lines;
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
