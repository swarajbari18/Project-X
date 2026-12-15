import {
  create_pending_notice_uniqueness_key,
  type PendingNoticeUniquenessKey,
} from "./pending_notice_uniqueness_contract";

/**
 * One sticky-note row on the situation store: who still must hear this version,
 * or which freshness destination must still be written.
 */
export type PendingNoticeRow = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  delivered: boolean;
  attempt_count: number;
};

export function create_pending_notice_row(
  fields: PendingNoticeRow,
): PendingNoticeRow {
  create_pending_notice_uniqueness_key({
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
  });
  if (typeof fields.delivered !== "boolean") {
    throw new Error(
      "Pending notice row must say whether delivery has already succeeded.",
    );
  }
  if (
    typeof fields.attempt_count !== "number" ||
    !Number.isInteger(fields.attempt_count) ||
    fields.attempt_count < 0
  ) {
    throw new Error(
      "Pending notice row attempt_count must be a non-negative integer.",
    );
  }
  return {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
    delivered: fields.delivered,
    attempt_count: fields.attempt_count,
  };
}

export function pending_notice_row_uniqueness_key(
  row: PendingNoticeRow,
): PendingNoticeUniquenessKey {
  return create_pending_notice_uniqueness_key({
    situation_id: row.situation_id,
    version_number: row.version_number,
    hearer: row.hearer,
    notice_kind: row.notice_kind,
  });
}
