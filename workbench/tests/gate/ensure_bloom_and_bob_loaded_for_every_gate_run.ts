import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";

/** Every gate run must load Bloom and Bob (TS1). */
export function ensure_bloom_and_bob_loaded_for_every_gate_run(): void {
  const loaded = load_fresh_bloom_and_bob_for_gate_and_stories();
  if (loaded.bloom_context.which_test_business_this_call_is_for !== "bloom") {
    throw new Error(
      "Every gate run must load Bloom: bloom_context.which_test_business_this_call_is_for must be bloom.",
    );
  }
  if (loaded.bob_context.which_test_business_this_call_is_for !== "bob") {
    throw new Error(
      "Every gate run must load Bob: bob_context.which_test_business_this_call_is_for must be bob.",
    );
  }
}