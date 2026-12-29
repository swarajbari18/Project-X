import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "../shapes/shapes_door";
import type { SituationWriteRequest } from "../shapes/shapes_door";
import type { TipSnapshot } from "../situation_store/situation_store_sqlite";

export type CheckBaseVersionResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when built_on is older than tip newest, or the base does not exist.
 */
export function check_base_version(
  write: SituationWriteRequest,
  tip: TipSnapshot,
): CheckBaseVersionResult {
  const newest = tip.newest_version;
  if (write.built_on_version < newest) {
    return create_refused_write_result_with_rule_id(
      "built_on_old_version",
      "R48",
      `Write built on version ${write.built_on_version} but tip newest is ${newest}.`,
    );
  }
  if (write.built_on_version > newest) {
    return create_refused_write_result_with_rule_id(
      "base_version_missing",
      "R48",
      `Write built on version ${write.built_on_version} which does not exist; tip newest is ${newest}.`,
    );
  }
  return { ok: true };
}
