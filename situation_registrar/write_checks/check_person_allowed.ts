import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { TipSnapshot } from "../situation_store/tip_snapshot";

export type CheckPersonAllowedResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse a body that names a different person than the situation belongs to.
 *
 * R52: the person is set on the first version or on the accept that assigns
 * an unassigned situation, and never changes in this Spec. No person in the
 * body passes; a tip with no person passes (this write sets it); an equal
 * value passes; anything else refuses person_mismatch.
 */
export function check_person_allowed(
  write: SituationWriteRequest,
  tip: TipSnapshot,
): CheckPersonAllowedResult {
  if (write.belongs_to_person_id === undefined) {
    return { ok: true };
  }
  if (tip.belongs_to_person_id === undefined || tip.belongs_to_person_id.length === 0) {
    return { ok: true };
  }
  if (tip.belongs_to_person_id === write.belongs_to_person_id) {
    return { ok: true };
  }
  return create_refused_write_result_with_rule_id(
    "person_mismatch",
    "R52",
    `The write names person ${write.belongs_to_person_id}, but situation ${write.situation_id} belongs to ${tip.belongs_to_person_id}; its person never changes in this Spec.`,
  );
}
