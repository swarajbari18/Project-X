import { create_pending_notice_row } from "../shapes/pending_notice_row";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { SituationSaveTransaction } from "../situation_store/situation_store_for_save";
import {
  acting_hearers_for_checked_write,
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  hearer_name_for_writer_part,
  NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS,
  NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
} from "./change_kind_hearer_map";

export type BuildPendingNoticeRowsInput = {
  checked_write: SituationWriteRequest;
  version_number: number;
  transaction: SituationSaveTransaction;
};

/**
 * Insert pending rows into one pending-notice table:
 * (1) acting hearers from the locked change-kind → hearer map (+ typed marks);
 * (2) freshness destinations — causer person file every save; register when
 *     numbers_first_recorded is non-empty.
 * Omit the writer as an acting hearer.
 * Does not deliver, mark delivered, call hearers, or invent a second table.
 */
export function build_and_write_pending_notice_rows(
  input: BuildPendingNoticeRowsInput,
): void {
  const write = input.checked_write;
  const version_number = input.version_number;
  const acting = acting_hearers_for_checked_write(write);
  if (acting === null) {
    throw new Error(
      `Checked write change_kind ${write.change_kind} has no acting-hearer map row on this situation save path; author allow and the hearer map must stay aligned.`,
    );
  }

  const writer_hearer = hearer_name_for_writer_part(write.written_by);
  const acting_without_writer = acting.filter(
    (hearer) => hearer !== writer_hearer,
  );

  for (const hearer of acting_without_writer) {
    input.transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: write.situation_id,
        version_number,
        hearer,
        notice_kind: write.change_kind,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }

  // Freshness destinations — always causer person file.
  input.transaction.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id: write.situation_id,
      version_number,
      hearer: HEARER_PERSON_FILE,
      notice_kind: NOTICE_KIND_CAUSER_PERSON_FILE_FRESHNESS,
      delivered: false,
      attempt_count: 0,
    }),
  );

  if (write.numbers_first_recorded.length > 0) {
    input.transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: write.situation_id,
        version_number,
        hearer: HEARER_REGISTER,
        notice_kind: NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }
}
