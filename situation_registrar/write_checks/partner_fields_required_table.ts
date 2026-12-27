/**
 * Change kind → required partner fields (examples locked; full map remains OI3).
 */
const REQUIRED_PARTNERS_BY_CHANGE_KIND: Record<string, string[]> = {
  completed: ["outcome"],
  work_item: ["owner"],
  handoff: ["new_owner"],
  reply_with_wait_cancel: ["wait_cancel_set"],
  step_started_unknown: ["wait_the_tool_declared"],
  answered_from_holds: ["what_was_told_mark"],
};

export function required_partner_fields_for_change_kind(
  change_kind: string,
): string[] {
  return REQUIRED_PARTNERS_BY_CHANGE_KIND[change_kind] ?? [];
}

export function partner_field_is_present(
  partners: Record<string, unknown>,
  field: string,
): boolean {
  if (!(field in partners)) {
    return false;
  }
  const value = partners[field];
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string" && value.length === 0) {
    return false;
  }
  if (Array.isArray(value) && value.length === 0) {
    return false;
  }
  return true;
}
