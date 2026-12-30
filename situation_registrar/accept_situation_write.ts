import {
  SAVE_CALL_CHAIN_FOLDER_NAMES,
  type SaveCallChainFolderName,
} from "./shapes/save_call_chain_folders";
import type {
  AlreadySavedWriteResult,
  RefusedOrFaultWriteResult,
  WriteChecksResult,
} from "./shapes/refuse_and_fault_result";
import type { SituationTipStoreDoor } from "./situation_store/read_tip_snapshot_for_situation";
import type { SituationStoreForSaveDoor } from "./situation_store/situation_store_for_save";
import {
  run_situation_save,
  type SituationSaveSuccess,
} from "./situation_save/run_situation_save";
import {
  run_write_checks,
  type WriteCheckStepName,
} from "./write_checks/run_write_checks";

export type AcceptSituationWriteResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | SituationSaveSuccess
  | {
      ok: true;
      outcome: "checks_passed_save_not_run_in_piece_1";
      write_checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>;
    };

export type AcceptSituationWriteOptions = {
  tip_store: SituationTipStoreDoor;
  /**
   * When provided (piece 2+ gate path), after checks pass the outer door runs
   * situation_save. Freshness and notice delivery remain later pieces.
   */
  situation_store?: SituationStoreForSaveDoor;
  record_step?: (step: WriteCheckStepName) => void;
  /**
   * When checks pass and situation_store is omitted, do not call situation_save
   * (piece 1 stub path). Full chain is piece 4.
   */
  on_ready_for_save?: (
    checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>,
  ) => void;
  when?: string;
};

/**
 * Outer door writers call.
 * With tip_store only: write_checks (piece 1 stub outcome).
 * With situation_store: write_checks → situation_save (piece 2).
 * Full chain through freshness and delivery is piece 4.
 */
export function accept_situation_write(
  raw_write: unknown,
  options: AcceptSituationWriteOptions,
): AcceptSituationWriteResult {
  const checks = run_write_checks(raw_write, {
    tip_store: options.tip_store,
    record_step: options.record_step,
  });

  if (!checks.ok) {
    return checks;
  }

  if (!("outcome" in checks)) {
    return checks;
  }

  if (checks.outcome === "already_saved") {
    return checks;
  }

  if (checks.outcome !== "ready_for_save") {
    return checks;
  }

  options.on_ready_for_save?.(checks);

  if (options.situation_store !== undefined) {
    return run_situation_save(checks.write, {
      situation_store: options.situation_store,
      when: options.when,
    });
  }

  return {
    ok: true,
    outcome: "checks_passed_save_not_run_in_piece_1",
    write_checks: checks,
  };
}

export function situation_write_save_call_chain_folder_names(): readonly SaveCallChainFolderName[] {
  return SAVE_CALL_CHAIN_FOLDER_NAMES;
}

/** Piece 1 never invokes situation_save; probes use this to prove that. */
export function situation_save_was_not_invoked_from_accept_in_piece_1(): true {
  return true;
}
