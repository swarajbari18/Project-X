import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { StoredOpenedFor } from "../shapes/situation_write_request";
import {
  partner_field_is_present,
  required_partner_fields_for_change_kind,
} from "./partner_fields_required_table";
import { PARTNER_WAIT_ADD_SET, PARTNER_WAIT_CANCEL_SET } from "../situation_save/change_kind_hearer_map";
import { link_reason_is_known } from "../business_register_store/business_register_store_sqlite";

export type CheckPartsSavedTogetherResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Reads the parts check needs from this situation and its shop’s register.
 * The outer door supplies them from the real store doors. A harness that
 * supplies none models no waits and no register, which is what a bare tip
 * store holds; the product path always supplies both.
 */
export type CheckPartsSavedTogetherReads = {
  situation_is_listed_in_the_register: (situation_id: string) => boolean;
  open_wait_ids_for_this_situation: () => string[];
  /**
   * Whether an opened-for request id has its locked shape (R19). The real
   * rule is the default; a fault run passes the old loose rule.
   */
  opened_for_request_id_matches_its_shape?: (request_id: string) => boolean;
  /**
   * The reason an opened-for write carries: it is required (R46) and one of
   * the three the law names (R9). The real check is the default; a fault run
   * passes a check with one rule removed.
   */
  check_the_opened_for_reason?: (
    reason: string | undefined,
  ) => RefusedOrFaultWriteResult | null;
  /**
   * The opened-for fields this situation was saved with at version 1, read
   * before the tip read (R46). The object supplies it from its store door.
   */
  stored_opened_for?: () => StoredOpenedFor | undefined;
  /**
   * Whether a later write’s opened-for repeats the stored one exactly (R46).
   * The real comparison is the default; a fault run passes a comparison that
   * always refuses or always accepts.
   */
  opened_for_matches_the_stored_one?: (
    carried: Record<string, unknown>,
    stored: StoredOpenedFor | undefined,
  ) => boolean;
  /**
   * The opened-for check this run uses. The real one is the default; a gate
   * row passes a check with the whole rule removed to prove the row catches it.
   */
  check_the_opened_for?: (
    write: SituationWriteRequest,
    reads: CheckPartsSavedTogetherReads,
  ) => RefusedOrFaultWriteResult | null;
};

/** The locked shape of an opened-for request id (R19). */
export const OPENED_FOR_REQUEST_ID_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

export const PARTNER_OPENED_FOR_SITUATION_ID = "opened_for_situation_id";
export const PARTNER_OPENED_FOR_REQUEST_ID = "opened_for_request_id";
export const PARTNER_OPENED_FOR_QUESTION = "opened_for_question";
export const PARTNER_OPENED_FOR_DEADLINE = "opened_for_deadline";
export const PARTNER_OPENED_FOR_REASON = "opened_for_reason";

export const OPENED_FOR_PARTNER_FIELDS = [
  PARTNER_OPENED_FOR_REASON,
  PARTNER_OPENED_FOR_SITUATION_ID,
  PARTNER_OPENED_FOR_REQUEST_ID,
  PARTNER_OPENED_FOR_QUESTION,
  PARTNER_OPENED_FOR_DEADLINE,
] as const;

/** The three reasons the law names for an opened-for situation (R9, R46). */
export const OPENED_FOR_REASONS = new Set([
  "opened for",
  "handed on from",
  "central",
]);

/**
 * The reason an opened-for write carries: it is required (R46) and it is one
 * of the three the law names (R9). Returns the refusal or null.
 */
export function check_the_opened_for_reason(
  reason: string | undefined,
): RefusedOrFaultWriteResult | null {
  if (reason === undefined || reason.length === 0) {
    return create_refused_write_result_with_rule_id(
      "parts_missing",
      "R46",
      "An opened-for write must say why it was opened: “opened for”, “handed on from” or “central”.",
    );
  }
  if (!OPENED_FOR_REASONS.has(reason)) {
    return create_refused_write_result_with_rule_id(
      "link_reason_unknown",
      "R9",
      `The opened-for reason ${reason} is not one of “opened for”, “handed on from” or “central”.`,
    );
  }
  return null;
}

/**
 * Refuse when something that must be saved together is missing or malformed.
 * Fixed tables only: it does not infer which wait a reply cancels, and it
 * never judges business merit.
 */
export function check_parts_saved_together(
  write: SituationWriteRequest,
  reads: CheckPartsSavedTogetherReads,
): CheckPartsSavedTogetherResult {
  const required = required_partner_fields_for_change_kind(write.change_kind);
  for (const field of required) {
    if (!partner_field_is_present(write.partners, field)) {
      return create_refused_write_result_with_rule_id(
        "parts_missing",
        "R46",
        `change_kind ${write.change_kind} requires partner field ${field}.`,
      );
    }
  }

  const waits = check_wait_parts(write, reads);
  if (waits !== null) {
    return waits;
  }

  for (const entry of write.numbers_first_recorded) {
    // R12: the parts check owns that each number entry has a source. An
    // unknown value is the shape check’s refuse, so only missing or empty is
    // answered here.
    if (
      entry.source === undefined ||
      (entry.source as string) === ""
    ) {
      return create_refused_write_result_with_rule_id(
        "number_source_missing",
        "R12",
        `The number ${entry.number_kind}:${entry.number} is recorded with no source; every number entry names where it came from.`,
      );
    }
  }

  const links = check_link_rows(write);
  if (links !== null) {
    return links;
  }

  const opened_for = (reads.check_the_opened_for ??
    check_opened_for_without_the_register)(write, reads);
  if (opened_for !== null) {
    return opened_for;
  }

  const asking = write.partners[PARTNER_OPENED_FOR_SITUATION_ID];
  if (
    typeof asking === "string" &&
    asking.length > 0 &&
    !reads.situation_is_listed_in_the_register(asking)
  ) {
    return opened_for_situation_unknown(asking);
  }
  return { ok: true };
}

function opened_for_situation_unknown(
  asking: string,
): RefusedOrFaultWriteResult {
  return create_refused_write_result_with_rule_id(
    "opened_for_situation_unknown",
    "R46",
    `The asking situation ${asking} is not listed in this shop’s register.`,
  );
}

function check_opened_for_request_id_with(
  request_id: string,
  reads: CheckPartsSavedTogetherReads,
): boolean {
  const matches =
    reads.opened_for_request_id_matches_its_shape ??
    ((id: string) => OPENED_FOR_REQUEST_ID_PATTERN.test(id));
  return matches(request_id);
}

function check_wait_parts(
  write: SituationWriteRequest,
  reads: CheckPartsSavedTogetherReads,
): RefusedOrFaultWriteResult | null {
  const open_wait_ids = new Set(reads.open_wait_ids_for_this_situation());

  const adds = write.partners[PARTNER_WAIT_ADD_SET];
  if (Array.isArray(adds)) {
    for (const entry of adds) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        return create_refused_write_result_with_rule_id(
          "parts_missing",
          "R50",
          `A wait add on ${write.situation_id} must be an object naming wait_id, what it waits on and what ends it.`,
        );
      }
      const add = entry as Record<string, unknown>;
      if (
        typeof add.wait_id !== "string" ||
        add.wait_id.length === 0 ||
        typeof add.what_it_waits_on !== "string" ||
        add.what_it_waits_on.length === 0 ||
        typeof add.what_ends_it !== "string" ||
        add.what_ends_it.length === 0
      ) {
        return create_refused_write_result_with_rule_id(
          "parts_missing",
          "R50",
          `A wait add on ${write.situation_id} is missing its id, its description or its end condition.`,
        );
      }
      if (open_wait_ids.has(add.wait_id)) {
        return create_refused_write_result_with_rule_id(
          "wait_id_reused",
          "R50",
          `The wait add reuses the id ${add.wait_id}, which is already open on ${write.situation_id}; a wait is never silently replaced.`,
        );
      }
    }
  }

  const cancels = write.partners[PARTNER_WAIT_CANCEL_SET];
  if (Array.isArray(cancels)) {
    for (const wait_id of cancels) {
      if (typeof wait_id !== "string" || wait_id.length === 0) {
        return create_refused_write_result_with_rule_id(
          "parts_missing",
          "R50",
          `A wait cancel on ${write.situation_id} must name a non-empty wait id.`,
        );
      }
      if (!open_wait_ids.has(wait_id)) {
        return create_refused_write_result_with_rule_id(
          "wait_unknown",
          "R50",
          `The wait ${wait_id} to cancel is not open on ${write.situation_id}.`,
        );
      }
    }
  }
  return null;
}

/** Link rows a save carries in its partners must name a known reason (R9). */
function check_link_rows(
  write: SituationWriteRequest,
): RefusedOrFaultWriteResult | null {
  const rows = write.partners.link_rows;
  if (!Array.isArray(rows)) {
    return null;
  }
  for (const entry of rows) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      return create_refused_write_result_with_rule_id(
        "parts_missing",
        "R46",
        `A link row on ${write.situation_id} must be an object.`,
      );
    }
    const reason = (entry as Record<string, unknown>).reason;
    if (typeof reason !== "string" || !link_reason_is_known(reason)) {
      return create_refused_write_result_with_rule_id(
        "link_reason_unknown",
        "R9",
        `The link reason ${String(reason)} is not one of the known reasons.`,
      );
    }
  }
  return null;
}

/**
 * R46 / R19: an opened-for write names a question, what may be shown, a
 * deadline, the asking situation and a request id. It must not name itself as
 * the asking situation, and the request id must match its locked shape. The
 * register listing of the asking situation is read by the caller.
 */
function check_opened_for_without_the_register(
  write: SituationWriteRequest,
  reads: CheckPartsSavedTogetherReads,
): RefusedOrFaultWriteResult | null {
  const carries_opened_for = OPENED_FOR_PARTNER_FIELDS.some(
    (field) => field in write.partners,
  );
  const is_an_opened_for_situation = write.situation_id.startsWith("of:");
  // A later version repeats the opened-for or leaves it out; leaving it out
  // is not a change and is not refused (R46).
  if (write.built_on_version > 0 && !carries_opened_for) {
    return null;
  }
  if (!carries_opened_for && !is_an_opened_for_situation) {
    return null;
  }

  const asking = write.partners[PARTNER_OPENED_FOR_SITUATION_ID];
  const request_id = write.partners[PARTNER_OPENED_FOR_REQUEST_ID];
  if (typeof asking !== "string" || asking.length === 0) {
    return create_refused_write_result_with_rule_id(
      "parts_missing",
      "R46",
      `An opened-for write on ${write.situation_id} must name the asking situation.`,
    );
  }
  if (typeof request_id !== "string" || request_id.length === 0) {
    return create_refused_write_result_with_rule_id(
      "parts_missing",
      "R46",
      `An opened-for write on ${write.situation_id} must name its request id.`,
    );
  }
  const reason = write.partners[PARTNER_OPENED_FOR_REASON];
  const reason_refusal = (
    reads.check_the_opened_for_reason ?? check_the_opened_for_reason
  )(typeof reason === "string" ? reason : undefined);
  if (reason_refusal !== null) {
    return reason_refusal;
  }
  for (const field of [PARTNER_OPENED_FOR_QUESTION, PARTNER_OPENED_FOR_DEADLINE]) {
    if (!partner_field_is_present(write.partners, field)) {
      return create_refused_write_result_with_rule_id(
        "parts_missing",
        "R46",
        `An opened-for write on ${write.situation_id} is missing ${field}.`,
      );
    }
  }
  if (asking === write.situation_id) {
    return create_refused_write_result_with_rule_id(
      "opened_for_itself",
      "R46",
      `The opened-for write on ${write.situation_id} names its own situation as the asking one.`,
    );
  }
  if (!check_opened_for_request_id_with(request_id, reads)) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R19",
      `The request id ${request_id} does not match its locked shape; it is 1 to 64 letters, digits, dots, dashes or underscores.`,
    );
  }
  if (
    is_an_opened_for_situation &&
    write.situation_id !== `of:${asking}:${request_id}`
  ) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R19",
      `The opened-for situation id ${write.situation_id} must be of:<asking situation>:<request id>, which is of:${asking}:${request_id}.`,
    );
  }
  // R46: the opened-for is fixed at version 1. A later version repeats it
  // exactly or leaves it out; another refuses.
  if (write.built_on_version > 0) {
    const stored = reads.stored_opened_for?.();
    const matches =
      reads.opened_for_matches_the_stored_one ??
      opened_for_repeats_the_stored_one;
    if (!matches(write.partners, stored)) {
      return create_refused_write_result_with_rule_id(
        "opened_for_mismatch",
        "R46",
        `The opened-for write on ${write.situation_id} names another opened-for than the one this situation was opened with.`,
      );
    }
  }
  return null;
}

/**
 * Whether a later write's opened-for fields repeat the stored ones exactly:
 * the same reason, asking situation, request id, question and deadline.
 */
export function opened_for_repeats_the_stored_one(
  carried: Record<string, unknown>,
  stored: StoredOpenedFor | undefined,
): boolean {
  if (stored === undefined) {
    return false;
  }
  return OPENED_FOR_PARTNER_FIELDS.every((field) => {
    const value = carried[field];
    return (
      typeof value === "string" &&
      value === stored[field as keyof StoredOpenedFor]
    );
  });
}
