import type { SituationWriteRequest } from "./situation_write_request";

/**
 * Return-value shape for a refused or soft-faulted situation write.
 * Display strings stay open; reason_kind is the contract.
 */
export const LOCKED_WRITE_REASON_KINDS = [
  "shape_wrong",
  "unknown_shape_version",
  "author_not_allowed",
  "parts_missing",
  "state_move_not_allowed",
  "built_on_old_version",
  "base_version_missing",
  "store_unavailable",
  "already_saved",
  "idempotency_key_reused_with_different_content",
  "wait_unknown",
  "wait_id_reused",
  "person_mismatch",
  "object_name_is_not_this_shops",
  "id_shape_wrong",
  "private_door_settings_missing",
  "opened_for_situation_unknown",
  "opened_for_itself",
  "opened_for_mismatch",
  "send_budget_spent",
  "number_source_missing",
  "link_reason_unknown",
  "look_not_allowed",
  "stopped",
] as const;

export type WriteReasonKind = (typeof LOCKED_WRITE_REASON_KINDS)[number];

export type RefusedOrFaultWriteResult = {
  ok: false;
  outcome: "refused" | "fault";
  reason_kind: WriteReasonKind;
  /** The numbered rule this answer follows, when the site knows it. */
  rule_id?: string;
  detail?: string;
};

export type AlreadySavedWriteResult = {
  ok: true;
  outcome: "already_saved";
  version_number: number;
  reason_kind?: "already_saved";
};

export type CheckedWriteReadyForSave = {
  ok: true;
  outcome: "ready_for_save";
  write: SituationWriteRequest;
};

/** A key saved but unfinished: the outer door finishes its owed writes first. */
export type FinishOwedWritesFirst = {
  ok: true;
  outcome: "finish_owed_writes_first";
  version_number: number;
};

export type WriteChecksResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | CheckedWriteReadyForSave
  | FinishOwedWritesFirst;

export function create_refused_write_result(
  reason_kind: WriteReasonKind,
  detail?: string,
): RefusedOrFaultWriteResult {
  const result: RefusedOrFaultWriteResult = {
    ok: false,
    outcome: "refused",
    reason_kind,
  };
  if (detail !== undefined) {
    result.detail = detail;
  }
  return result;
}

/**
 * A refusal that carries the numbered rule it follows. The Spec requires a
 * rule id at every refusal site it builds; this door names it explicitly.
 */
export function create_refused_write_result_with_rule_id(
  reason_kind: WriteReasonKind,
  rule_id: string,
  detail?: string,
): RefusedOrFaultWriteResult {
  const result: RefusedOrFaultWriteResult = {
    ok: false,
    outcome: "refused",
    reason_kind,
    rule_id,
  };
  if (detail !== undefined) {
    result.detail = detail;
  }
  return result;
}

export function create_fault_write_result(
  reason_kind: WriteReasonKind,
  detail?: string,
): RefusedOrFaultWriteResult {
  const result: RefusedOrFaultWriteResult = {
    ok: false,
    outcome: "fault",
    reason_kind,
  };
  if (detail !== undefined) {
    result.detail = detail;
  }
  return result;
}

/** A fault that also carries the numbered rule it follows. */
export function create_fault_write_result_with_rule_id(
  reason_kind: WriteReasonKind,
  rule_id: string,
  detail?: string,
): RefusedOrFaultWriteResult {
  const result: RefusedOrFaultWriteResult = {
    ok: false,
    outcome: "fault",
    reason_kind,
    rule_id,
  };
  if (detail !== undefined) {
    result.detail = detail;
  }
  return result;
}

export function create_already_saved_write_result(
  version_number: number,
): AlreadySavedWriteResult {
  return {
    ok: true,
    outcome: "already_saved",
    version_number,
    reason_kind: "already_saved",
  };
}

export function reason_kind_is_from_locked_set(
  value: unknown,
): value is WriteReasonKind {
  return (
    typeof value === "string" &&
    (LOCKED_WRITE_REASON_KINDS as readonly string[]).includes(value)
  );
}
