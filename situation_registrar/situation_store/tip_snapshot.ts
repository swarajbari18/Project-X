import type { WhereTheWorkStands } from "../shapes/situation_write_request";

/**
 * Tip read for write checks. Enough to decide replay, state move, and base race.
 *
 * A situation with at least one saved version always has a where-the-work-stands
 * (version 1 stores one, R51), so the type says so: the field is required once a
 * version exists, and there is no runtime branch for the impossible case.
 */
type TipSnapshotFields = {
  /** The situation’s person, or absent while unassigned. */
  belongs_to_person_id?: string;
  /** Map of completed idempotency_key → version_number. */
  idempotency_keys_recent: Record<string, number>;
  /** For a key already used: the content it was saved with (R44). */
  content_of_recent_keys?: Record<string, string>;
  /** For a key saved but unfinished: what is still owed. */
  unfinished_owed_writes_by_key?: Record<string, number>;
};

export type TipSnapshot = TipSnapshotFields &
  (
    | {
        has_a_saved_version: false;
        newest_version: 0;
        where_the_work_stands?: undefined;
      }
    | {
        has_a_saved_version: true;
        newest_version: number;
        where_the_work_stands: WhereTheWorkStands;
      }
  );

export type TipReadOutcome =
  | { ok: true; tip: TipSnapshot }
  | { ok: false; reason: "store_unavailable"; detail?: string };
