import type { BloomTestBusinessId } from "../bloom/bloom_test_business_identity";
import type { BobTestBusinessId } from "../bob/bob_test_business_identity";

/** One simulated shop per call — Bloom or Bob, never both at once. */
export type TestBusinessContext = {
  which_test_business_this_call_is_for: BloomTestBusinessId | BobTestBusinessId;
};

export const RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS =
  "forbidden_read_or_write_across_simulated_businesses" as const;

/** Dev-log style refusal payload (plan field names; values in product words). */
export type TestBusinessRefusedOutcome = {
  outcome: "refused";
  rule_id_or_plan_rule_name: typeof RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS;
  refusal_message_in_product_words: string;
};

export type TestBusinessRecordReadOk = {
  outcome: "ok";
  record_id: string;
  payload_json: string;
};

export type TestBusinessRecordReadNotFound = {
  outcome: "not_found";
  record_id: string;
};

export type TestBusinessRecordReadResult =
  | TestBusinessRecordReadOk
  | TestBusinessRefusedOutcome
  | TestBusinessRecordReadNotFound;