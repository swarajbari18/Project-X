import type { PendingNoticeRow } from "../shapes/pending_notice_row";
import type { BusinessRegisterDoor } from "../save_path_freshness/business_register_door";
import type { PersonFileDoor } from "../save_path_freshness/person_file_door";
import type { RegistrarClock } from "../shapes/the_registrar_clock";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import {
  HEARER_CONVERSATION_MANAGER,
  HEARER_INTAKE,
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
} from "../situation_save/change_kind_hearer_map";
import { write_new_number_into_register } from "../save_path_freshness/write_new_number_into_register";
import { write_version_into_person_file } from "../save_path_freshness/write_version_into_person_file";
import type { ProductReviewRecorder } from "../review_evidence/product_review_recorder";
import type { HearerDoorRegistry } from "./hearer_door";
import { the_longest_wait_for_a_hearer_to_answer_one_try as the_code_constant_for_the_longest_wait } from "./next_delivery_try_schedule";

export type DeliverOnePendingNoticeInput = {
  pending_row: PendingNoticeRow;
  hearer_doors: HearerDoorRegistry;
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  situation_store: TheSituationStoreDoor;
  /** Tend’s one clock, handed in at the object (R27); never read from the platform here. */
  clock?: RegistrarClock;
  /**
   * R71: how long one try waits for a hearer’s answer. The product passes the
   * code constant `the_longest_wait_for_a_hearer_to_answer_one_try`; a gate row
   * passes another value to prove that constant is what sets the give-up.
   */
  the_longest_wait_for_a_hearer_to_answer_one_try?: number;
  review?: ProductReviewRecorder;
};

export type DeliverOnePendingNoticeResult =
  | { ok: true; already_applied: boolean }
  | {
      ok: false;
      reason:
        | "hearer_apply_failed"
        | "hearer_door_missing"
        | "version_row_missing"
        | "the_saved_situation_has_no_person"
        | "the_central_situation_has_no_person";
    };

/**
 * Hand one pending notice to its hearer with a typed payload.
 * Does not invent extra hearers. Does not mark delivered itself.
 * Freshness destination rows reuse person-file / register doors (idempotent).
 * The notice payload is the four fields of the law’s table: the person is not a
 * payload field. A conversation manager door is asked for by the person the
 * saved version belongs to (R26); every other hearer’s door by its name.
 */
export async function deliver_one_pending_notice(
  input: DeliverOnePendingNoticeInput,
): Promise<DeliverOnePendingNoticeResult> {
  const row = input.pending_row;

  if (row.hearer === HEARER_PERSON_FILE) {
    return deliver_person_file_freshness(input);
  }
  if (row.hearer === HEARER_REGISTER) {
    return deliver_register_freshness(input);
  }
  if (row.hearer === HEARER_INTAKE) {
    return deliver_the_intake_row_for_the_central_situation(input);
  }

  const payload = {
    situation_id: row.situation_id,
    version_number: row.version_number,
    notice_kind: row.notice_kind,
    hearer: row.hearer,
  };

  let door;
  if (row.hearer === HEARER_CONVERSATION_MANAGER) {
    // The person comes from the saved version, never from the payload or the
    // row. There is one conversation manager per person.
    const saved_version = input.situation_store.read_version_row(
      row.situation_id,
      row.version_number,
    );
    if (saved_version === undefined) {
      return { ok: false, reason: "version_row_missing" };
    }
    const person = saved_version.belongs_to_person_id;
    if (person.length === 0) {
      // There is no conversation manager for a situation with no person: the
      // row stays undelivered with this reason, and never reaches a shared door.
      return { ok: false, reason: "the_saved_situation_has_no_person" };
    }
    door = input.hearer_doors.get_conversation_manager_door(person);
  } else {
    door = input.hearer_doors.get_hearer(row.hearer);
  }
  if (door === undefined) {
    return { ok: false, reason: "hearer_door_missing" };
  }
  const applied = await the_answer_within_the_longest_wait(
    door.apply_pending_notice(payload),
    the_longest_wait(input),
  );
  if (applied === undefined || !applied.ok) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  input.review?.b_cross({
    to_hearer: row.hearer,
    situation_id: row.situation_id,
    version_number: row.version_number,
  });
  return { ok: true, already_applied: applied.already_applied };
}

/** The longest wait this try allows: the code constant unless a row hands another. */
function the_longest_wait(input: DeliverOnePendingNoticeInput): number {
  return (
    input.the_longest_wait_for_a_hearer_to_answer_one_try ??
    the_code_constant_for_the_longest_wait
  );
}

/**
 * R71: one try waits at most the longest wait for the hearer’s answer. Past it
 * the try counts as failed (the answer is `undefined`); a late answer still
 * arrives at the hearer, which is why a second copy changes nothing (R23).
 * The timer is the wait itself, not a reading of any clock.
 */
async function the_answer_within_the_longest_wait<Answer>(
  answer: Promise<Answer>,
  longest_wait_in_milliseconds: number,
): Promise<Answer | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const too_late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), longest_wait_in_milliseconds);
  });
  try {
    return await Promise.race([answer, too_late]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function deliver_person_file_freshness(
  input: DeliverOnePendingNoticeInput,
): Promise<DeliverOnePendingNoticeResult> {
  const row = input.pending_row;
  // The delivery decides by the row's hearer: the person file has one kind of
  // row, so a row stored under an earlier kind name is still delivered (and a
  // retry of its save finishes that row instead of writing a second one).
  const version = input.situation_store.read_version_row(
    row.situation_id,
    row.version_number,
  );
  if (version === undefined) {
    return { ok: false, reason: "version_row_missing" };
  }
  const written = await write_version_into_person_file({
    person_id: version.belongs_to_person_id,
    situation_id: row.situation_id,
    version_number: row.version_number,
    person_file: input.person_file,
    kind_of_last_change: version.change_kind,
    status: version.where_the_work_stands,
    last_movement_time: version.when,
    numbers: version.numbers_first_recorded,
    waits: input.situation_store
      .list_open_wait_rows(row.situation_id)
      .map((wait) => wait.wait_id),
    questions_asked_of_this_person: [],
    current_understanding: input.situation_store.read_current_understanding(
      row.situation_id,
    ),
    closed_or_open:
      version.where_the_work_stands === "completed" ? "closed" : "open",
  });
  if (!written.ok) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  input.review?.b_cross({
    to_hearer: HEARER_PERSON_FILE,
    situation_id: row.situation_id,
    version_number: row.version_number,
  });
  return { ok: true, already_applied: written.already_held };
}

async function deliver_register_freshness(
  input: DeliverOnePendingNoticeInput,
): Promise<DeliverOnePendingNoticeResult> {
  const row = input.pending_row;
  if (row.notice_kind !== NOTICE_KIND_REGISTER_NUMBER_FRESHNESS) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  const version = input.situation_store.read_version_row(
    row.situation_id,
    row.version_number,
  );
  if (version === undefined) {
    return { ok: false, reason: "version_row_missing" };
  }
  const written = await write_new_number_into_register({
    situation_id: row.situation_id,
    numbers_first_recorded: version.numbers_first_recorded,
    register: input.register,
  });
  if (!written.ok) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  input.review?.b_cross({
    to_hearer: HEARER_REGISTER,
    situation_id: row.situation_id,
    version_number: row.version_number,
  });
  return { ok: true, already_applied: false };
}

/**
 * H9: the intake row is delivered to the conversation manager door of the
 * CENTRAL situation’s present person, read afresh at every attempt and never
 * stored in the row or the payload. When the central situation has no person,
 * the row stays undelivered with that reason and never reaches a shared door
 * or the saved version’s person.
 */
async function deliver_the_intake_row_for_the_central_situation(
  input: DeliverOnePendingNoticeInput,
): Promise<DeliverOnePendingNoticeResult> {
  const row = input.pending_row;
  const central_situation_id =
    input.situation_store.read_the_stored_opened_for(row.situation_id)
      ?.opened_for_situation_id ?? "";
  if (central_situation_id.length === 0) {
    // The row exists only for a central situation; with none there is no door.
    return { ok: false, reason: "hearer_door_missing" };
  }
  const present_person = await input.situation_store.read_present_person_for_situation(
    central_situation_id,
  );
  if (present_person.length === 0) {
    return { ok: false, reason: "the_central_situation_has_no_person" };
  }
  const door = input.hearer_doors.get_conversation_manager_door(present_person);
  if (door === undefined) {
    return { ok: false, reason: "hearer_door_missing" };
  }
  const applied = await the_answer_within_the_longest_wait(
    door.apply_pending_notice({
      situation_id: row.situation_id,
      version_number: row.version_number,
      notice_kind: row.notice_kind,
      hearer: row.hearer,
    }),
    the_longest_wait(input),
  );
  if (applied === undefined || !applied.ok) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  input.review?.b_cross({
    to_hearer: row.hearer,
    situation_id: row.situation_id,
    version_number: row.version_number,
  });
  return { ok: true, already_applied: applied.already_applied };
}
