import type { WrittenByPart } from "../shapes/situation_write_request";

/** Author × change_kind allow table. Any other pair refuses author_not_allowed. */
const CONVERSATION_MANAGER_KINDS = new Set([
  "arrival_needs_work",
  "answered_from_holds",
  "opt_in",
  "opt_out",
  "update_worth_telling",
  "platform_rule_version",
  "completed",
]);

const SITUATION_WORKER_KINDS = new Set([
  "worker_understanding",
  "plan",
  "facts",
  "conflicts",
  "next_step",
  "what_should_be_said",
  "waits",
  "outcomes",
  "work_item",
  "split_merge_reroute",
  "reopened",
  "outreach_person_situation_version",
  "handoff",
  "reply_with_wait_cancel",
  "step_started_unknown",
]);

const MEMORY_LINK_KEEPER_KINDS = new Set(["link", "unlink"]);

/**
 * Erasure carry-out is off this situation_save path.
 * Conversation lock: append-only versions cannot erase old personal data;
 * erasure is a different entry designed with erasure stories.
 * memory_cleaner writes refuse author_not_allowed here so they never reach
 * a missing hearer-map row.
 */
const MEMORY_CLEANER_KINDS_ON_THIS_SAVE_PATH = new Set<string>();

export function author_is_allowed_for_change_kind(
  written_by: WrittenByPart,
  change_kind: string,
): boolean {
  switch (written_by) {
    case "conversation_manager":
      return CONVERSATION_MANAGER_KINDS.has(change_kind);
    case "situation_worker":
      return SITUATION_WORKER_KINDS.has(change_kind);
    case "memory_link_keeper":
      return MEMORY_LINK_KEEPER_KINDS.has(change_kind);
    case "memory_cleaner":
      return MEMORY_CLEANER_KINDS_ON_THIS_SAVE_PATH.has(change_kind);
    default:
      return false;
  }
}
