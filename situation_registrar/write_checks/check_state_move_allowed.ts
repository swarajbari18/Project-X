import {
  create_refused_write_result_with_rule_id,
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
    // No state change in this write. A completed situation stays completed:
    // the tip’s state is kept, never replaced by a running default.
    return { ok: true };
  }
  if (
    !state_move_is_allowed({
      tip_where_the_work_stands: tip.where_the_work_stands,
      proposed_where_the_work_stands: write.where_the_work_stands_after,
      written_by: write.written_by,
      carries_the_reopened_mark: write.change_kind === "reopened",
      built_on_version: write.built_on_version,
    })
  ) {
    return create_refused_write_result_with_rule_id(
      "state_move_not_allowed",
      "R47",
      `${write.written_by} may not move where_the_work_stands from ${String(tip.where_the_work_stands)} to ${write.where_the_work_stands_after}.`,
    );
  }
  return { ok: true };
}
