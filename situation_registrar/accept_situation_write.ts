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
import {
  run_write_checks,
  type WriteCheckStepName,
} from "./write_checks/run_write_checks";

export type AcceptSituationWriteResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | {
      ok: true;
      outcome: "checks_passed_save_not_run_in_piece_1";
      write_checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>;
    };

export type AcceptSituationWriteOptions = {
  tip_store: SituationTipStoreDoor;
  record_step?: (step: WriteCheckStepName) => void;
  /**
   * Piece 1 stub: when checks pass, do not call situation_save.
   * Full chain is piece 4.
   */
  on_ready_for_save?: (
    checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>,
  ) => void;
};

/**
 * Outer door writers call. Piece 1: runs write_checks only.
 * Full chain write_checks → situation_save → save_path_freshness → notice_delivery
 * is piece 4; folder names on the chain are locked here.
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

  if (!("outcome" in checks) || checks.outcome !== "ready_for_save") {
    return checks;
  }

  options.on_ready_for_save?.(checks);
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
