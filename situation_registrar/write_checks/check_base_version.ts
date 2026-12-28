import {
  create_refused_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { TipSnapshot } from "../situation_store/tip_snapshot";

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
    return create_refused_write_result(
      "built_on_old_version",
      `Write built on version ${write.built_on_version} but tip newest is ${newest}.`,
    );
  }
  if (write.built_on_version > newest) {
    return create_refused_write_result(
      "base_version_missing",
      `Write built on version ${write.built_on_version} which does not exist; tip newest is ${newest}.`,
    );
  }
  return { ok: true };
}
