import type { WhereTheWorkStands } from "../shapes/situation_write_request";

/**
 * Tip read for write checks. Enough to decide replay, state move, and base race.
 */
export type TipSnapshot = {
  newest_version: number;
  where_the_work_stands?: WhereTheWorkStands;
  /** The situation’s person, or absent while unassigned. */
  belongs_to_person_id?: string;
  /** Map of completed idempotency_key → version_number. */
  idempotency_keys_recent: Record<string, number>;
  /** For a key saved but unfinished: what is still owed. */
  unfinished_owed_writes_by_key?: Record<string, number>;
};

export type TipReadOutcome =
  | { ok: true; tip: TipSnapshot }
  | { ok: false; reason: "store_unavailable"; detail?: string };
