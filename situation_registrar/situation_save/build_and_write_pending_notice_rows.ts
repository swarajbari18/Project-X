import { create_pending_notice_row } from "../shapes/pending_notice_row";
import type { SituationWriteRequest } from "../shapes/situation_write_request";
import type { SituationSaveTransaction } from "../situation_store/situation_store_sqlite";
import {
  HEARER_CONVERSATION_MANAGER,
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  hearer_name_for_writer_part,
  NOTICE_KIND_BELONGS_TO_PERSON_FILE_FRESHNESS,
  NOTICE_KIND_REGISTER_CREATED_ROW,
  NOTICE_KIND_REGISTER_LINK_ROW,
  NOTICE_KIND_REGISTER_NUMBER_FRESHNESS,
} from "./change_kind_hearer_map";

export type BuildPendingNoticeRowsInput = {
  checked_write: SituationWriteRequest;
  version_number: number;
  transaction: SituationSaveTransaction;
  /** The situation’s stored person, when the write names none. */
  tip_belongs_to_person_id?: string;
  /** The tip’s newest version: a first version (0) is never an accept. */
  tip_newest_version?: number;
  /**
   * Whether the situation has a person at all (the tip's or the write's).
   * Product callers pass nothing and it is read from the version; a gate row
   * passes a wrong fact to prove the row catches the broken version the law
   * names ("the row is written whatever the person").
   */
  situation_has_a_person?: boolean;
  /** The link rows this save makes (read from the appended version). */
  link_rows_made?: {
    first_situation_id: string;
    second_situation_id: string;
    reason: string;
    signal: string;
  }[];
  /**
   * The change-kind → hearer map. The real map is the default; a gate row
   * passes the map at HEAD to prove the hearer rows catch it. It is given the
   * situation’s stored opened-for reason, never the present write’s partners.
   */
  hearers_for: (
    write: SituationWriteRequest,
    stored_opened_for_reason: string | undefined,
  ) => string[] | null;
  /** The situation’s stored opened-for reason (fixed at version 1), for H9. */
  stored_opened_for_reason?: string;
};

/** The link rows a save makes, from its partners. */
export function link_rows_made_by_this_write(
  write: SituationWriteRequest,
): {
  first_situation_id: string;
  second_situation_id: string;
  reason: string;
  signal: string;
}[] {
  const rows = write.partners.link_rows;
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
    .map((row) => ({
      first_situation_id: write.situation_id,
      second_situation_id: String(row.other_situation_id ?? ""),
      reason: String(row.reason ?? ""),
      signal: String(row.signal ?? ""),
    }))
    .concat(
      // R3: a continues-in close owes its continues-in link row.
      write.partners.outcome === "continues_in" &&
        typeof write.partners.continues_in_situation_id === "string"
        ? [
            {
              first_situation_id: write.situation_id,
              second_situation_id: String(write.partners.continues_in_situation_id),
              reason: "continues in",
              signal: "closing version",
            },
          ]
        : [],
    );
}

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
  const acting = input.hearers_for(write, input.stored_opened_for_reason);
  if (acting === null) {
    throw new Error(
      `Checked write change_kind ${write.change_kind} has no acting-hearer map row on this situation save path; author allow and the hearer map must stay aligned.`,
    );
  }

  const writer_hearer = hearer_name_for_writer_part(write.written_by);

  // The person this situation belongs to at the version being saved.
  const person_at_this_version =
    write.belongs_to_person_id ?? input.tip_belongs_to_person_id ?? "";
  // The accept version: the tip exists, has no person, and this version names
  // one. A first version that already names its person is not an accept.
  const is_the_accept_version =
    (input.tip_newest_version ?? 0) > 0 &&
    (input.tip_belongs_to_person_id ?? "").length === 0 &&
    (write.belongs_to_person_id ?? "").length > 0;

  // Decide the hearer set first, then insert (R85): no conversation manager
  // row while the situation has no person at this version; the accept always
  // has exactly one, for the person it assigns.
  const situation_has_a_person =
    input.situation_has_a_person ?? person_at_this_version.length > 0;
  const hearers = new Set(acting);
  if (!situation_has_a_person) {
    hearers.delete(HEARER_CONVERSATION_MANAGER);
  }
  if (is_the_accept_version) {
    hearers.add(HEARER_CONVERSATION_MANAGER);
  }

  for (const hearer of hearers) {
    // Omit the writer as an acting hearer, except the accept’s conversation
    // manager row, which is written whoever wrote it.
    if (
      hearer === writer_hearer &&
      !(is_the_accept_version && hearer === HEARER_CONVERSATION_MANAGER)
    ) {
      continue;
    }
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

  // Freshness destinations: the person-file copy when the situation has a
  // person, and the created row for a newly created situation; register when
  // numbers_first_recorded is non-empty.
  if (situation_has_a_person) {
    input.transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: write.situation_id,
        version_number,
        hearer: HEARER_PERSON_FILE,
        notice_kind: NOTICE_KIND_BELONGS_TO_PERSON_FILE_FRESHNESS,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }

  // The created Situation row: written at creation and kept up to date on
  // every save (its open flag follows a completed or reopened save, R20).
  {
    input.transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: write.situation_id,
        version_number,
        hearer: HEARER_REGISTER,
        notice_kind: NOTICE_KIND_REGISTER_CREATED_ROW,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }

  // The link rows this save makes: one pending row marks the version's links
  // as owed (the rows themselves are read from the version when written), so
  // a save with several links still holds one pending row per key.
  if ((input.link_rows_made ?? link_rows_made_by_this_write(write)).length > 0) {
    input.transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: write.situation_id,
        version_number,
        hearer: HEARER_REGISTER,
        notice_kind: NOTICE_KIND_REGISTER_LINK_ROW,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }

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
