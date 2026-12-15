import {
  create_already_saved_write_result,
  type AlreadySavedWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { TipSnapshot } from "../situation_store/tip_snapshot";

export type CheckIdempotencyReplayResult =
  | { ok: true; continue_pipeline: true }
  | AlreadySavedWriteResult;

/**
 * After tip: completed same idempotency_key → success with existing version.
 * Miss means continue the check pipeline.
 */
export function check_idempotency_replay(
  write: SituationWriteRequest,
  tip: TipSnapshot,
): CheckIdempotencyReplayResult {
  const existing = tip.idempotency_keys_recent[write.idempotency_key];
  if (typeof existing === "number") {
    return create_already_saved_write_result(existing);
  }
  return { ok: true, continue_pipeline: true };
}
