import { BLOOM_TEST_BUSINESS_ID } from "../bloom/bloom_test_business_identity";
import {
  bloom_storage_has_record_id,
  read_record_from_bloom_storage,
} from "../bloom/bloom_test_business_storage";
import { BOB_TEST_BUSINESS_ID } from "../bob/bob_test_business_identity";
import {
  bob_storage_has_record_id,
  read_record_from_bob_storage,
} from "../bob/bob_test_business_storage";
import {
  RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS,
  type TestBusinessContext,
  type TestBusinessRecordReadResult,
} from "./types_for_test_business_read_and_write_outcomes";

function refuse_because_record_belongs_to_other_test_business(
  action: "read" | "write",
): TestBusinessRecordReadResult {
  return {
    outcome: "refused",
    rule_id_or_plan_rule_name: RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS,
    refusal_message_in_product_words:
      action === "read"
        ? "This call cannot read a record that belongs to another simulated test business."
        : "This call cannot write into another simulated test business's store.",
  };
}

export function read_record_using_one_test_business_context(
  context: TestBusinessContext,
  record_id: string,
): TestBusinessRecordReadResult {
  const which = context.which_test_business_this_call_is_for;

  if (which === BLOOM_TEST_BUSINESS_ID) {
    const own = read_record_from_bloom_storage(record_id);
    if (own) {
      return {
        outcome: "ok",
        record_id: own.record_id,
        payload_json: own.payload_json,
      };
    }
    if (bob_storage_has_record_id(record_id)) {
      return refuse_because_record_belongs_to_other_test_business("read");
    }
    return { outcome: "not_found", record_id };
  }

  if (which === BOB_TEST_BUSINESS_ID) {
    const own = read_record_from_bob_storage(record_id);
    if (own) {
      return {
        outcome: "ok",
        record_id: own.record_id,
        payload_json: own.payload_json,
      };
    }
    if (bloom_storage_has_record_id(record_id)) {
      return refuse_because_record_belongs_to_other_test_business("read");
    }
    return { outcome: "not_found", record_id };
  }

  return refuse_because_record_belongs_to_other_test_business("read");
}

export function refused_read_result_leaks_other_shops_payload(
  result: TestBusinessRecordReadResult,
  payload_marker_from_other_shop: string,
): boolean {
  if (result.outcome !== "ok") {
    return false;
  }
  return result.payload_json.includes(payload_marker_from_other_shop);
}