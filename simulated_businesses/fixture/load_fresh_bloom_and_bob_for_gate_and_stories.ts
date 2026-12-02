/**
 * Single fixture entry for gate, stories, and component tests: fresh Bloom and Bob.
 */
import { create_bloom_test_business_context } from "../bloom/bloom_test_business_context";
import { reset_bloom_test_business_storage_for_gate } from "../bloom/bloom_test_business_storage";
import { create_bob_test_business_context } from "../bob/bob_test_business_context";
import { reset_bob_test_business_storage_for_gate } from "../bob/bob_test_business_storage";
import type { TestBusinessContext } from "./types_for_test_business_read_and_write_outcomes";

export type LoadedBloomAndBobForGateOrStory = {
  bloom_context: TestBusinessContext;
  bob_context: TestBusinessContext;
};

export function load_fresh_bloom_and_bob_for_gate_and_stories(): LoadedBloomAndBobForGateOrStory {
  reset_bloom_test_business_storage_for_gate();
  reset_bob_test_business_storage_for_gate();
  return {
    bloom_context: create_bloom_test_business_context(),
    bob_context: create_bob_test_business_context(),
  };
}

export function create_bloom_test_business_context_only(): TestBusinessContext {
  return create_bloom_test_business_context();
}

export function create_bob_test_business_context_only(): TestBusinessContext {
  return create_bob_test_business_context();
}