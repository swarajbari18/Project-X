import {
  create_already_saved_write_result,
  create_refused_write_result_with_rule_id,
  type AlreadySavedWriteResult,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import {
  the_content_of_a_write,
} from "../shapes/version_row_contract";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { TipSnapshot } from "../situation_store/tip_snapshot";

export type CheckIdempotencyReplayResult =
  | { ok: true; continue_pipeline: true }
  | { ok: true; outcome: "finish_owed_writes_first"; version_number: number }
  | AlreadySavedWriteResult
  | RefusedOrFaultWriteResult;

/**
 * After tip: a finished same idempotency_key → success with existing version.
 * A key saved with owed writes unfinished → hand off to finish them; nothing
 * is appended. Miss means continue the check pipeline.
 */
export function check_idempotency_replay(
  write: SituationWriteRequest,
  tip: TipSnapshot,
): CheckIdempotencyReplayResult {
  const existing = tip.idempotency_keys_recent[write.idempotency_key];
  const unfinished = tip.unfinished_owed_writes_by_key?.[write.idempotency_key];
  if (typeof unfinished === "number") {
    return { ok: true, outcome: "finish_owed_writes_first", version_number: unfinished };
  }
  if (typeof existing === "number") {
    // R44: the same key must carry the same content. A different write with a
    // used key is not a retry.
    const content_it_was_saved_with = tip.content_of_recent_keys?.[write.idempotency_key];
    if (
      content_it_was_saved_with !== undefined &&
      content_it_was_saved_with !== the_content_of_a_write({
        shape_version: write.shape_version,
        written_by: write.written_by,
        change_kind: write.change_kind,
        belongs_to_person_id: write.belongs_to_person_id ?? "",
        caused_by: write.caused_by,
        numbers_first_recorded: write.numbers_first_recorded,
        why: write.why,
        partners: write.partners,
        payload: write.payload,
      })
    ) {
      return create_refused_write_result_with_rule_id(
        "idempotency_key_reused_with_different_content",
        "R44",
        `The idempotency key ${write.idempotency_key} was already used for a different write; one key is one intent.`,
      );
    }
    return create_already_saved_write_result(existing);
  }
  return { ok: true, continue_pipeline: true };
}
