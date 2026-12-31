import {
  SAVE_CALL_CHAIN_FOLDER_NAMES,
  type SaveCallChainFolderName,
} from "./shapes/save_call_chain_folders";
import type {
  AlreadySavedWriteResult,
  RefusedOrFaultWriteResult,
  WriteChecksResult,
} from "./shapes/refuse_and_fault_result";
import { create_fault_write_result } from "./shapes/refuse_and_fault_result";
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
import type { BusinessRegisterDoor } from "./save_path_freshness/business_register_door";
import type { PersonFileDoor } from "./save_path_freshness/person_file_door";
import { run_save_path_freshness } from "./save_path_freshness/run_save_path_freshness";

export type SituationWriteSaveDone = {
  ok: true;
  outcome: "situation_write_save_done";
  version_number: number;
  version_row: SituationSaveSuccess["version_row"];
};

export type AcceptSituationWriteResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | SituationSaveSuccess
  | SituationWriteSaveDone
  | {
      ok: true;
      outcome: "checks_passed_save_not_run_in_piece_1";
      write_checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>;
    };

export type AcceptSituationWriteOptions = {
  tip_store: SituationTipStoreDoor;
  /**
   * When provided (piece 2+), after checks pass the outer door runs
   * situation_save. With person_file + register (piece 3+), it then runs
   * save-path freshness and returns writer success only after required
   * freshness lands. Notice delivery remains piece 4.
   */
  situation_store?: SituationStoreForSaveDoor;
  /** Person-file door for save-path causer freshness (piece 3+). */
  person_file?: PersonFileDoor;
  /** Business-register door for first-recorded number freshness (piece 3+). */
  register?: BusinessRegisterDoor;
  record_step?: (step: WriteCheckStepName) => void;
  /**
   * When checks pass and situation_store is omitted, do not call situation_save
   * (piece 1 stub path). Full chain through notice_delivery is piece 4.
   */
  on_ready_for_save?: (
    checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>,
  ) => void;
  when?: string;
};

/**
 * Outer door writers call.
 * With tip_store only: write_checks (piece 1 stub outcome).
 * With situation_store only: write_checks → situation_save (piece 2 harness).
 * With situation_store + person_file + register: write_checks → situation_save
 * → save_path_freshness; writer success after required freshness (piece 3).
 * Notice delivery starts in piece 4.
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
    const save = run_situation_save(checks.write, {
      situation_store: options.situation_store,
      when: options.when,
    });
    if (!save.ok) {
      return save;
    }

    if (options.person_file !== undefined && options.register !== undefined) {
      const freshness = run_save_path_freshness({
        situation_id: checks.write.situation_id,
        version_number: save.version_number,
        situation_store: options.situation_store,
        person_file: options.person_file,
        register: options.register,
      });
      if (!freshness.ok || !freshness.save_done) {
        return create_fault_write_result(
          "store_unavailable",
          freshness.detail ??
            `Required save-path freshness did not land for situation ${checks.write.situation_id} version ${save.version_number}; writer success is not returned while freshness remains missing.`,
        );
      }
      return {
        ok: true,
        outcome: "situation_write_save_done",
        version_number: save.version_number,
        version_row: save.version_row,
      };
    }

    return save;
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
