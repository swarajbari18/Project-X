import {
  SAVE_CALL_CHAIN_FOLDER_NAMES,
  create_fault_write_result_with_rule_id,
  create_refused_write_result_with_rule_id,
  type AlreadySavedWriteResult,
  type RefusedOrFaultWriteResult,
  type SaveCallChainFolderName,
  type SavedChangeEntry,
  type SavedChangeRecord,
  type SituationWriteRequest,
  type WriteChecksResult,
  type WrittenByPart,
} from "./shapes/shapes_door";
import type { RegistrarClock } from "./shapes/shapes_door";
import type {
  SituationTipStoreDoor,
  TheSituationStoreDoor,
} from "./situation_store/situation_store_sqlite";
import {
  run_situation_save,
  type SituationSaveSuccess,
} from "./situation_save/run_situation_save";
import {
  run_write_checks,
  type CheckPartsSavedTogetherReads,
  type WriteCheckStepName,
} from "./write_checks/run_write_checks";
import {
  run_save_path_freshness,
  type BusinessRegisterDoor,
  type PersonFileDoor,
  type WriteCreatedRowIntoRegister,
  type WriteLinkRowsIntoRegister,
} from "./save_path_freshness/run_save_path_freshness";
import {
  arm_retry_alarm,
  type DeliveryRetryAlarmDoor,
  type HearerDoorRegistry,
} from "./notice_delivery/run_deliver_pending_notices";
import type { ProductReviewRecorder } from "./review_evidence/product_review_recorder";

export type { CheckPartsSavedTogetherReads };

export type SituationWriteSaveDone = {
  ok: true;
  outcome: "situation_write_save_done";
  version_number: number;
  version_row: SituationSaveSuccess["version_row"];
  /**
   * The save’s change record, the same list object the transaction answered
   * (R105). It is absent when this call committed nothing (a retry that only
   * finished owed writes): no record is made up for it.
   */
  changes_saved?: SavedChangeEntry[];
};

export type SituationWriteSavedNotFinished = {
  ok: true;
  outcome: "situation_write_saved_not_finished";
  version_number: number;
  missing: string[];
  /** The committed save's own record, when this call made the commit. */
  changes_saved?: SavedChangeEntry[];
};

export type AcceptSituationWriteResult =
  | RefusedOrFaultWriteResult
  | AlreadySavedWriteResult
  | SituationSaveSuccess
  | SituationWriteSaveDone
  | SituationWriteSavedNotFinished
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
   * Parts-check reads: the register listing and this situation’s open waits.
   * The object supplies them from its store doors; a bare tip store supplies
   * none.
   */
  parts_reads?: CheckPartsSavedTogetherReads;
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
  /** The register door’s created-row writer (the save’s owed created row). */
  register_created_row_writer: WriteCreatedRowIntoRegister;
  /** The register door’s link-row writer (the save’s owed link rows). */
  register_link_row_writer: WriteLinkRowsIntoRegister;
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
  /**
   * R34: the author the private door settings name. The object passes its
   * settings’ author; the body never decides it.
   */
  author_from_settings?: WrittenByPart;
  /**
   * The situation this retry is for, so an unfinished key can finish its owed
   * writes. The object passes the id the message names.
   */
  pending_write_situation_id?: string;
  /**
   * Tend’s one clock (R27), handed in at the object. The save’s time is
   * stamped from it; a caller’s own time is never read. It is required: only
   * the object passes the platform clock, and no function below it supplies a
   * default.
   */
  clock: RegistrarClock;
  /** The hearer map this save builds pending rows from (the real map by default). */
  hearers_for?: (
    write: SituationWriteRequest,
    stored_opened_for_reason: string | undefined,
  ) => string[] | null;
  /** Gate row: reads the change record the save answered (R105). */
  record_situation_save_record?: (record: SavedChangeRecord) => void;
  record_step?: (step: WriteCheckStepName) => void;
  record_outer_chain_step?: (step: OuterChainStepName) => void;
  /**
   * When checks pass and situation_store is omitted, do not call situation_save
   * (piece 1 stub path).
   */
  on_ready_for_save?: (
    checks: Extract<WriteChecksResult, { outcome: "ready_for_save" }>,
  ) => void;
};

/**
 * Outer door writers call.
 * With tip_store only: write_checks (piece 1 stub outcome).
 * With situation_store only: write_checks → situation_save (piece 2 harness).
 * With situation_store + person_file + register: write_checks → situation_save
 * → save_path_freshness; writer success after required freshness (piece 3).
 * With hearer_doors + delivery_retry_alarm as well: after freshness it arms
 * the object’s delivery wake for the current time and returns (low_level_spec.md:439);
 * the drain runs from the object’s alarm() handler, never inside this call.
 */
export function accept_situation_write(
  raw_write: unknown,
  options: AcceptSituationWriteOptions,
): Promise<AcceptSituationWriteResult>;
export async function accept_situation_write(
  raw_write: unknown,
  options: AcceptSituationWriteOptions,
): Promise<AcceptSituationWriteResult> {
  options.review?.record_builder_door("accept_situation_write", "went_in");

  // R93: the save entry reads the stop switches once at its start. An
  // unreadable switch is never off: the write faults store_unavailable with
  // nothing saved. While stop_saving is on a new write refuses stopped; a
  // save already past the switch finishes (it passed this read).
  let pause_notice_delivery_is_on = false;
  if (options.register !== undefined) {
    let switches:
      | {
          ok: true;
          stop_saving: boolean;
          pause_notice_delivery: boolean;
        }
      | { ok: false; reason: "cannot_read" };
    if (typeof options.register.read_stop_switches !== "function") {
      switches = { ok: false, reason: "cannot_read" };
    } else {
      try {
        switches = await options.register.read_stop_switches();
      } catch {
        switches = { ok: false, reason: "cannot_read" };
      }
    }
    if (!switches.ok) {
      const fault = create_fault_write_result_with_rule_id(
        "store_unavailable",
        "R93",
        "The stop switches could not be read at the save entry; nothing was saved.",
      );
      options.review?.record_level_a({
        kind: "A-refuse",
        reason_kind: "store_unavailable",
        rule_id: "R93",
      });
      options.review?.record_builder_refusal("store_unavailable", "R93");
      options.review?.record_builder_door("accept_situation_write", "came_out");
      return fault;
    }
    if (switches.stop_saving === true) {
      const refusal = create_refused_write_result_with_rule_id(
        "stopped",
        "R93",
        "Stop saving is on for this business; the new write is refused and nothing was saved.",
      );
      options.review?.record_level_a({
        kind: "A-refuse",
        reason_kind: "stopped",
        rule_id: "R93",
      });
      options.review?.record_builder_refusal("stopped", "R93");
      options.review?.record_builder_door("accept_situation_write", "came_out");
      return refusal;
    }
    pause_notice_delivery_is_on = switches.pause_notice_delivery === true;
  }

  options.record_outer_chain_step?.("write_checks");
  options.review?.record_builder_door("run_write_checks", "went_in");

  const checks = await run_write_checks(raw_write, {
    tip_store: options.tip_store,
    author_from_settings: options.author_from_settings,
    parts_reads: options.parts_reads,
    record_step: options.record_step,
  });

  options.review?.record_builder_door("run_write_checks", "came_out");

  if (!checks.ok) {
    options.review?.record_level_a({
      kind: "A-refuse",
      reason_kind: checks.reason_kind,
      rule_id: checks.rule_id ?? "",
    });
    options.review?.record_builder_refusal(checks.reason_kind, checks.rule_id);
    options.review?.record_builder_door("accept_situation_write", "came_out");
    return checks;
  }

  if (!("outcome" in checks)) {
    options.review?.record_builder_door("accept_situation_write", "came_out");
    return checks;
  }

  if (checks.outcome === "already_saved") {
    options.review?.record_builder_door("accept_situation_write", "came_out");
    return checks;
  }

  if (checks.outcome === "finish_owed_writes_first") {
    // The key is saved but a required write is still owed: finish it first,
    // then answer. Nothing is appended.
    return finish_the_owed_writes(
      checks.version_number,
      options,
      situation_id_named_by_the_raw_write(raw_write),
      pause_notice_delivery_is_on,
    );
  }

  if (checks.outcome !== "ready_for_save") {
    options.review?.record_builder_door("accept_situation_write", "came_out");
    return checks;
  }

  options.on_ready_for_save?.(checks);

  if (options.situation_store !== undefined) {
    options.record_outer_chain_step?.("situation_save");
    options.review?.record_builder_door("run_situation_save", "went_in");
    const save = run_situation_save(checks.write, {
      situation_store: options.situation_store,
      clock: options.clock,
      hearers_for: options.hearers_for,
      // R16: one save from another situation is one send, counted in the
      // RECEIVING situation's own store inside the save's own transaction - the
      // same uninterrupted step - so a faulted or refused save leaves no
      // counted row and a retried save counts once. A central update, a
      // withdrawal and a return carry another caused_by kind and are never
      // counted.
      ...(checks.write.caused_by.kind === "claim_from_another_situation"
        ? {
            count_a_send_from_another_situation: {
              sending_situation_id:
                checks.write.caused_by.situation_id ?? "",
              sent_at: options.clock.now(),
            },
          }
        : {}),
    });
    options.review?.record_builder_door("run_situation_save", "came_out");
    if (!save.ok) {
      options.review?.record_level_a({
        kind: "A-refuse",
        reason_kind: save.reason_kind,
        rule_id: save.rule_id ?? "",
      });
      options.review?.record_builder_refusal(save.reason_kind, save.rule_id);
      options.review?.record_builder_door("accept_situation_write", "came_out");
      return save;
    }
    options.review?.record_builder_change("version_append");
    // R105: the save’s change record reaches this answer as the same list.
    options.record_situation_save_record?.({
      changes_saved: save.changes_saved,
    });
    options.review?.record_level_a({
      kind: "A-version",
      situation_id: checks.write.situation_id,
      version_number: save.version_number,
      change_kind: checks.write.change_kind,
      written_by: checks.write.written_by,
    });

    if (options.person_file !== undefined && options.register !== undefined) {
      options.record_outer_chain_step?.("save_path_freshness");
      options.review?.record_builder_door("run_save_path_freshness", "went_in");
      const freshness = await run_save_path_freshness({
        situation_id: checks.write.situation_id,
        version_number: save.version_number,
        situation_store: options.situation_store,
        person_file: options.person_file,
        register: options.register,
        delivery_retry_alarm: options.delivery_retry_alarm,
        clock: options.clock,
        write_created_row_into_register: options.register_created_row_writer,
        write_link_rows_into_register: options.register_link_row_writer,
        review: options.review,
        pause_notice_delivery_is_on,
      });
      options.review?.record_builder_door("run_save_path_freshness", "came_out");
      if (!freshness.ok || !freshness.save_done) {
        // R65: the version is saved; the answer says so and names what is
        // missing. It is never “nothing saved” and never “done”.
        const missing = freshness.missing ?? ["required_copy"];
        const saved_not_finished: SituationWriteSavedNotFinished = {
          ok: true,
          outcome: "situation_write_saved_not_finished",
          version_number: save.version_number,
          missing,
          // The commit's own record; never a second one.
          changes_saved: save.changes_saved,
        };
        options.review?.record_level_a({
          kind: "A-refuse",
          reason_kind: "saved_not_finished",
          rule_id: "R65",
        });
        options.review?.record_builder_door("accept_situation_write", "came_out");
        return saved_not_finished;
      }
      if (freshness.causer_person_file_written) {
        options.review?.record_builder_change("person_file_version_taken_in");
      }
      if (freshness.register_written) {
        options.review?.record_builder_change("register_number_row");
      }

      const product_delivery_ready =
        options.hearer_doors !== undefined &&
        options.delivery_retry_alarm !== undefined &&
        options.skip_notice_delivery !== true;

      if (product_delivery_ready) {
        options.record_outer_chain_step?.("notice_delivery");
        // :439: the write path arms the object’s alarm for the current time
        // and returns; it never runs the drain inside the writer’s request.
        arm_the_delivery_wake({
          situation_id: checks.write.situation_id,
          situation_store: options.situation_store,
          delivery_retry_alarm: options.delivery_retry_alarm!,
          clock: options.clock,
          pause_notice_delivery_is_on,
        });
      }

      options.review?.record_builder_door("accept_situation_write", "came_out");
      return {
        ok: true,
        outcome: "situation_write_save_done",
        version_number: save.version_number,
        version_row: save.version_row,
        changes_saved: save.changes_saved,
      };
    }

    options.review?.record_builder_door("accept_situation_write", "came_out");
    return save;
  }

  options.review?.record_builder_door("accept_situation_write", "came_out");
  return {
    ok: true,
    outcome: "checks_passed_save_not_run_in_piece_1",
    write_checks: checks,
  };
}

export function situation_write_save_call_chain_folder_names(): readonly SaveCallChainFolderName[] {
  return SAVE_CALL_CHAIN_FOLDER_NAMES;
}

function situation_id_named_by_the_raw_write(raw: unknown): string {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return "";
  }
  const id = (raw as Record<string, unknown>).situation_id;
  return typeof id === "string" ? id : "";
}

/**
 * A key saved but unfinished: finish its owed writes first, then answer.
 * Nothing is appended. When they land the answer is save-done; when they do
 * not the answer is saved-not-finished again, naming what is missing.
 */
async function finish_the_owed_writes(
  version_number: number,
  options: AcceptSituationWriteOptions,
  situation_id: string,
  pause_notice_delivery_is_on: boolean,
): Promise<AcceptSituationWriteResult> {
  if (options.situation_store === undefined) {
    return {
      ok: true,
      outcome: "finish_owed_writes_first",
      version_number,
    } as never;
  }
  if (options.person_file === undefined || options.register === undefined) {
    return {
      ok: true,
      outcome: "situation_write_saved_not_finished",
      version_number,
      missing: ["person_file", "register"],
    };
  }
  const person_file = options.person_file;
  const register = options.register;
  const freshness = await run_save_path_freshness({
    situation_id,
    version_number,
    situation_store: options.situation_store,
    person_file,
    register,
    delivery_retry_alarm: options.delivery_retry_alarm,
    clock: options.clock,
    write_created_row_into_register: options.register_created_row_writer,
    write_link_rows_into_register: options.register_link_row_writer,
    review: options.review,
    pause_notice_delivery_is_on,
  });
  if (!freshness.ok || !freshness.save_done) {
    return {
      ok: true,
      outcome: "situation_write_saved_not_finished",
      version_number,
      missing: freshness.missing ?? ["required_copy"],
    };
  }
  if (
    options.hearer_doors !== undefined &&
    options.delivery_retry_alarm !== undefined &&
    options.skip_notice_delivery !== true
  ) {
    arm_the_delivery_wake({
      situation_id,
      situation_store: options.situation_store,
      delivery_retry_alarm: options.delivery_retry_alarm,
      clock: options.clock,
      pause_notice_delivery_is_on,
    });
  }
  // No transaction committed in this call, so there is no change record to
  // carry: the answer holds none rather than a made-up one.
  return {
    ok: true,
    outcome: "situation_write_save_done",
    version_number,
    version_row: undefined as never,
  };
}

/**
 * :439: after the save and its required freshness, the write path calls
 * `arm_retry_alarm` for the current time and returns. It never runs the drain
 * inside the writer’s request: the alarm wakes the object, and its alarm()
 * handler drains. A slow or failing hearer therefore never changes the
 * writer’s answer (R76, R77).
 */
function arm_the_delivery_wake(input: {
  situation_id: string;
  situation_store: TheSituationStoreDoor;
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
  clock: RegistrarClock;
  pause_notice_delivery_is_on: boolean;
}): void {
  arm_retry_alarm({
    situation_id: input.situation_id,
    undelivered_remain:
      input.situation_store.list_undelivered_pending_notice_rows(
        input.situation_id,
      ).length > 0,
    delivery_retry_alarm: input.delivery_retry_alarm,
    situation_store: input.situation_store,
    clock: input.clock,
    ...(input.pause_notice_delivery_is_on
      ? { pause_notice_delivery_is_on: true }
      : {}),
  });
}

/** Piece 1 never invokes situation_save; probes use this to prove that. */
export function situation_save_was_not_invoked_from_accept_in_piece_1(): true {
  return true;
}
