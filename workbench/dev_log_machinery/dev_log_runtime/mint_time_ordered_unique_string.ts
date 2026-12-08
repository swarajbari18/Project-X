import { v7 as uuidVersion7 } from "uuid";

/**
 * WR10 — one time-ordered opaque string generator for the whole bench (UUID v7).
 */
export function mint_time_ordered_unique_string(): string {
  return uuidVersion7();
}