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

export const NOTICE_KIND_BELONGS_TO_PERSON_FILE_FRESHNESS =
  "belongs_to_person_file_freshness";
export const NOTICE_KIND_REGISTER_NUMBER_FRESHNESS =
  "register_number_freshness";
export const NOTICE_KIND_REGISTER_CREATED_ROW = "register_created_row";
export const NOTICE_KIND_REGISTER_LINK_ROW = "register_link_row";

/** Typed partner marks used by the hearer map overlays (H7 / H8 / H3 branch). */
export const PARTNER_OUTSIDE_SYSTEM_WAIT_MARK = "outside_system_wait_mark";
export const PARTNER_OWNER_ALERT_SHAPED_MARK = "owner_alert_shaped_mark";
export const PARTNER_WHAT_WAS_TOLD_MARK = "what_was_told_mark";
export const PARTNER_WAIT_ADD_SET = "wait_add_set";
export const PARTNER_WAIT_CANCEL_SET = "wait_cancel_set";

/** The kinds the hearer map branches on by name, beside the worker conclusions. */
const HEARER_MAP_BASE_KINDS = [
  "arrival_needs_work",
  "answered_from_holds",
  "opt_in",
  "opt_out",
  "platform_rule_version",
  "completed",
  "update_worth_telling",
];

const WORKER_CONCLUSION_KINDS = new Set([  "worker_understanding",
  "plan",
  "facts",
  "conflicts",
  "next_step",
  "what_should_be_said",
  "waits",
  "outcomes",
  "work_item",
  "split_reroute",
  "reopened",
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
 *
 * H9: when the situation’s STORED opened-for reason is “central”, intake is
 * ADDED to the change kind’s own hearer set, version 1 included and whoever
 * writes it. The stored reason is read from version 1, never from the present
 * write’s partners.
 */
export function acting_hearers_for_checked_write(
  write: SituationWriteRequest,
  stored_opened_for_reason: string | undefined = undefined,
  /**
   * Whether the stored reason makes this a central arrival. The real rule
   * compares it with “central”; a gate row passes a rule that ignores it to
   * prove the row catches that fault.
   */
  is_a_central_arrival: (stored_opened_for_reason: string | undefined) => boolean = (
    reason,
  ) => reason === "central",
  /**
   * How intake joins the change kind’s hearers. The real rule adds it; a gate
   * row passes the named broken version that replaces the set with it.
   */
  add_the_central_hearers: (
    hearers: string[],
    is_central: boolean,
  ) => string[] = (hearers, is_central) =>
    is_central && !hearers.includes(HEARER_INTAKE)
      ? [...hearers, HEARER_INTAKE]
      : hearers,
): string[] | null {
  const kind = write.change_kind;
  const partners = write.partners;

  let hearers: string[] | null;
  if (kind === "arrival_needs_work") {
    hearers = [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  } else if (kind === "answered_from_holds") {
    hearers = [HEARER_MEMORY_AND_KNOWLEDGE];
  } else if (kind === "opt_in" || kind === "opt_out") {
    const base = partner_mark_is_present(partners, PARTNER_WHAT_WAS_TOLD_MARK)
      ? [HEARER_MEMORY_AND_KNOWLEDGE]
      : [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
    hearers = [...base, HEARER_COMMUNICATION_CONSENT];
  } else if (kind === "platform_rule_version") {
    hearers = [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  } else if (kind === "completed") {
    hearers = [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE];
  } else if (kind === "update_worth_telling") {
    // Conversation lock Option 2: memory + CM communication layer (not worker).
    hearers = [HEARER_MEMORY_AND_KNOWLEDGE, HEARER_COMMUNICATION_LAYER];
  } else if (WORKER_CONCLUSION_KINDS.has(kind)) {
    hearers = h6_plus_overlays(partners, []);
  } else {
    hearers = null;
  }

  if (
    hearers !== null &&
    !hearers.includes(HEARER_INTAKE)
  ) {
    hearers = add_the_central_hearers(
      hearers,
      is_a_central_arrival(stored_opened_for_reason),
    );
  }
  return hearers;
}

/**
 * The owed notice kinds the code names today, for the names check: the
 * person-file and register rows 6.2 builds, and the two arrivals 6.3 builds.
 */
export function owed_notice_kinds_the_code_names(): string[] {
  return [
    NOTICE_KIND_BELONGS_TO_PERSON_FILE_FRESHNESS,
    NOTICE_KIND_REGISTER_CREATED_ROW,
    NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
    NOTICE_KIND_REGISTER_LINK_ROW,
    "withdrawn_arrival",
    "return_arrival",
  ];
}

/** Every change kind the hearer map names, for the names check. */
export function change_kinds_the_hearer_map_names(): string[] {
  return [
    ...WORKER_CONCLUSION_KINDS,
    ...HEARER_MAP_BASE_KINDS,
  ];
}

function h6_plus_overlays(  partners: Record<string, unknown>,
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
