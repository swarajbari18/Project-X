import { BLOOM_TEST_BUSINESS_ID } from "../bloom/bloom_test_business_identity";
import { write_record_in_bloom_storage } from "../bloom/bloom_test_business_storage";
import { BOB_TEST_BUSINESS_ID } from "../bob/bob_test_business_identity";
import { write_record_in_bob_storage } from "../bob/bob_test_business_storage";
import {
  RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS,
  type TestBusinessContext,
  type TestBusinessRefusedOutcome,
} from "./types_for_test_business_read_and_write_outcomes";

export type TestBusinessRecordWriteResult =
  | { outcome: "ok"; record_id: string }
  | TestBusinessRefusedOutcome;

export function write_record_using_one_test_business_context(
  context: TestBusinessContext,
  record_id: string,
  payload_json: string,
): TestBusinessRecordWriteResult {
  const which = context.which_test_business_this_call_is_for;

  if (which === BLOOM_TEST_BUSINESS_ID) {
    write_record_in_bloom_storage(record_id, payload_json);
    return { outcome: "ok", record_id };
  }

  if (which === BOB_TEST_BUSINESS_ID) {
    write_record_in_bob_storage(record_id, payload_json);
    return { outcome: "ok", record_id };
  }

  return {
    outcome: "refused",
    rule_id_or_plan_rule_name: RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS,
    refusal_message_in_product_words:
      "This call cannot write into another simulated test business's store.",
  };
}