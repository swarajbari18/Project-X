import {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  NOTICE_KIND_REGISTER_CREATED_ROW,
  NOTICE_KIND_REGISTER_LINK_ROW,
  link_rows_of_the_appended_version,
} from "../situation_save/run_situation_save";
import {
  arm_retry_alarm,
  type DeliveryRetryAlarmDoor,
} from "../notice_delivery/run_deliver_pending_notices";
import type { PendingNoticeRow, RegistrarClock } from "../shapes/shapes_door";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { ProductReviewRecorder } from "../review_evidence/product_review_recorder";
import type { BusinessRegisterDoor } from "./business_register_door";
import type { PersonFileDoor } from "./person_file_door";
import { write_new_number_into_register } from "./write_new_number_into_register";
import { write_version_into_person_file } from "./write_version_into_person_file";
import type {
  WriteCreatedRowIntoRegister,
  WriteLinkRowsIntoRegister,
} from "./write_created_row_into_register";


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
  /** Level A evidence sink (R89): each owed write landing or still missing. */
  review?: ProductReviewRecorder;
  /** R94: while delivery is paused, no new alarm is armed. */
  pause_notice_delivery_is_on?: boolean;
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

/** R70: every number recorded over versions 1..held, keeping the first non-typed_only source. */
function numbers_recorded_across_versions(
  situation_store: TheSituationStoreDoor,
  situation_id: string,
  version_held: number,
): { number_kind: "order" | "incident"; number: string; source: "business_system" | "person_confirmed" | "typed_only" }[] {
  const by_number = new Map<
    string,
    { number_kind: "order" | "incident"; number: string; source: "business_system" | "person_confirmed" | "typed_only" }
  >();
  const versions = situation_store
    .list_version_rows(situation_id)
    .filter((row) => row.version_number <= version_held)
    .sort((a, b) => a.version_number - b.version_number);
  for (const version of versions) {
    for (const entry of version.numbers_first_recorded) {
      const key = `${entry.number_kind}:${entry.number}`;
      const prior = by_number.get(key);
      if (prior === undefined) {
        by_number.set(key, {
          number_kind: entry.number_kind,
          number: entry.number,
          source: entry.source,
        });
      } else if (prior.source === "typed_only" && entry.source !== "typed_only") {
        prior.source = entry.source;
      }
    }
  }
  return [...by_number.values()];
}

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
      ...(input.pause_notice_delivery_is_on === true
        ? { pause_notice_delivery_is_on: true }
        : {}),
    });
  }

  const record_owed_write = (
    store: "person_file" | "business_register",
    version_number: number,
    tries: number,
    landed: boolean,
  ): void => {
    input.review?.record_level_a({
      kind: "A-owed-write",
      store,
      version_number,
      tries,
      landed,
    });
  };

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
  const register_rows = owed_for(HEARER_REGISTER);

  const count_failed_owed_write = (
    row: PendingNoticeRow,
    tried_at: string,
    failure_reason: string,
  ): number => {
    const counted = input.situation_store.count_the_failed_try_on_a_pending_notice({
      situation_id: row.situation_id,
      version_number: row.version_number,
      hearer: row.hearer,
      notice_kind: row.notice_kind,
      ...(row.from_situation_id !== undefined
        ? { from_situation_id: row.from_situation_id }
        : {}),
      tried_at,
      failure_reason,
    });
    // The real SQLite store answers the advanced count; a compat double that
    // does not advance still has this try to report as 1.
    return counted.ok
      ? Math.max(1, counted.attempt_count)
      : Math.max(1, row.attempt_count + 1);
  };

  const record_failed_register_row_and_the_rest = (
    index: number,
    row: PendingNoticeRow,
    tried_at: string,
    failure_reason: string,
  ): void => {
    const tries = count_failed_owed_write(row, tried_at, failure_reason);
    record_owed_write(
      "business_register",
      row.version_number,
      tries,
      false,
    );
    for (
      let remaining_index = index + 1;
      remaining_index < register_rows.length;
      remaining_index += 1
    ) {
      const remaining = register_rows[remaining_index]!;
      record_owed_write(
        "business_register",
        remaining.version_number,
        remaining.attempt_count,
        false,
      );
    }
  };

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
      numbers: numbers_recorded_across_versions(
        input.situation_store,
        input.situation_id,
        newest.version_number,
      ),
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
      const tried_at = input.clock?.now() ?? person_version.when;
      for (const row of person_rows) {
        const tries = count_failed_owed_write(
          row,
          tried_at,
          person_result.reason,
        );
        record_owed_write(
          "person_file",
          row.version_number,
          tries,
          false,
        );
      }
      // The register rows of the same save are still missing even though the
      // earlier person-file write failed; record each before returning.
      for (const row of register_rows) {
        record_owed_write(
          "business_register",
          row.version_number,
          row.attempt_count,
          false,
        );
      }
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
      record_owed_write(
        "person_file",
        row.version_number,
        Math.max(1, row.attempt_count + 1),
        true,
      );
    }
  }

  if (register_rows.length > 0) {
    options?.record_step?.("write_register_if_required");
    for (let index = 0; index < register_rows.length; index += 1) {
      const register_row = register_rows[index]!;
      const register_tries = Math.max(1, register_row.attempt_count + 1);
      const register_version = input.situation_store.read_version_row(
        input.situation_id,
        register_row.version_number,
      );
      if (register_version === undefined) {
        // The version cannot be read; the row and the rows after it stay owed.
        record_failed_register_row_and_the_rest(
          index,
          register_row,
          input.clock?.now() ?? version.when,
          "version_row_missing",
        );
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
            record_failed_register_row_and_the_rest(
              index,
              register_row,
              input.clock?.now() ?? register_version.when,
              written.reason,
            );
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
          record_failed_register_row_and_the_rest(
            index,
            register_row,
            input.clock?.now() ?? register_version.when,
            written.reason,
          );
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
          record_failed_register_row_and_the_rest(
            index,
            register_row,
            input.clock?.now() ?? register_version.when,
            register_result.reason,
          );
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
      record_owed_write(
        "business_register",
        register_row.version_number,
        register_tries,
        true,
      );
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

export * from "./business_register_door";
export * from "./person_file_door";
export * from "./write_created_row_into_register";
export * from "./write_link_rows_into_register";
export * from "./write_new_number_into_register";
export * from "./write_version_into_person_file";
