/**
 * The private story door the workbench calls to run one registrar story live.
 *
 * This file holds only the story body and the list of story ids it runs
 * (low_level_spec.md, private door table): a fresh situation id and idempotency
 * key, and the write sent through the same request handler a curl request
 * reaches, so a story and a curl show the same steps. It imports nothing from
 * `workbench/` and no test file, and it never calls a Durable Object stub
 * directly.
 *
 * The workbench calls `run_story({ story_id, recording_door_wire })` through
 * the `SITUATION_REGISTRAR_STORIES` service binding. The workbench-written
 * adapter in the entry copy restores the recording from `recording_door_wire`
 * and runs this method inside it; this method itself only runs the story.
 *
 * The import of the entry below is circular on purpose (the copy's entry
 * imports this door to export the adapter). It is legal ESM: the handler is a
 * hoisted function declaration and is used only when a story runs.
 */
import { WorkerEntrypoint } from "cloudflare:workers";

import {
  handle_registrar_watched_request,
  type RegistrarWatchedWorkerEnv,
} from "./registrar_watched_worker_entry";

export const STORY_IDS_THE_DOOR_RUNS: readonly string[] = [
  "bloom_write_story_checks_save_freshness_then_starts_delivery",
];

export type RegistrarStoryArgs = {
  story_id: string;
  recording_door_wire?: string;
};

export type RegistrarStoryAnswer = {
  outcome: "finished" | "error";
  error_message?: string;
  situation_id: string;
};

type AcceptWriteAnswer = {
  result?: {
    outcome?: string;
    reason_kind?: string;
    detail?: string;
  };
  /** The entry's own refusal (for example the private door settings are missing). */
  reason_kind?: string;
  detail?: string;
};

/** A fresh opaque id with its kind in front, so two parts of one story never share an id. */
function a_fresh_opaque_id(prefix: string): string {
  return `${prefix}${crypto.randomUUID()}`;
}

/** The product's own words for an answer that did not finish the write. */
function the_products_words_for_a_write_answer(
  answer: AcceptWriteAnswer | undefined,
  answer_text: string,
  status: number,
): string {
  const result = answer?.result;
  if (result?.detail !== undefined && result.detail !== "") {
    return result.detail;
  }
  if (result?.reason_kind !== undefined) {
    return result.reason_kind;
  }
  if (result?.outcome !== undefined) {
    return result.outcome;
  }
  if (answer?.reason_kind !== undefined) {
    return answer.detail !== undefined && answer.detail !== ""
      ? `${answer.reason_kind}: ${answer.detail}`
      : answer.reason_kind;
  }
  return answer_text.trim() !== "" ? answer_text.trim() : `The write door answered HTTP ${status}.`;
}

/**
 * The story door. One method: run one story id, answer with its outcome and,
 * always, the situation id the run made (empty when no story ran).
 */
export class RegistrarStoryEntrypoint extends WorkerEntrypoint<RegistrarWatchedWorkerEnv> {
  async run_story(args: RegistrarStoryArgs): Promise<RegistrarStoryAnswer> {
    const story_id = typeof args?.story_id === "string" ? args.story_id : "";
    if (!STORY_IDS_THE_DOOR_RUNS.includes(story_id)) {
      return {
        outcome: "error",
        error_message: `The story door does not know the story ${JSON.stringify(story_id)}. It runs: ${STORY_IDS_THE_DOOR_RUNS.join(", ")}.`,
        situation_id: "",
      };
    }

    const situation_id = a_fresh_opaque_id("S-bloom-story-");
    const idempotency_key = a_fresh_opaque_id("idem-bloom-story-");
    // Shape 3, the same fixed values as the locked curl (low_level_spec.md,
    // "The curl command (locked)"); only the two fresh ids differ, so every run
    // is a new situation and a new save.
    const raw_write = {
      shape_version: 3,
      situation_id,
      built_on_version: 0,
      idempotency_key,
      written_by: "conversation_manager",
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-bloom-meera",
      caused_by: { kind: "person", person_id: "person-bloom-meera" },
      numbers_first_recorded: [],
      why: "new_arrival",
      partners: {},
      payload: { arrival_reference: "arr-1" },
    };

    let answer: RegistrarStoryAnswer;
    try {
      const response = await handle_registrar_watched_request(
        new Request("https://situation-registrar/situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ when: "t1", raw_write }),
        }),
        this.env,
        this.ctx,
      );
      const answer_text = await response.text();
      let parsed: AcceptWriteAnswer | undefined;
      try {
        parsed = JSON.parse(answer_text) as AcceptWriteAnswer;
      } catch {
        parsed = undefined;
      }
      if (response.ok && parsed?.result?.outcome === "situation_write_save_done") {
        answer = { outcome: "finished", situation_id };
      } else {
        answer = {
          outcome: "error",
          error_message: the_products_words_for_a_write_answer(parsed, answer_text, response.status),
          situation_id,
        };
      }
    } catch (error) {
      answer = {
        outcome: "error",
        error_message: error instanceof Error ? error.message : String(error),
        situation_id,
      };
    }
    return answer;
  }
}
