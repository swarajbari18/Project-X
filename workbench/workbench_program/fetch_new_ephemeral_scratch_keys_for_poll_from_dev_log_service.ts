import type { DevLogServiceBindingEnv } from "./call_dev_log_service_binding_for_tier_2_read_or_delete";

/**
 * What the page last knew about temporary run keys, as it sent it in the poll: the generation and
 * the log service's start id from the last answer it applied, and the keys of striped tabs the
 * person closed during this browser session.
 */
export type WhatThePageKnowsAboutTemporaryRunKeys = {
  last_generation: number | undefined;
  last_start_id: string | undefined;
  keys_closed_by_the_person_this_session: readonly string[];
};

export type NewTemporaryRunKeysForPoll = {
  new_ephemeral_watch_keys_to_open_tabs_for: string[];
  /** The trigger words of each newly listed key, so its tab shows them on the very first paint. */
  trigger_words_for_new_ephemeral_watch_keys: Record<string, string>;
  poll_generation_for_scratch_discovery: number;
  dev_log_service_start_id: string;
  dev_log_service_reachable: boolean;
  /** Whether the log service refuses new lines because temporary memory is full (WR11). */
  whether_temporary_memory_is_full: boolean;
};

/**
 * Asks the dev log service, through its binding, which temporary run keys are new since the page's
 * generation, and leaves out the keys the person closed. When the log service cannot be reached (or
 * answers in a shape that is not the answer), no keys are returned and the page's own generation and
 * start id are given back unchanged, so the page keeps what it knew and loses nothing.
 */
export async function fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service(
  env: DevLogServiceBindingEnv,
  page_knows: WhatThePageKnowsAboutTemporaryRunKeys,
): Promise<NewTemporaryRunKeysForPoll> {
  const page_knowledge_given_back_unchanged: NewTemporaryRunKeysForPoll = {
    new_ephemeral_watch_keys_to_open_tabs_for: [],
    trigger_words_for_new_ephemeral_watch_keys: {},
    poll_generation_for_scratch_discovery: page_knows.last_generation ?? 0,
    dev_log_service_start_id: page_knows.last_start_id ?? "",
    dev_log_service_reachable: false,
    whether_temporary_memory_is_full: false,
  };
  try {
    const response = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operation: "list_new_ephemeral_watch_keys_for_poll_since_generation",
          last_generation: page_knows.last_generation ?? 0,
          last_start_id: page_knows.last_start_id,
        }),
      }),
    );
    if (!response.ok) {
      return page_knowledge_given_back_unchanged;
    }
    const answer = (await response.json()) as {
      new_ephemeral_watch_keys?: unknown;
      trigger_words_by_new_ephemeral_watch_key?: unknown;
      generation?: unknown;
      start_id?: unknown;
      memory_is_full?: unknown;
    };
    if (!Array.isArray(answer.new_ephemeral_watch_keys) || typeof answer.generation !== "number" || typeof answer.start_id !== "string") {
      return page_knowledge_given_back_unchanged;
    }
    const closed = new Set(page_knows.keys_closed_by_the_person_this_session);
    const trigger_words_by_key =
      answer.trigger_words_by_new_ephemeral_watch_key &&
      typeof answer.trigger_words_by_new_ephemeral_watch_key === "object"
        ? (answer.trigger_words_by_new_ephemeral_watch_key as Record<string, unknown>)
        : {};
    const fresh_keys = answer.new_ephemeral_watch_keys.map(String).filter((key) => !closed.has(key));
    return {
      new_ephemeral_watch_keys_to_open_tabs_for: fresh_keys,
      trigger_words_for_new_ephemeral_watch_keys: Object.fromEntries(
        fresh_keys
          .filter((key) => typeof trigger_words_by_key[key] === "string" && trigger_words_by_key[key])
          .map((key) => [key, String(trigger_words_by_key[key])]),
      ),
      poll_generation_for_scratch_discovery: answer.generation,
      dev_log_service_start_id: answer.start_id,
      dev_log_service_reachable: true,
      whether_temporary_memory_is_full: answer.memory_is_full === true,
    };
  } catch {
    return page_knowledge_given_back_unchanged;
  }
}
