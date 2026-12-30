import {
  create_fault_write_result,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { SituationVersionRow } from "../shapes/version_row_contract";
import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_for_save";
import { append_version_row } from "./append_version_row";
import { build_and_write_pending_notice_rows } from "./build_and_write_pending_notice_rows";
import { write_wait_rows_for_this_save } from "./write_wait_rows_for_this_save";

export type SituationSaveSuccess = {
  ok: true;
  outcome: "situation_save_committed";
  version_number: number;
  version_row: SituationVersionRow;
};

export type SituationSaveResult = SituationSaveSuccess | RefusedOrFaultWriteResult;

export type RunSituationSaveOptions = {
  situation_store: SituationStoreForSaveDoor;
  /** Clock for version.when — tests inject a fixed string. */
  when?: string;
  /**
   * Crash-before-commit fixture: after writers stage rows, abandon without commit.
   */
  crash_before_commit?: boolean;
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
  store.record_that_situation_save_was_called();
  store.record_save_step("begin_transaction");

  let transaction;
  try {
    transaction = store.begin_situation_save_transaction(
      checked_write.situation_id,
    );
  } catch (error) {
    return create_fault_write_result(
      "store_unavailable",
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
      store.record_save_step("rollback");
      return create_fault_write_result(
        "store_unavailable",
        "Tip read failed inside situation_save before append.",
      );
    }
    const next_version_number = tip_read.tip.newest_version + 1;
    const when = options.when ?? new Date().toISOString();

    store.record_save_step("append_version_row");
    const version_row = append_version_row({
      checked_write,
      next_version_number,
      when,
      tip_where_the_work_stands: tip_read.tip.where_the_work_stands,
      transaction,
    });

    store.record_save_step("write_wait_rows_for_this_save");
    write_wait_rows_for_this_save({
      checked_write,
      version_number: next_version_number,
      transaction,
    });

    store.record_save_step("build_and_write_pending_notice_rows");
    build_and_write_pending_notice_rows({
      checked_write,
      version_number: next_version_number,
      transaction,
    });

    if (options.crash_before_commit === true) {
      transaction.abandon_without_commit();
      store.record_save_step("rollback");
      return create_fault_write_result(
        "store_unavailable",
        `Situation save for ${checked_write.situation_id} crashed before commit; nothing new landed.`,
      );
    }

    transaction.commit();
    store.record_save_step("commit");

    return {
      ok: true,
      outcome: "situation_save_committed",
      version_number: next_version_number,
      version_row,
    };
  } catch (error) {
    transaction.rollback();
    store.record_save_step("rollback");
    return create_fault_write_result(
      "store_unavailable",
      error instanceof Error
        ? error.message
        : "Situation save rolled back after a mid-transaction failure.",
    );
  }
}
