import {
  create_fault_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/shapes_door";
import type { SituationWriteRequest } from "../shapes/shapes_door";
import type { SituationVersionRow } from "../shapes/shapes_door";
import type { SavedChangeEntry } from "../shapes/shapes_door";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { RegistrarClock } from "../shapes/shapes_door";
import { append_version_row } from "./append_version_row";
import { build_and_write_pending_notice_rows } from "./build_and_write_pending_notice_rows";
import { acting_hearers_for_checked_write } from "./change_kind_hearer_map";
import {
  write_wait_rows_for_this_save,
  type WriteWaitRowsInput,
} from "./write_wait_rows_for_this_save";

export type SituationSaveSuccess = {
  ok: true;
  outcome: "situation_save_committed";
  version_number: number;
  version_row: SituationVersionRow;
  /** The change record the transaction’s commit answered (R105). */
  changes_saved: SavedChangeEntry[];
};

export type SituationSaveResult = SituationSaveSuccess | RefusedOrFaultWriteResult;

/** The opened-for reason the appended version carries, or nothing. */
function opened_for_reason_on_the_appended_version(
  version: SituationVersionRow,
): string | undefined {
  if (version.version_number !== 1) {
    return undefined;
  }
  const reason = version.partners.opened_for_reason;
  return typeof reason === "string" && reason.length > 0 ? reason : undefined;
}

/**
 * The link rows one appended version makes: the rows its partners name, and the
 * continues-in row a closing version owes.
 */
export function link_rows_of_the_appended_version(
  version: SituationVersionRow,
): {
  first_situation_id: string;
  second_situation_id: string;
  reason: string;
  signal: string;
}[] {
  const rows = version.partners.link_rows;
  const from_partners = Array.isArray(rows)
    ? rows
        .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
        .map((row) => ({
          first_situation_id: version.situation_id,
          second_situation_id: String(row.other_situation_id ?? ""),
          reason: String(row.reason ?? ""),
          signal: String(row.signal ?? ""),
        }))
    : [];
  // R46 / R9: the opened-for link is written with the save that establishes the
  // opened-for, carrying the same reason the situation records. It is the
  // version-1 save: a later version cannot change the opened-for.
  const opened_for_reason = version.partners.opened_for_reason;
  const asking_situation_id = version.partners.opened_for_situation_id;
  const opened_for_link =
    version.version_number === 1 &&
    typeof opened_for_reason === "string" &&
    opened_for_reason.length > 0 &&
    typeof asking_situation_id === "string" &&
    asking_situation_id.length > 0
      ? [
          {
            first_situation_id: version.situation_id,
            second_situation_id: asking_situation_id,
            reason: opened_for_reason,
            signal: "opened for",
          },
        ]
      : [];
  return from_partners.concat(opened_for_link).concat(
    version.partners.outcome === "continues_in" &&
      typeof version.partners.continues_in_situation_id === "string"
      ? [
          {
            first_situation_id: version.situation_id,
            second_situation_id: String(version.partners.continues_in_situation_id),
            reason: "continues in",
            signal: "closing version",
          },
        ]
      : [],
  );
}

export type RunSituationSaveOptions = {
  situation_store: TheSituationStoreDoor;
  /**
   * Tend’s one clock (R27). The save’s `when` is stamped from it; a caller’s
   * own time is never used. A harness may pass a fixed clock.
   */
  clock: RegistrarClock;
  /**
   * Crash-before-commit fixture: after writers stage rows, abandon without commit.
   */
  crash_before_commit?: boolean;
  /**
   * The wait writer this save runs. The real one is the default; a gate row
   * passes HEAD’s writer to prove the row catches its fault.
   */
  write_the_waits?: (input: WriteWaitRowsInput) => void;
  /** The hearer map this save builds pending rows from (the real map by default). */
  hearers_for?: (
    write: SituationWriteRequest,
    stored_opened_for_reason: string | undefined,
  ) => string[] | null;
  /**
   * R16: this save comes from another situation. It is counted against the
   * RECEIVING situation’s send budget inside this save’s own transaction, in
   * the same uninterrupted step, so a faulted or refused save leaves no
   * counted row and a retried save counts once. The sending situation never
   * writes this store.
   */
  count_a_send_from_another_situation?: {
    sending_situation_id: string;
    sent_at: string;
  };
};

/**
 * One door for situation_save/.
 * Transaction order: begin → append version → wait rows → pending notices → commit.
 * Does not deliver notices, write person file or register, re-run write_checks, or call AI.
 */
export function run_situation_save(
  checked_write: SituationWriteRequest,
  options: RunSituationSaveOptions,
): SituationSaveResult {
  const store = options.situation_store;

  let transaction;
  try {
    transaction = store.begin_situation_save_transaction(
      checked_write.situation_id,
    );
  } catch (error) {
    return create_fault_write_result(
      "store_unavailable",
      "R53",
      error instanceof Error
        ? error.message
        : "Situation store could not begin a save transaction.",
    );
  }

  try {
    const tip_read = store.read_tip_snapshot_for_situation(
      checked_write.situation_id,
    );
    if (!tip_read.ok) {
      transaction.rollback();
      return create_fault_write_result(
        "store_unavailable",
        "R37",
        "Tip read failed inside situation_save before append.",
      );
    }
    const next_version_number = tip_read.tip.newest_version + 1;
    // R27: the saved time is Tend’s one clock, the clock door the object hands
    // in; a caller’s time is never used. The type requires it, so there is no
    // runtime branch for a missing clock.
    const when = options.clock.now();

    const version_row = tip_read.tip.has_a_saved_version
      ? append_version_row({
          checked_write,
          next_version_number,
          when,
          tip_where_the_work_stands: tip_read.tip.where_the_work_stands,
          tip_belongs_to_person_id: tip_read.tip.belongs_to_person_id,
          transaction,
        })
      : append_version_row({
          checked_write,
          next_version_number: 1,
          when,
          tip_belongs_to_person_id: tip_read.tip.belongs_to_person_id,
          transaction,
        });

    const where_the_work_stands_after =
      checked_write.where_the_work_stands_after ??
      tip_read.tip.where_the_work_stands;

    (options.write_the_waits ?? write_wait_rows_for_this_save)({
      checked_write,
      version_number: next_version_number,
      transaction,
      where_the_work_stands_after,
      read_wait_rows: () => store.list_wait_rows(checked_write.situation_id),
    });

    build_and_write_pending_notice_rows({
      checked_write,
      version_number: next_version_number,
      transaction,
      tip_belongs_to_person_id: tip_read.tip.belongs_to_person_id,
      tip_newest_version: tip_read.tip.newest_version,
      where_the_work_stands_after,
      // R17: the waits before the save (a cancel ends one early and owes a
      // withdrawal) and the pending rows already on the situation (an ending
      // save owes a return to the situations it holds arrivals from).
      read_wait_rows: () => store.list_wait_rows(checked_write.situation_id),
      read_pending_rows: () =>
        store.list_pending_notice_rows(checked_write.situation_id),
      // H9 reads the situation’s STORED opened-for reason (fixed at version 1),
      // never the present write’s partners. Version 1 is stored by this very
      // save, so at version 1 the reason is read from the version row this
      // transaction just appended, not from the write.
      stored_opened_for_reason:
        store.read_the_stored_opened_for(checked_write.situation_id)
          ?.opened_for_reason ?? opened_for_reason_on_the_appended_version(version_row),
      // The link rows this save makes, read from the version actually appended
      // (a continues-in close owes its row even though its partners name none).
      link_rows_made: link_rows_of_the_appended_version(version_row),
      hearers_for: options.hearers_for ?? acting_hearers_for_checked_write,
    });

    if (options.crash_before_commit === true) {
      transaction.rollback();
      return create_fault_write_result(
        "store_unavailable",
        "R53",
        `Situation save for ${checked_write.situation_id} crashed before commit; nothing new landed.`,
      );
    }

    let send_refusal: RefusedOrFaultWriteResult | undefined;
    const committed = transaction.commit(
      options.count_a_send_from_another_situation === undefined
        ? undefined
        : () => {
            // R16: the count runs inside the save's own SQL transaction, in
            // the receiving situation's store. A refusal keeps only its stored
            // refusal row (nothing is saved); a fault after a count rolls the
            // count back with the save; a retried save counts once.
            const counted = store.count_a_send_against_the_budget({
              receiving_situation_id: checked_write.situation_id,
              sending_situation_id:
                options.count_a_send_from_another_situation!.sending_situation_id,
              sent_at: options.count_a_send_from_another_situation!.sent_at,
            });
            if (!counted.ok) {
              send_refusal = counted;
              return counted;
            }
            return undefined;
          },
    );
    if (send_refusal !== undefined) {
      return send_refusal;
    }

    return {
      ok: true,
      outcome: "situation_save_committed",
      version_number: next_version_number,
      version_row,
      changes_saved: committed.changes_saved,
    };
  } catch (error) {
    transaction.rollback();
    return create_fault_write_result(
      "store_unavailable",
      "R53",
      error instanceof Error
        ? error.message
        : "Situation save rolled back after a mid-transaction failure.",
    );
  }
}

export * from "./change_kind_hearer_map";
export type { WriteWaitRowsInput } from "./write_wait_rows_for_this_save";
