import type { SituationWriteRequest } from "../shapes/situation_write_request";
import {
  create_situation_wait_row,
  type SituationWaitRow,
  type WaitAddNamedOnWrite,
} from "../shapes/situation_wait_row";
import {
  PARTNER_WAIT_ADD_SET,
  PARTNER_WAIT_CANCEL_SET,
} from "./change_kind_hearer_map";
import type { SituationSaveTransaction } from "../situation_store/situation_store_sqlite";

export const PARTNER_WAIT_THE_TOOL_DECLARED = "wait_the_tool_declared";

export type WriteWaitRowsInput = {
  checked_write: SituationWriteRequest;
  version_number: number;
  transaction: SituationSaveTransaction;
  /** The where-the-work-stands this save lands (the proposed value or the tip’s). */
  where_the_work_stands_after?: string;
  /**
   * The waits this situation already holds, read through the store door. A
   * cancel needs the open wait’s own row to keep its description, end
   * condition and due time.
   */
  read_wait_rows: () => SituationWaitRow[];
};

/**
 * Apply wait adds/cancels named on the checked write, in the open transaction.
 * A cancel ends an open wait and keeps its description, end condition and due
 * time, naming the version that ended it (R56). A wait the tool declared is
 * saved with the version that records the step as started (R57).
 * Does not update memory and knowledge’s business-wide waits copy.
 * Does not set wait time-signals.
 */
export function write_wait_rows_for_this_save(input: WriteWaitRowsInput): void {
  const partners = input.checked_write.partners;
  const situation_id = input.checked_write.situation_id;
  const version_number = input.version_number;

  const adds = partners[PARTNER_WAIT_ADD_SET];
  if (Array.isArray(adds)) {
    for (const entry of adds) {
      input.transaction.upsert_wait_row(
        wait_row_from_an_add(entry, situation_id, version_number),
      );
    }
  }

  const declared = partners[PARTNER_WAIT_THE_TOOL_DECLARED];
  if (declared !== undefined) {
    input.transaction.upsert_wait_row(
      wait_row_from_an_add(declared, situation_id, version_number),
    );
  }

  const open_waits = new Map(
    input.read_wait_rows()
      .filter((row) => row.open_or_ended === "open")
      .map((row) => [row.wait_id, row]),
  );

  // R14 / R3: a closing version ends every open wait of this situation, keeping
  // its description, end condition and due time, and naming the ending version.
  const outcome = partners.outcome;
  const is_a_closing_version =
    input.checked_write.change_kind === "completed" ||
    outcome === "continues_in" ||
    input.where_the_work_stands_after === "completed";
  if (is_a_closing_version) {
    for (const open of open_waits.values()) {
      input.transaction.upsert_wait_row(
        create_situation_wait_row({
          wait_id: open.wait_id,
          situation_id,
          open_or_ended: "ended",
          what_it_waits_on: open.what_it_waits_on,
          what_ends_it: open.what_ends_it,
          ...(open.due_time !== undefined ? { due_time: open.due_time } : {}),
          written_in_version: version_number,
          ended_in_version: version_number,
        }),
      );
    }
  }

  // R3: a continues-in close records the outcome and the situation it
  // continues in on the closing version; its link row is an owed write built
  // with the version’s pending rows (link_rows_made_by_this_write).
  if (outcome === "continues_in") {
    const continues_in_situation_id = partners.continues_in_situation_id;
    if (typeof continues_in_situation_id !== "string" || continues_in_situation_id.length === 0) {
      throw new Error(
        `A continues-in close on ${situation_id} must name the situation it continues in.`,
      );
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
      const open = open_waits.get(wait_id);
      if (open === undefined) {
        throw new Error(
          `Wait cancel on situation ${situation_id} names ${wait_id}, which is not open; a wait is never silently created or replaced.`,
        );
      }
      input.transaction.upsert_wait_row(
        create_situation_wait_row({
          wait_id: open.wait_id,
          situation_id,
          open_or_ended: "ended",
          // R56: the description, end condition and due time stay.
          what_it_waits_on: open.what_it_waits_on,
          what_ends_it: open.what_ends_it,
          ...(open.due_time !== undefined ? { due_time: open.due_time } : {}),
          written_in_version: version_number,
          ended_in_version: version_number,
        }),
      );
    }
  }
}

function wait_row_from_an_add(
  entry: unknown,
  situation_id: string,
  version_number: number,
): SituationWaitRow {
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
  return create_situation_wait_row({
    wait_id: add.wait_id,
    situation_id,
    open_or_ended: "open",
    what_it_waits_on: add.what_it_waits_on,
    what_ends_it: add.what_ends_it,
    due_time: add.due_time,
    written_in_version: version_number,
  });
}
