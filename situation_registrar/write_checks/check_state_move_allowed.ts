import {
  create_refused_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { TipSnapshot } from "../situation_store/tip_snapshot";
import { state_move_is_allowed } from "./where_the_work_stands_move_table";

export type CheckStateMoveAllowedResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when the move of where_the_work_stands is not allowed.
 * Tip × proposed table lookup — not merit judgment.
 */
export function check_state_move_allowed(
  write: SituationWriteRequest,
  tip: TipSnapshot,
): CheckStateMoveAllowedResult {
  if (write.where_the_work_stands_after === undefined) {
    return { ok: true };
  }
  if (
    !state_move_is_allowed({
      tip_where_the_work_stands: tip.where_the_work_stands,
      proposed_where_the_work_stands: write.where_the_work_stands_after,
      written_by: write.written_by,
    })
  ) {
    return create_refused_write_result(
      "state_move_not_allowed",
      `${write.written_by} may not move where_the_work_stands to ${write.where_the_work_stands_after}.`,
    );
  }
  return { ok: true };
}
