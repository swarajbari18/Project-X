/**
 * This file is HEAD’s wait writer, unchanged in behaviour, kept as a test
 * fixture: it is the old code the law names as a broken version for the wait
 * rows (“today’s cancel writes cancelled_by_this_save over the description and
 * drops the due time”, “today’s wait writer reads only wait_add_set, so the
 * declared wait is dropped”). It is test code; no product file imports it.
 */
import type { SituationWriteRequest } from "../../shapes/situation_write_request";
import { create_situation_wait_row } from "../../shapes/situation_wait_row";
import {
  PARTNER_WAIT_ADD_SET,
  PARTNER_WAIT_CANCEL_SET,
} from "../../situation_save/change_kind_hearer_map";
import type { SituationSaveTransaction } from "../../situation_store/situation_store_sqlite";

export function write_wait_rows_at_HEAD(input: {
  checked_write: SituationWriteRequest;
  version_number: number;
  transaction: SituationSaveTransaction;
  read_wait_rows: () => unknown[];
}): void {
  const partners = input.checked_write.partners;
  const situation_id = input.checked_write.situation_id;
  const version_number = input.version_number;

  const adds = partners[PARTNER_WAIT_ADD_SET];
  if (Array.isArray(adds)) {
    for (const entry of adds) {
      const add = entry as {
        wait_id: string;
        what_it_waits_on: string;
        what_ends_it: string;
        due_time?: string;
      };
      input.transaction.upsert_wait_row(
        create_situation_wait_row({
          wait_id: add.wait_id,
          situation_id,
          open_or_ended: "open",
          what_it_waits_on: add.what_it_waits_on,
          what_ends_it: add.what_ends_it,
          due_time: add.due_time,
          written_in_version: version_number,
        }),
      );
    }
  }

  const cancels = partners[PARTNER_WAIT_CANCEL_SET];
  if (Array.isArray(cancels)) {
    for (const wait_id of cancels) {
      input.transaction.upsert_wait_row(
        create_situation_wait_row({
          wait_id: String(wait_id),
          situation_id,
          open_or_ended: "ended",
          what_it_waits_on: "cancelled_by_this_save",
          what_ends_it: "cancelled_by_this_save",
          written_in_version: version_number,
        }),
      );
    }
  }
}
