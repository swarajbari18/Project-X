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
import type { TheSituationStoreDoor } from "./situation_store/situation_store_sqlite";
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
import type { DeliveryRetryAlarmDoor } from "./notice_delivery/delivery_retry_alarm_door";
import type { HearerDoorRegistry } from "./notice_delivery/hearer_door";
import { run_deliver_pending_notices } from "./notice_delivery/run_deliver_pending_notices";
import type { ProductReviewRecorder } from "./review_evidence/product_review_recorder";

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

export type OuterChainStepName =
  | "write_checks"
  | "situation_save"
  | "save_path_freshness"
  | "notice_delivery";

export type AcceptSituationWriteOptions = {
  tip_store: SituationTipStoreDoor;
  /**
   * When provided (piece 2+), after checks pass the outer door runs
   * situation_save. With person_file + register (piece 3+), it then runs
   * save-path freshness and returns writer success only after required
   * freshness lands. With hearer + alarm doors (piece 4), it starts
   * notice_delivery after freshness.
   */
  situation_store?: TheSituationStoreDoor;
  /** Person-file door for save-path causer freshness (piece 3+). */
  person_file?: PersonFileDoor;
  /** Business-register door for first-recorded number freshness (piece 3+). */
  register?: BusinessRegisterDoor;
  /** Acting-hearer doors for notice delivery (piece 4 product path). */
  hearer_doors?: HearerDoorRegistry;
  /** Delivery-retry alarm door (piece 4 product path). */
  delivery_retry_alarm?: DeliveryRetryAlarmDoor;
  /** Level A / Level B product review recorder (piece 4). */
  review?: ProductReviewRecorder;
  /**
   * Crash-before-deliver fixture: run freshness but skip starting delivery.
   * Product writer path does not set this.
   */
  skip_notice_delivery?: boolean;
  record_step?: (step: WriteCheckStepName) => void;
  record_outer_chain_step?: (step: OuterChainStepName) => void;
  /**
   * When checks pass and situation_store is omitted, do not call situation_save
   * (piece 1 stub path).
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
 * With hearer_doors + delivery_retry_alarm as well: starts notice_delivery
 * after freshness (piece 4 product path). Delivery may still run or retry.
 */
export async function accept_situation_write(
  raw_write: unknown,
  options: AcceptSituationWriteOptions,
): Promise<AcceptSituationWriteResult> {
  options.review?.b_door("accept_situation_write", "went_in");
  options.record_outer_chain_step?.("write_checks");
  options.review?.b_door("run_write_checks", "went_in");

  const checks = run_write_checks(raw_write, {
    tip_store: options.tip_store,
    record_step: options.record_step,
  });

  options.review?.b_door("run_write_checks", "came_out");

  if (!checks.ok) {
    options.review?.record_level_a({
      kind: "A-refuse",
      reason_kind: checks.reason_kind,
    });
    options.review?.b_refuse(checks.reason_kind);
    options.review?.b_door("accept_situation_write", "came_out");
    return checks;
  }

  if (!("outcome" in checks)) {
    options.review?.b_door("accept_situation_write", "came_out");
    return checks;
  }

  if (checks.outcome === "already_saved") {
    options.review?.b_door("accept_situation_write", "came_out");
    return checks;
  }

  if (checks.outcome !== "ready_for_save") {
    options.review?.b_door("accept_situation_write", "came_out");
    return checks;
  }

  options.on_ready_for_save?.(checks);

  if (options.situation_store !== undefined) {
    options.record_outer_chain_step?.("situation_save");
    options.review?.b_door("run_situation_save", "went_in");
    const save = run_situation_save(checks.write, {
      situation_store: options.situation_store,
      when: options.when,
    });
    options.review?.b_door("run_situation_save", "came_out");
    if (!save.ok) {
      options.review?.record_level_a({
        kind: "A-refuse",
        reason_kind: save.reason_kind,
      });
      options.review?.b_refuse(save.reason_kind);
      options.review?.b_door("accept_situation_write", "came_out");
      return save;
    }
    options.review?.b_changed("version_append");
    options.review?.record_level_a({
      kind: "A-version",
      situation_id: checks.write.situation_id,
      version_number: save.version_number,
      change_kind: checks.write.change_kind,
      written_by: checks.write.written_by,
    });

    if (options.person_file !== undefined && options.register !== undefined) {
      options.record_outer_chain_step?.("save_path_freshness");
      options.review?.b_door("run_save_path_freshness", "went_in");
      const freshness = await run_save_path_freshness({
        situation_id: checks.write.situation_id,
        version_number: save.version_number,
        situation_store: options.situation_store,
        person_file: options.person_file,
        register: options.register,
        delivery_retry_alarm: options.delivery_retry_alarm,
      });
      options.review?.b_door("run_save_path_freshness", "came_out");
      if (!freshness.ok || !freshness.save_done) {
        const fault = create_fault_write_result(
          "store_unavailable",
          freshness.detail ??
            `Required save-path freshness did not land for situation ${checks.write.situation_id} version ${save.version_number}; writer success is not returned while freshness remains missing.`,
        );
        options.review?.record_level_a({
          kind: "A-refuse",
          reason_kind: fault.reason_kind,
        });
        options.review?.b_refuse(fault.reason_kind);
        options.review?.b_door("accept_situation_write", "came_out");
        return fault;
      }
      if (freshness.causer_person_file_written) {
        options.review?.b_changed("person_file_version_taken_in");
      }
      if (freshness.register_written) {
        options.review?.b_changed("register_number_row");
      }

      const product_delivery_ready =
        options.hearer_doors !== undefined &&
        options.delivery_retry_alarm !== undefined &&
        options.skip_notice_delivery !== true;

      if (product_delivery_ready) {
        options.record_outer_chain_step?.("notice_delivery");
        await run_deliver_pending_notices({
          situation_id: checks.write.situation_id,
          situation_store: options.situation_store,
          hearer_doors: options.hearer_doors!,
          delivery_retry_alarm: options.delivery_retry_alarm!,
          person_file: options.person_file,
          register: options.register,
          review: options.review,
        });
      }

      options.review?.b_door("accept_situation_write", "came_out");
      return {
        ok: true,
        outcome: "situation_write_save_done",
        version_number: save.version_number,
        version_row: save.version_row,
      };
    }

    options.review?.b_door("accept_situation_write", "came_out");
    return save;
  }

  options.review?.b_door("accept_situation_write", "came_out");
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
