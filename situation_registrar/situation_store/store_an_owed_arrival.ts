import { HEARER_SITUATION_WORKER } from "../situation_save/change_kind_hearer_map";
import type { StoreSqlExecutor } from "../shapes/store_sql_executor";

/**
 * The destination’s door for an owed arrival (R17). When a save ends a wait on
 * another situation (withdrawn) or ends an asked situation (return), the
 * sender’s alarm delivers the arrival here: one pending row in the
 * destination’s own table, for its worker, naming the sender and the version
 * that owed it. A repeat of the same sender, version and kind is a no-op.
 *
 * This file is internal to `situation_store/`; outside it, the door is reached
 * only through `situation_store_sqlite.ts`.
 */

export type AnOwedArrivalNoticeKind = "withdrawn_arrival" | "return_arrival";

export type StoreAnOwedArrivalInput = {
  executor: StoreSqlExecutor;
  /** The destination situation: the row is written in its own SQLite. */
  situation_id: string;
  /** The situation the arrival came from. */
  from_situation_id: string;
  /** The version that owed the arrival. */
  version_number: number;
  notice_kind: AnOwedArrivalNoticeKind;
};

export type StoreAnOwedArrivalOutcome = {
  ok: true;
  already_stored: boolean;
};

/**
 * Write the owed arrival as one pending row for the destination’s worker, or
 * find that this sender, version and kind are already stored.
 *
 * The destination is the object itself, read from its one-row belongs-to
 * record: a caller never decides which situation’s table this writes. The
 * arrival’s sender comes from the input (the payload names it too).
 */
export function store_an_owed_arrival(
  input: StoreAnOwedArrivalInput,
): StoreAnOwedArrivalOutcome {
  return input.executor.with_one_transaction(() => {
    const destination_situation_id =
      input.executor.read_one<{ object_identity: string }>(
        "SELECT object_identity FROM belongs_to WHERE one_row = 1",
      )?.object_identity ?? input.situation_id;
    const existing = input.executor.read_one<{ one: number }>(
      `SELECT 1 AS one FROM pending_notice_rows
        WHERE situation_id = ? AND version_number = ? AND hearer = ?
          AND notice_kind = ? AND from_situation_id = ?`,
      destination_situation_id,
      input.version_number,
      HEARER_SITUATION_WORKER,
      input.notice_kind,
      input.from_situation_id,
    );
    if (existing !== undefined) {
      return { ok: true, already_stored: true };
    }
    input.executor.run(
      `INSERT INTO pending_notice_rows
         (situation_id, version_number, hearer, notice_kind, from_situation_id,
          delivered, attempt_count)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      destination_situation_id,
      input.version_number,
      HEARER_SITUATION_WORKER,
      input.notice_kind,
      input.from_situation_id,
    );
    return { ok: true, already_stored: false };
  });
}
