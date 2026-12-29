import {
  create_pending_notice_uniqueness_key,
  type PendingNoticeUniquenessKey,
} from "./pending_notice_uniqueness_contract";

/**
 * One sticky-note row on the situation store: who still must hear this version,
 * or which freshness destination must still be written.
 *
 * An owed-arrival row (withdrawn or return) carries from_situation_id, the
 * situation the arrival came from; every other row leaves it out. The last
 * try’s time and failure reason and the next-try time are kept on the row
 * beside attempt_count (R80, R104).
 */
export type PendingNoticeRow = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  /** Present exactly on owed-arrival rows: the situation the arrival came from. */
  from_situation_id?: string;
  delivered: boolean;
  /** Every try, failed ones included (R80). */
  attempt_count: number;
  /** When the last try ran, kept after a failed try (R104). */
  last_try_time?: string;
  /** Why the last try failed, kept after a failed try (R104). */
  last_failure_reason?: string;
  /** When the next try is due; kept in the row (R80, R104). */
  next_delivery_try_time?: string;
};

function optional_text(
  value: string | undefined,
  what: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`Pending notice row ${what} must be text when it is given.`);
  }
  return value.length > 0 ? value : undefined;
}

export function create_pending_notice_row(
  fields: PendingNoticeRow,
): PendingNoticeRow {
  create_pending_notice_uniqueness_key({
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
    from_situation_id: fields.from_situation_id,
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
  const from_situation_id = optional_text(
    fields.from_situation_id,
    "from_situation_id",
  );
  const last_try_time = optional_text(fields.last_try_time, "last_try_time");
  const last_failure_reason = optional_text(
    fields.last_failure_reason,
    "last_failure_reason",
  );
  const next_delivery_try_time = optional_text(
    fields.next_delivery_try_time,
    "next_delivery_try_time",
  );
  return {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
    ...(from_situation_id !== undefined ? { from_situation_id } : {}),
    delivered: fields.delivered,
    attempt_count: fields.attempt_count,
    ...(last_try_time !== undefined ? { last_try_time } : {}),
    ...(last_failure_reason !== undefined ? { last_failure_reason } : {}),
    ...(next_delivery_try_time !== undefined ? { next_delivery_try_time } : {}),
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
    from_situation_id: row.from_situation_id,
  });
}
