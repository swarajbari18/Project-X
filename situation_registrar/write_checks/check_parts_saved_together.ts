import {
  create_refused_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import {
  partner_field_is_present,
  required_partner_fields_for_change_kind,
} from "./partner_fields_required_table";

export type CheckPartsSavedTogetherResult =
  | { ok: true }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when a required partner field for this change kind is missing.
 * Does not infer which wait a reply cancels, and does not refuse solely
 * because a reply failed to cancel a wait in business terms.
 */
export function check_parts_saved_together(
  write: SituationWriteRequest,
): CheckPartsSavedTogetherResult {
  const required = required_partner_fields_for_change_kind(write.change_kind);
  for (const field of required) {
    if (!partner_field_is_present(write.partners, field)) {
      return create_refused_write_result(
        "parts_missing",
        `change_kind ${write.change_kind} requires partner field ${field}.`,
      );
    }
  }
  return { ok: true };
}
