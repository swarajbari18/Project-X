import type { WhereTheWorkStands } from "../shapes/situation_write_request";

/**
 * Tip read for write checks. Enough to decide replay, state move, and base race.
 */
export type TipSnapshot = {
  newest_version: number;
  where_the_work_stands?: WhereTheWorkStands;
  /** Map of completed idempotency_key → version_number. */
  idempotency_keys_recent: Record<string, number>;
};

export type TipReadOutcome =
  | { ok: true; tip: TipSnapshot }
  | { ok: false; reason: "store_unavailable" };
