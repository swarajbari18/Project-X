import { record_semantic_dev_log_line } from "./dev_log_runtime/record_semantic_dev_log_line";

export function log_field_changed_on_situation(
  field_name_in_product_words: string,
  value_before: unknown,
  value_after: unknown,
  where: string,
): void {
  record_semantic_dev_log_line(
    "changed",
    {
      field_name_in_product_words,
      value_before,
      value_after,
    },
    where,
  );
}

export function log_rule_refused_for_request(
  rule_id_or_plan_rule_name: string,
  refusal_message_in_product_words: string,
  where: string,
): void {
  record_semantic_dev_log_line(
    "refused",
    {
      rule_id_or_plan_rule_name,
      refusal_message_in_product_words,
      outcome: "refused",
    },
    where,
  );
}

export function log_component_crossing_between_parts(
  from_part: string,
  to_part: string,
  where: string,
): void {
  record_semantic_dev_log_line(
    "component_crossing",
    { from_part, to_part },
    where,
  );
}