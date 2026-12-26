import type { SituationWriteRequest } from "./situation_write_request";

/**
 * Return-value shape for a refused or soft-faulted situation write.
 * Display strings stay open; reason_kind is the contract.
 */
export const LOCKED_WRITE_REASON_KINDS = [
  "shape_wrong",
  "author_not_allowed",
  "parts_missing",
  "state_move_not_allowed",
  "built_on_old_version",
  "base_version_missing",
  "unknown_shape_version",
  "store_unavailable",
  "already_saved",
] as const;

export type WriteReasonKind = (typeof LOCKED_WRITE_REASON_KINDS)[number];

export type RefusedOrFaultWriteResult = {
  ok: false;
  outcome: "refused" | "fault";
  reason_kind: WriteReasonKind;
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

export type WriteChecksResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | CheckedWriteReadyForSave;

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
