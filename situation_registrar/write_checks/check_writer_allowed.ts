import {
  create_refused_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import { author_is_allowed_for_change_kind } from "./author_change_kind_allow_table";

export type CheckWriterAllowedResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when this author may not make this kind of change.
 * Fixed table lookup only — not message meaning or business merit.
 */
export function check_writer_allowed(
  write: SituationWriteRequest,
): CheckWriterAllowedResult {
  if (
    !author_is_allowed_for_change_kind(write.written_by, write.change_kind)
  ) {
    return create_refused_write_result(
      "author_not_allowed",
      `${write.written_by} may not write change_kind ${write.change_kind}.`,
    );
  }
  return { ok: true };
}
