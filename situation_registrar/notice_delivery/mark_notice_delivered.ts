import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_sqlite";
import type { ProductReviewRecorder } from "../review_evidence/product_review_recorder";

export type MarkNoticeDeliveredInput = {
  situation_store: SituationStoreForSaveDoor;
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  /**
   * The situation the notice came from, present on an owed-arrival row: the
   * row is identified by all five parts (R85), absent being the empty string.
   */
  from_situation_id?: string;
  review?: ProductReviewRecorder;
};

export type MarkNoticeDeliveredResult =
  | { ok: true; already_marked: boolean }
  | { ok: false; reason: "pending_row_missing" };

/**
 * Record that this pending notice row is done so retries stop.
 * Marks after successful deliver; if the hearer already applied, mark too
 * (second copy harmless). The row is the one the five-part key names (R85).
 * Does not delete version history or deliver again.
 */
export function mark_notice_delivered(
  input: MarkNoticeDeliveredInput,
): MarkNoticeDeliveredResult {
  const result = input.situation_store.mark_pending_notice_delivered({
    situation_id: input.situation_id,
    version_number: input.version_number,
    hearer: input.hearer,
    notice_kind: input.notice_kind,
    from_situation_id: input.from_situation_id ?? "",
  });
  if (!result.ok) {
    return { ok: false, reason: "pending_row_missing" };
  }
  input.review?.record_builder_change("notice_marked_delivered");
  // R89 / :1105: the delivered notice point carries the stored attempt count
  // and the last-try fields when the row has them.
  const stored_row = input.situation_store
    .list_pending_notice_rows(input.situation_id)
    .find(
      (row) =>
        row.version_number === input.version_number &&
        row.hearer === input.hearer &&
        row.notice_kind === input.notice_kind &&
        (row.from_situation_id ?? "") === (input.from_situation_id ?? ""),
    );
  input.review?.record_level_a({
    kind: "A-notice",
    situation_id: input.situation_id,
    version_number: input.version_number,
    hearer: input.hearer,
    notice_kind: input.notice_kind,
    status: "delivered",
    ...(stored_row !== undefined
      ? {
          attempt_count: stored_row.attempt_count,
          ...(stored_row.last_try_time !== undefined &&
          stored_row.last_try_time.length > 0
            ? { last_try_time: stored_row.last_try_time }
            : {}),
          ...(stored_row.last_failure_reason !== undefined &&
          stored_row.last_failure_reason.length > 0
            ? { last_failure_reason: stored_row.last_failure_reason }
            : {}),
          ...(stored_row.next_delivery_try_time !== undefined &&
          stored_row.next_delivery_try_time.length > 0
            ? { next_delivery_try_time: stored_row.next_delivery_try_time }
            : {}),
        }
      : {}),
  });
  return { ok: true, already_marked: result.already_marked };
}
