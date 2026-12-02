import {
  BLOOM_TEST_BUSINESS_ID,
  type BloomTestBusinessId,
} from "./bloom_test_business_identity";

/** One call's business context for Bloom (TS3). */
export type BloomTestBusinessContext = {
  which_test_business_this_call_is_for: BloomTestBusinessId;
};

export function create_bloom_test_business_context(): BloomTestBusinessContext {
  return { which_test_business_this_call_is_for: BLOOM_TEST_BUSINESS_ID };
}