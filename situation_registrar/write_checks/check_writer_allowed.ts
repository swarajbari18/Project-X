import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest, WrittenByPart } from "../shapes/situation_write_request";
import { author_is_allowed_for_change_kind } from "./author_change_kind_allow_table";

export type CheckWriterAllowedResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when this author may not make this kind of change.
 * Fixed table lookup only — not message meaning or business merit.
 *
 * R34: the body’s written_by must be the author the private door settings
 * name. The settings’ author is the one the allow table is looked up with;
 * a body that claims another author refuses author_not_allowed.
 */
export function check_writer_allowed(
  write: SituationWriteRequest,
  author_from_settings: WrittenByPart,
): CheckWriterAllowedResult {
  if (write.written_by !== author_from_settings) {
    return create_refused_write_result_with_rule_id(
      "author_not_allowed",
      "R34",
      `The write claims author ${write.written_by}, but the private door settings name ${author_from_settings}; the body never decides the author.`,
    );
  }
  if (
    !author_is_allowed_for_change_kind(author_from_settings, write.change_kind)
  ) {
    return create_refused_write_result_with_rule_id(
      "author_not_allowed",
      "R45",
      `${author_from_settings} may not write change_kind ${write.change_kind}.`,
    );
  }
  // R51: only the conversation manager writes version 1. Its state is the
  // state check's job (R47); this check decides the author alone.
  if (write.built_on_version === 0 && author_from_settings !== "conversation_manager") {
    return create_refused_write_result_with_rule_id(
      "author_not_allowed",
      "R51",
      `Only the conversation manager writes version 1; ${author_from_settings} may not.`,
    );
  }
  return { ok: true };
}
