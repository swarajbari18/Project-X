import { mint_time_ordered_unique_string } from "../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";

/**
 * The list of temporary run keys the workbench program's poll asks about so the page can open a
 * striped tab for each new one. It lives in this service's memory only, like the buckets it
 * describes, so it is gone when the service stops.
 *
 * - The first delivery the service accepts for a temporary run gives its key the next generation
 *   number (1, 2, 3 ...). Later deliveries for the same key change nothing.
 * - Deleting a bucket removes its key for good until the service stops, so a closed tab's key is
 *   never listed again and a late delivery for it is not kept.
 * - The start id is made the first time anything asks for it, once per run of the service. A client
 *   that remembers a different start id knows the service restarted and its generation numbers
 *   mean nothing now.
 */
type KeyListInMemory = {
  start_id: string;
  newest_generation_given: number;
  generation_given_to_each_listed_key: Map<string, number>;
  trigger_words_given_to_each_listed_key: Map<string, string>;
  keys_removed_for_good: Set<string>;
};

let key_list: KeyListInMemory | null = null;

function key_list_made_on_first_use(): KeyListInMemory {
  if (!key_list) {
    key_list = {
      start_id: mint_time_ordered_unique_string(),
      newest_generation_given: 0,
      generation_given_to_each_listed_key: new Map(),
      trigger_words_given_to_each_listed_key: new Map(),
      keys_removed_for_good: new Set(),
    };
  }
  return key_list;
}

export type WhatRecordingAKeyDid = "key_is_now_listed" | "key_was_already_listed" | "key_was_removed_for_good_so_it_stays_unlisted";

/** Called when a delivery for a temporary run has been accepted and its lines are stored. */
export function record_ephemeral_watch_key_for_poll_discovery(
  ephemeral_watch_key: string,
  trigger_words = "",
): WhatRecordingAKeyDid {
  const list = key_list_made_on_first_use();
  if (list.keys_removed_for_good.has(ephemeral_watch_key)) {
    return "key_was_removed_for_good_so_it_stays_unlisted";
  }
  if (list.generation_given_to_each_listed_key.has(ephemeral_watch_key)) {
    if (!list.trigger_words_given_to_each_listed_key.get(ephemeral_watch_key) && trigger_words) {
      list.trigger_words_given_to_each_listed_key.set(ephemeral_watch_key, trigger_words);
    }
    return "key_was_already_listed";
  }
  list.newest_generation_given += 1;
  list.generation_given_to_each_listed_key.set(ephemeral_watch_key, list.newest_generation_given);
  if (trigger_words) {
    list.trigger_words_given_to_each_listed_key.set(ephemeral_watch_key, trigger_words);
  }
  return "key_is_now_listed";
}

/** Called when a bucket is deleted: the key leaves the list and no later delivery brings it back. */
export function remove_ephemeral_watch_key_for_good_until_the_service_stops(ephemeral_watch_key: string): void {
  const list = key_list_made_on_first_use();
  list.generation_given_to_each_listed_key.delete(ephemeral_watch_key);
  list.trigger_words_given_to_each_listed_key.delete(ephemeral_watch_key);
  list.keys_removed_for_good.add(ephemeral_watch_key);
}

export function whether_ephemeral_watch_key_was_removed_for_good(ephemeral_watch_key: string): boolean {
  return key_list_made_on_first_use().keys_removed_for_good.has(ephemeral_watch_key);
}

export type EphemeralWatchKeyListForPoll = {
  start_id: string;
  newest_generation_given: number;
  /** Every listed key with the generation it was given, oldest first. */
  listed_keys_oldest_first: Array<{
    ephemeral_watch_key: string;
    generation: number;
    trigger_words_for_temporary_run: string;
  }>;
};

export function read_the_ephemeral_watch_key_list_for_poll_discovery(): EphemeralWatchKeyListForPoll {
  const list = key_list_made_on_first_use();
  return {
    start_id: list.start_id,
    newest_generation_given: list.newest_generation_given,
    listed_keys_oldest_first: [...list.generation_given_to_each_listed_key.entries()]
      .map(([ephemeral_watch_key, generation]) => ({
        ephemeral_watch_key,
        generation,
        trigger_words_for_temporary_run:
          list.trigger_words_given_to_each_listed_key.get(ephemeral_watch_key) ?? "",
      }))
      .sort((left, right) => left.generation - right.generation),
  };
}
