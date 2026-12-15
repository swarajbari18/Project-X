import type { SituationWriteRequest } from "../shapes/situation_write_request";

/**
 * Named Tend parts that may appear as pending-notice hearers on this path.
 * Product names — not Spec row ids.
 */
export const HEARER_SITUATION_WORKER = "situation_worker";
export const HEARER_MEMORY_AND_KNOWLEDGE = "memory_and_knowledge";
export const HEARER_COMMUNICATION_CONSENT = "communication_consent";
export const HEARER_COMMUNICATION_LAYER = "communication_layer";
export const HEARER_CONVERSATION_MANAGER = "conversation_manager";
export const HEARER_STATUS_CHECK_SERVICE = "status_check_service";
export const HEARER_OWNER_VIEW = "owner_view";
export const HEARER_INTAKE = "intake";
export const HEARER_PERSON_FILE = "person_file";
export const HEARER_REGISTER = "register";

export const NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS =
  "causer_person_file_freshness";
export const NOTICE_KIND_REGISTER_NUMBER_FRESHNESS =
  "register_number_freshness";

/** Typed partner marks used by the hearer map overlays (H7 / H8 / H3 branch). */
export const PARTNER_OUTSIDE_SYSTEM_WAIT_MARK = "outside_system_wait_mark";
export const PARTNER_OWNER_ALERT_SHAPED_MARK = "owner_alert_shaped_mark";
export const PARTNER_WHAT_WAS_TOLD_MARK = "what_was_told_mark";
export const PARTNER_WAIT_ADD_SET = "wait_add_set";
export const PARTNER_WAIT_CANCEL_SET = "wait_cancel_set";

const WORKER_CONCLUSION_KINDS = new Set([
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
  // Conversation lock: partner/worker conclusion kinds use the H6 set.
  "handoff",
  "reply_with_wait_cancel",
  "step_started_unknown",
]);

/**
 * Acting hearers for this checked write from the locked change-kind → hearer map.
 * Freshness destinations are separate. Writer omission happens in the builder.
 * Returns null when this change_kind is not on the save-path map (must not happen
 * after author allow — erasure is refused at author check).
 */
export function acting_hearers_for_checked_write(
  write: SituationWriteRequest,
): string[] | null {
  const kind = write.change_kind;
  const partners = write.partners;

  if (kind === "arrival_needs_work") {
    return [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  }
  if (kind === "answered_from_holds") {
    return [HEARER_MEMORY_AND_KNOWLEDGE];
  }
  if (kind === "opt_in" || kind === "opt_out") {
    const base = partner_mark_is_present(partners, PARTNER_WHAT_WAS_TOLD_MARK)
      ? [HEARER_MEMORY_AND_KNOWLEDGE]
      : [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
    return [...base, HEARER_COMMUNICATION_CONSENT];
  }
  if (kind === "platform_rule_version") {
    return [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  }
  if (kind === "completed") {
    return [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  }
  // Conversation lock Option 2: memory + CM communication layer (not worker).
  if (kind === "update_worth_telling") {
    return [HEARER_MEMORY_AND_KNOWLEDGE, HEARER_COMMUNICATION_LAYER];
  }
  if (kind === "link" || kind === "unlink") {
    return [];
  }
  if (kind === "outreach_person_situation_version") {
    return h6_plus_overlays(partners, [HEARER_INTAKE]);
  }
  if (WORKER_CONCLUSION_KINDS.has(kind)) {
    return h6_plus_overlays(partners, []);
  }
  return null;
}

function h6_plus_overlays(
  partners: Record<string, unknown>,
  extra: string[],
): string[] {
  const hearers = [
    HEARER_CONVERSATION_MANAGER,
    HEARER_MEMORY_AND_KNOWLEDGE,
    ...extra,
  ];
  if (partner_mark_is_present(partners, PARTNER_OUTSIDE_SYSTEM_WAIT_MARK)) {
    hearers.push(HEARER_STATUS_CHECK_SERVICE);
  }
  if (partner_mark_is_present(partners, PARTNER_OWNER_ALERT_SHAPED_MARK)) {
    hearers.push(HEARER_OWNER_VIEW);
  }
  return hearers;
}

export function partner_mark_is_present(
  partners: Record<string, unknown>,
  field: string,
): boolean {
  if (!(field in partners)) {
    return false;
  }
  const value = partners[field];
  if (value === null || value === undefined || value === false) {
    return false;
  }
  if (typeof value === "string" && value.length === 0) {
    return false;
  }
  return true;
}

/**
 * Map written_by part name to the hearer string that must be omitted for that writer.
 */
export function hearer_name_for_writer_part(
  written_by: SituationWriteRequest["written_by"],
): string {
  switch (written_by) {
    case "conversation_manager":
      return HEARER_CONVERSATION_MANAGER;
    case "situation_worker":
      return HEARER_SITUATION_WORKER;
    case "memory_link_keeper":
      return HEARER_MEMORY_AND_KNOWLEDGE;
    case "memory_cleaner":
      return HEARER_MEMORY_AND_KNOWLEDGE;
    default:
      return written_by;
  }
}
