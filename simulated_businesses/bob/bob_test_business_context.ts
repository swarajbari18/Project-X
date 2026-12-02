import {
  BOB_TEST_BUSINESS_ID,
  type BobTestBusinessId,
} from "./bob_test_business_identity";

/** One call's business context for Bob (TS3). */
export type BobTestBusinessContext = {
  which_test_business_this_call_is_for: BobTestBusinessId;
};

export function create_bob_test_business_context(): BobTestBusinessContext {
  return { which_test_business_this_call_is_for: BOB_TEST_BUSINESS_ID };
}