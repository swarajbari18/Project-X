import { read_the_ephemeral_watch_key_list_for_poll_discovery } from "./record_ephemeral_watch_key_for_poll_discovery";

export type ListNewEphemeralWatchKeysQuestion = {
  last_generation: number;
  last_start_id: string | undefined;
};

export type ListNewEphemeralWatchKeysAnswer = {
  new_ephemeral_watch_keys: string[];
  generation: number;
  start_id: string;
};

/**
 * Answers the poll's question "which temporary run keys are new since the generation I last saw?".
 * When the caller's start id is not this service's start id (or it has none), this service is not
 * the one the caller's generation number came from, so the caller is treated as having seen
 * nothing and every key still listed is new to it.
 */
export function list_new_ephemeral_watch_keys_for_poll_since_generation(
  question: ListNewEphemeralWatchKeysQuestion,
): ListNewEphemeralWatchKeysAnswer {
  const list = read_the_ephemeral_watch_key_list_for_poll_discovery();
  const generation_the_caller_has_seen = question.last_start_id === list.start_id ? question.last_generation : 0;
  return {
    new_ephemeral_watch_keys: list.listed_keys_oldest_first
      .filter((entry) => entry.generation > generation_the_caller_has_seen)
      .map((entry) => entry.ephemeral_watch_key),
    generation: list.newest_generation_given,
    start_id: list.start_id,
  };
}
