import {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  NOTICE_KIND_REGISTER_CREATED_ROW,
  NOTICE_KIND_REGISTER_LINK_ROW,
} from "../situation_save/change_kind_hearer_map";
import type { DeliveryRetryAlarmDoor } from "../notice_delivery/delivery_retry_alarm_door";
import { arm_retry_alarm } from "../notice_delivery/arm_retry_alarm";
import type { RegistrarClock } from "../shapes/the_registrar_clock";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { BusinessRegisterDoor } from "./business_register_door";
import type { PersonFileDoor } from "./person_file_door";
import { write_new_number_into_register } from "./write_new_number_into_register";
import { write_version_into_person_file } from "./write_version_into_person_file";
import type {
  WriteCreatedRowIntoRegister,
  WriteLinkRowsIntoRegister,
} from "./write_created_row_into_register";
import { link_rows_of_the_appended_version } from "../situation_save/run_situation_save";


export type RunSavePathFreshnessInput = {
  situation_id: string;
  version_number: number;
  situation_store: TheSituationStoreDoor;
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  /** When owed writes stay missing, the wake is armed through this door. */
  delivery_retry_alarm?: DeliveryRetryAlarmDoor;
  /**
   * Tend’s one clock, handed in at the object (R27). The wake is armed for
   * the current time from it (:439); without it the stored time is re-armed
   * exactly (R74).
   */
  clock?: RegistrarClock;
  /**
   * The register’s created-row write and the link-row write for this save
   * (R61). Both are parts the save path is handed: the outer door passes the
   * register door’s own writers, and no call runs without them.
   */
  write_created_row_into_register: WriteCreatedRowIntoRegister;
  write_link_rows_into_register: WriteLinkRowsIntoRegister;
};

export type SavePathFreshnessSuccess = {
  ok: true;
  save_done: true;
  version_number: number;
  causer_person_file_written: boolean;
  register_written: boolean;
};

export type SavePathFreshnessIncomplete = {
  ok: false;
  save_done: false;
  version_number: number;
  reason:
    | "version_row_missing"
    | "person_file_write_failed"
    | "register_write_failed";
  /** Which required copies are still missing, by store. */
  missing: string[];
  detail?: string;
};

export type RunSavePathFreshnessResult =
  | SavePathFreshnessSuccess
  | SavePathFreshnessIncomplete;

export type SavePathFreshnessStepName =
  | "write_causer_person_file"
  | "write_register_if_required"
  | "save_done";

/**
 * One door for save-path freshness after situation commit.
 * Call order: the situation’s person file → register if required → save-done
 * (then toward notice_delivery).
 * Drives from pending freshness destination rows; when a write does not land
 * it answers saved-not-finished and arms the retry wake, and the pending rows
 * carry the retry. Does not wait on a business-wide queue or index.
 * Does not deliver acting-hearer notices. Does not append situation versions.
 * Does not use one distributed transaction across situation + person + register.
 */
export async function run_save_path_freshness(
  input: RunSavePathFreshnessInput,
  options?: {
    record_step?: (step: SavePathFreshnessStepName) => void;
  },
): Promise<RunSavePathFreshnessResult> {
  function arm_the_retry_wake(): void {
    if (input.delivery_retry_alarm === undefined) return;
    // R75: arm only when undelivered rows remain; a wake with nothing to
    // deliver is a useless alarm. low_level_spec.md:439: the write path arms
    // for the current time from the clock the object hands (R27) and returns;
    // it never drains here. Without a clock the stored time is re-armed
    // exactly (R74).
    arm_retry_alarm({
      situation_id: input.situation_id,
      undelivered_remain:
        input.situation_store.list_undelivered_pending_notice_rows(
          input.situation_id,
        ).length > 0,
      delivery_retry_alarm: input.delivery_retry_alarm,
      situation_store: input.situation_store,
      ...(input.clock !== undefined ? { clock: input.clock } : {}),
    });
  }

  const version = input.situation_store.read_version_row(
    input.situation_id,
    input.version_number,
  );
  if (version === undefined) {
    arm_the_retry_wake();
    return {
      ok: false,
      save_done: false,
      version_number: input.version_number,
      reason: "version_row_missing",
      missing: ["version_row"],
      detail: `Situation ${input.situation_id} has no committed version ${input.version_number} for save-path freshness.`,
    };
  }

  // Every undelivered owed row of this situation, including one left by an
  // earlier version: the pending rows carry the retry, and the same-key
  // retry finishes them before it answers (R60, R64).
  const undelivered_owed = input.situation_store
    .list_undelivered_pending_notice_rows(input.situation_id)
    .filter(
      (row) => row.hearer === HEARER_PERSON_FILE || row.hearer === HEARER_REGISTER,
    );
  const owed_for = (hearer: string) =>
    undelivered_owed.filter((row) => row.hearer === hearer);

  let causer_person_file_written = false;
  let register_written = false;

  const person_rows = owed_for(HEARER_PERSON_FILE);
  if (person_rows.length > 0) {
    options?.record_step?.("write_causer_person_file");
    // The newest owed row decides which version the person’s file takes in.
    const newest = person_rows[person_rows.length - 1]!;
    const person_version =
      input.situation_store.read_version_row(input.situation_id, newest.version_number) ??
      version;
    const person_result = await write_version_into_person_file({
      person_id: person_version.belongs_to_person_id,
      situation_id: input.situation_id,
      version_number: newest.version_number,
      person_file: input.person_file,
      kind_of_last_change: person_version.change_kind,
      status: person_version.where_the_work_stands,
      last_movement_time: person_version.when,
      numbers: person_version.numbers_first_recorded,
      waits: input.situation_store
        .list_open_wait_rows(input.situation_id)
        .map((wait) => wait.wait_id),
      questions_asked_of_this_person: [],
      current_understanding:
        input.situation_store.read_current_understanding(input.situation_id),
      closed_or_open:
        person_version.where_the_work_stands === "completed" ? "closed" : "open",
    });
    if (!person_result.ok) {
      arm_the_retry_wake();
      return {
        ok: false,
        save_done: false,
        version_number: input.version_number,
        reason: "person_file_write_failed",
        missing: ["person_file"],
        detail: `The situation’s person file write failed for person ${person_version.belongs_to_person_id} on situation ${input.situation_id} version ${newest.version_number}; save is not done while person-file freshness remains pending.`,
      };
    }
    causer_person_file_written = true;
    for (const row of person_rows) {
      input.situation_store.mark_pending_notice_delivered({
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
      });
    }
  }

  const register_rows = undelivered_owed.filter(
    (row) => row.hearer === HEARER_REGISTER,
  );
  if (register_rows.length > 0) {
    options?.record_step?.("write_register_if_required");
    for (const register_row of register_rows) {
      const register_version = input.situation_store.read_version_row(
        input.situation_id,
        register_row.version_number,
      );
      if (register_version === undefined) {
        // The version cannot be read; the row stays owed.
        arm_the_retry_wake();
        return {
          ok: false,
          save_done: false,
          version_number: input.version_number,
          reason: "version_row_missing",
          missing: ["version_row"],
          detail: `Situation ${input.situation_id} has no committed version ${register_row.version_number} for an owed register row.`,
        };
      }
      if (register_row.notice_kind === NOTICE_KIND_REGISTER_LINK_ROW) {
        for (const link of link_rows_of_the_appended_version(register_version)) {
          const written = await input.write_link_rows_into_register({
            ...link,
            made_by: register_version.written_by,
            made_at: register_version.when,
          });
          if (!written.ok) {
            arm_the_retry_wake();
            return {
              ok: false,
              save_done: false,
              version_number: input.version_number,
              reason: "register_write_failed",
              missing: ["register"],
              detail: `A link row of situation ${input.situation_id} could not be written; save is not done while it remains owed.`,
            };
          }
        }
      } else if (register_row.notice_kind === NOTICE_KIND_REGISTER_CREATED_ROW) {
        const written = await input.write_created_row_into_register({
          created_kind: "situation",
          created_id: input.situation_id,
          created_time: register_version.when,
          team: register_version.team ?? "",
          unassigned_mark: register_version.belongs_to_person_id.length === 0,
          opened_for_situation_id: String(
            register_version.partners.opened_for_situation_id ?? "",
          ),
          // R20: true at creation; false written by a completed save; true
          // again by a reopened save.
          open: register_version.where_the_work_stands !== "completed",
        });
        if (!written.ok) {
          arm_the_retry_wake();
          return {
            ok: false,
            save_done: false,
            version_number: input.version_number,
            reason: "register_write_failed",
            missing: ["register"],
            detail: `The created row for situation ${input.situation_id} could not be written; save is not done while it remains owed.`,
          };
        }
      } else {
        const register_result = await write_new_number_into_register({
          situation_id: input.situation_id,
          numbers_first_recorded: register_version.numbers_first_recorded,
          register: input.register,
          raised_by: register_version.written_by,
          raised_at: register_version.when,
        });
        if (!register_result.ok) {
          arm_the_retry_wake();
          return {
            ok: false,
            save_done: false,
            version_number: input.version_number,
            reason: "register_write_failed",
            missing: ["register"],
            detail: `Register write failed for number ${register_result.failed_number} on situation ${input.situation_id} version ${register_row.version_number}; save is not done while register freshness remains pending.`,
          };
        }
      }
      // This row’s own write landed: only now is it marked.
      input.situation_store.mark_pending_notice_delivered({
        situation_id: register_row.situation_id,
        version_number: register_row.version_number,
        hearer: register_row.hearer,
        notice_kind: register_row.notice_kind,
      });
    }
    register_written = true;
  }

  options?.record_step?.("save_done");
  return {
    ok: true,
    save_done: true,
    version_number: input.version_number,
    causer_person_file_written,
    register_written,
  };
}
