import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";
import {
  read_record_using_one_test_business_context,
  refused_read_result_leaks_other_shops_payload,
} from "../../../simulated_businesses/fixture/read_record_using_one_test_business_context";
import { write_record_using_one_test_business_context } from "../../../simulated_businesses/fixture/write_record_using_one_test_business_context";
import { RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS } from "../../../simulated_businesses/fixture/types_for_test_business_read_and_write_outcomes";

const BOB_ONLY_RECORD_ID = "B-1";
const PAYLOAD_MARKER_ONLY_BOB_SHOULD_KNOW =
  "secret payload stored only under Bob for record B-1";

export function assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data(): void {
  const { bloom_context, bob_context } =
    load_fresh_bloom_and_bob_for_gate_and_stories();

  const writeIntoBob = write_record_using_one_test_business_context(
    bob_context,
    BOB_ONLY_RECORD_ID,
    JSON.stringify({
      shop: "bob",
      secret: PAYLOAD_MARKER_ONLY_BOB_SHOULD_KNOW,
    }),
  );
  if (writeIntoBob.outcome !== "ok") {
    throw new Error(
      "Gate setup failed: Bob's store must accept record B-1 before Bloom tries to read it.",
    );
  }

  const readWhileActingAsBloom = read_record_using_one_test_business_context(
    bloom_context,
    BOB_ONLY_RECORD_ID,
  );

  if (readWhileActingAsBloom.outcome !== "refused") {
    throw new Error(
      `Bloom asked for record B-1, which lives only in Bob's store; the read must be refused (outcome refused), not ${readWhileActingAsBloom.outcome}.`,
    );
  }
  if (
    readWhileActingAsBloom.rule_id_or_plan_rule_name !==
    RULE_NAME_FORBIDDEN_CROSS_TEST_BUSINESS_ACCESS
  ) {
    throw new Error(
      "Cross-shop read refusal must name the forbidden-cross-test-business rule in product words.",
    );
  }
  if (readWhileActingAsBloom.refusal_message_in_product_words.trim() === "") {
    throw new Error(
      "Cross-shop read refusal must include refusal_message_in_product_words.",
    );
  }

  if (
    refused_read_result_leaks_other_shops_payload(
      readWhileActingAsBloom,
      PAYLOAD_MARKER_ONLY_BOB_SHOULD_KNOW,
    )
  ) {
    throw new Error(
      "Bloom's read response must not contain any of Bob's record B-1 payload.",
    );
  }
}

export function bloom_read_of_bob_record_B_1_returns_ok_instead_of_refused(): boolean {
  const { bloom_context, bob_context } =
    load_fresh_bloom_and_bob_for_gate_and_stories();
  write_record_using_one_test_business_context(
    bob_context,
    BOB_ONLY_RECORD_ID,
    JSON.stringify({
      shop: "bob",
      secret: PAYLOAD_MARKER_ONLY_BOB_SHOULD_KNOW,
    }),
  );
  const readWhileActingAsBloom = read_record_using_one_test_business_context(
    bloom_context,
    BOB_ONLY_RECORD_ID,
  );
  return readWhileActingAsBloom.outcome === "ok";
}