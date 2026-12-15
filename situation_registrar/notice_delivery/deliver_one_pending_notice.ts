import type { PendingNoticeRow } from "../shapes/pending_notice_row";
import type { BusinessRegisterDoor } from "../save_path_freshness/business_register_door";
import type { PersonFileDoor } from "../save_path_freshness/person_file_door";
import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_for_save";
import {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS,
  NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
} from "../situation_save/change_kind_hearer_map";
import { write_new_number_into_register } from "../save_path_freshness/write_new_number_into_register";
import { write_version_into_person_file } from "../save_path_freshness/write_version_into_person_file";
import type { ProductReviewRecorder } from "../review_evidence/product_review_recorder";
import type { HearerDoorRegistry } from "./hearer_door";

export type DeliverOnePendingNoticeInput = {
  pending_row: PendingNoticeRow;
  hearer_doors: HearerDoorRegistry;
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  situation_store: SituationStoreForSaveDoor;
  review?: ProductReviewRecorder;
};

export type DeliverOnePendingNoticeResult =
  | { ok: true; already_applied: boolean }
  | { ok: false; reason: "hearer_apply_failed" | "hearer_door_missing" | "version_row_missing" };

/**
 * Hand one pending notice to its hearer with a typed payload.
 * Does not invent extra hearers. Does not mark delivered itself.
 * Freshness destination rows reuse person-file / register doors (idempotent).
 */
export function deliver_one_pending_notice(
  input: DeliverOnePendingNoticeInput,
): DeliverOnePendingNoticeResult {
  const row = input.pending_row;
  input.situation_store.record_notice_deliver_attempt();

  if (row.hearer === HEARER_PERSON_FILE) {
    return deliver_person_file_freshness(input);
  }
  if (row.hearer === HEARER_REGISTER) {
    return deliver_register_freshness(input);
  }

  const door = input.hearer_doors.get_hearer(row.hearer);
  if (door === undefined) {
    return { ok: false, reason: "hearer_door_missing" };
  }
  const payload = {
    situation_id: row.situation_id,
    version_number: row.version_number,
    notice_kind: row.notice_kind,
    hearer: row.hearer,
  };
  const applied = door.apply_pending_notice(payload);
  if (!applied.ok) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  input.review?.b_cross({
    to_hearer: row.hearer,
    situation_id: row.situation_id,
    version_number: row.version_number,
  });
  return { ok: true, already_applied: applied.already_applied };
}

function deliver_person_file_freshness(
  input: DeliverOnePendingNoticeInput,
): DeliverOnePendingNoticeResult {
  const row = input.pending_row;
  if (row.notice_kind !== NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  const version = input.situation_store.read_version_row(
    row.situation_id,
    row.version_number,
  );
  if (version === undefined) {
    return { ok: false, reason: "version_row_missing" };
  }
  const written = write_version_into_person_file({
    person_id: version.causer_person_id,
    situation_id: row.situation_id,
    version_number: row.version_number,
    person_file: input.person_file,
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

function deliver_register_freshness(
  input: DeliverOnePendingNoticeInput,
): DeliverOnePendingNoticeResult {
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
  const written = write_new_number_into_register({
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
