import { mint_time_ordered_unique_string } from "../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";

/** Mint one tier-1 recording key via the shared UUID v7 generator. */
export function mint_tier_1_recording_key(): string {
  return mint_time_ordered_unique_string();
}
