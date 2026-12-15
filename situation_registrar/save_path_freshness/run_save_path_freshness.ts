import {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS,
  NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
} from "../situation_save/change_kind_hearer_map";
import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_for_save";
import type { BusinessRegisterDoor } from "./business_register_door";
import type { PersonFileDoor } from "./person_file_door";
import { write_new_number_into_register } from "./write_new_number_into_register";
import { write_version_into_person_file } from "./write_version_into_person_file";

export type RunSavePathFreshnessInput = {
  situation_id: string;
  version_number: number;
  situation_store: SituationStoreForSaveDoor;
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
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
 * Call order: causer person file → register if required → save-done
 * (then toward notice_delivery in a later piece).
 * Drives from pending freshness destination rows; retries from those rows
 * when a write fails. Does not wait on a business-wide queue or index.
 * Does not deliver acting-hearer notices. Does not append situation versions.
 * Does not use one distributed transaction across situation + person + register.
 */
export function run_save_path_freshness(
  input: RunSavePathFreshnessInput,
  options?: {
    record_step?: (step: SavePathFreshnessStepName) => void;
  },
): RunSavePathFreshnessResult {
  const version = input.situation_store.read_version_row(
    input.situation_id,
    input.version_number,
  );
  if (version === undefined) {
    return {
      ok: false,
      save_done: false,
      version_number: input.version_number,
      reason: "version_row_missing",
      detail: `Situation ${input.situation_id} has no committed version ${input.version_number} for save-path freshness.`,
    };
  }

  const pending = input.situation_store
    .list_pending_notice_rows(input.situation_id)
    .filter((row) => row.version_number === input.version_number);

  const needs_causer_person_file = pending.some(
    (row) =>
      row.hearer === HEARER_PERSON_FILE &&
      row.notice_kind === NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS,
  );
  const needs_register = pending.some(
    (row) =>
      row.hearer === HEARER_REGISTER &&
      row.notice_kind === NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
  );

  let causer_person_file_written = false;
  let register_written = false;

  if (needs_causer_person_file) {
    options?.record_step?.("write_causer_person_file");
    const person_result = write_version_into_person_file({
      person_id: version.causer_person_id,
      situation_id: input.situation_id,
      version_number: input.version_number,
      person_file: input.person_file,
    });
    if (!person_result.ok) {
      return {
        ok: false,
        save_done: false,
        version_number: input.version_number,
        reason: "person_file_write_failed",
        detail: `Causer person file write failed for person ${version.causer_person_id} on situation ${input.situation_id} version ${input.version_number}; save is not done while person-file freshness remains pending.`,
      };
    }
    causer_person_file_written = true;
  }

  if (needs_register) {
    options?.record_step?.("write_register_if_required");
    const register_result = write_new_number_into_register({
      situation_id: input.situation_id,
      numbers_first_recorded: version.numbers_first_recorded,
      register: input.register,
    });
    if (!register_result.ok) {
      return {
        ok: false,
        save_done: false,
        version_number: input.version_number,
        reason: "register_write_failed",
        detail: `Register write failed for number ${register_result.failed_number} on situation ${input.situation_id} version ${input.version_number}; save is not done while register freshness remains pending.`,
      };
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
