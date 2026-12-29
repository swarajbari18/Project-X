/**
 * The old refusal helper at HEAD, kept as a test fixture: it produces a
 * refusal without a rule id. It is the old code the law names as a broken
 * version for EX-R89 (“the old refusal carries no rule id”). It is test code;
 * no product file imports it.
 */

export type RefusalWithoutRuleIdAtHEAD = {
  ok: false;
  outcome: "refused";
  reason_kind: string;
  detail?: string;
};

export function create_refused_write_result_at_HEAD(
  reason_kind: string,
  detail?: string,
): RefusalWithoutRuleIdAtHEAD {
  const result: RefusalWithoutRuleIdAtHEAD = {
    ok: false,
    outcome: "refused",
    reason_kind,
  };
  if (detail !== undefined) result.detail = detail;
  return result;
}
