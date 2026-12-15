import type { SituationWriteRequest } from "../shapes/situation_write_request";
import {
  create_situation_wait_row,
  type WaitAddNamedOnWrite,
} from "../shapes/situation_wait_row";
import {
  PARTNER_WAIT_ADD_SET,
  PARTNER_WAIT_CANCEL_SET,
} from "./change_kind_hearer_map";
import type { SituationSaveTransaction } from "../situation_store/situation_store_for_save";

export type WriteWaitRowsInput = {
  checked_write: SituationWriteRequest;
  version_number: number;
  transaction: SituationSaveTransaction;
};

/**
 * Apply wait adds/cancels named on the checked write, in the open transaction.
 * Does not update memory and knowledge’s business-wide waits copy.
 * Does not set wait time-signals.
 */
export function write_wait_rows_for_this_save(
  input: WriteWaitRowsInput,
): void {
  const partners = input.checked_write.partners;
  const situation_id = input.checked_write.situation_id;
  const version_number = input.version_number;

  const adds = partners[PARTNER_WAIT_ADD_SET];
  if (Array.isArray(adds)) {
    for (const entry of adds) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(
          `Wait add on situation ${situation_id} must be an object naming wait_id and what it waits on.`,
        );
      }
      const add = entry as WaitAddNamedOnWrite;
      if (
        typeof add.wait_id !== "string" ||
        add.wait_id.length === 0 ||
        typeof add.what_it_waits_on !== "string" ||
        typeof add.what_ends_it !== "string"
      ) {
        throw new Error(
          `Wait add on situation ${situation_id} is missing wait_id, what_it_waits_on, or what_ends_it.`,
        );
      }
      const row = create_situation_wait_row({
        wait_id: add.wait_id,
        situation_id,
        open_or_ended: "open",
        what_it_waits_on: add.what_it_waits_on,
        what_ends_it: add.what_ends_it,
        due_time: add.due_time,
        written_in_version: version_number,
      });
      input.transaction.upsert_wait_row(row);
    }
  }

  const cancels = partners[PARTNER_WAIT_CANCEL_SET];
  if (Array.isArray(cancels)) {
    for (const wait_id of cancels) {
      if (typeof wait_id !== "string" || wait_id.length === 0) {
        throw new Error(
          `Wait cancel on situation ${situation_id} must name a non-empty wait_id.`,
        );
      }
      input.transaction.upsert_wait_row(
        create_situation_wait_row({
          wait_id,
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
