import type { PendingNoticeRow } from "../shapes/shapes_door";
import type { RefusedOrFaultWriteResult } from "../shapes/shapes_door";
import type { SituationWaitRow } from "../shapes/shapes_door";
import type { NumberFirstRecorded, StoredOpenedFor, WhereTheWorkStands } from "../shapes/shapes_door";
import type { SituationVersionRow } from "../shapes/shapes_door";
import { the_content_of_a_version_row } from "../shapes/shapes_door";
import {
  ensure_the_one_row_belongs_to_table,
  the_store_object_has_been_used_before,
  type StoreBelongsToOutcome,
  type StoreReadOutcome,
  type StoreSqlExecutor,
} from "../shapes/shapes_door";
import {
  append_product_evidence_point as append_a_product_evidence_point_row,
  read_product_evidence_points as read_the_product_evidence_point_rows,
  type ProductEvidencePoint,
  type ProductEvidenceRecord,
} from "../review_evidence/product_review_recorder";
import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";
import { where_an_arrival_for_this_situation_should_go } from "./read_where_an_arrival_should_go";
import {
  create_saved_change_entry,
  create_saved_change_record,
  saved_change_value_text,
  type SavedChangeEntry,
  type SavedChangeRecord,
} from "../shapes/shapes_door";
import {
  count_a_send_against_the_budget,
  type CountASendAgainstTheBudgetOutcome,
} from "./count_a_send_against_the_budget";
import {
  store_an_owed_arrival,
  type AnOwedArrivalNoticeKind,
} from "./store_an_owed_arrival";

/** The columns one version row writes, as the record names them. */
function version_row_sql_values(row: SituationVersionRow): Record<string, unknown> {
  return {
    situation_id: row.situation_id,
    version_number: row.version_number,
    built_on_version: row.built_on_version,
    shape_version: row.shape_version,
    idempotency_key: row.idempotency_key,
    written_by: row.written_by,
    change_kind: row.change_kind,
    belongs_to_person_id: row.belongs_to_person_id,
    caused_by_json: row.caused_by,
    numbers_first_recorded_json: row.numbers_first_recorded,
    why: row.why,
    saved_at: row.when,
    where_the_work_stands: row.where_the_work_stands,
    partners_json: row.partners,
    payload_json: row.payload,
    team: row.team ?? "",
  };
}

/** The columns one wait row writes, as the record names them. */
function wait_row_sql_values(row: SituationWaitRow): Record<string, unknown> {
  return {
    wait_id: row.wait_id,
    situation_id: row.situation_id,
    open_or_ended: row.open_or_ended,
    what_it_waits_on: row.what_it_waits_on,
    what_ends_it: row.what_ends_it,
    due_time: row.due_time ?? "",
    written_in_version: row.written_in_version,
    ended_in_version: row.ended_in_version ?? 0,
  };
}

/** The columns one pending row writes, as the record names them. */
function pending_row_sql_values(row: PendingNoticeRow): Record<string, unknown> {
  return {
    situation_id: row.situation_id,
    version_number: row.version_number,
    hearer: row.hearer,
    notice_kind: row.notice_kind,
    from_situation_id: row.from_situation_id ?? "",
    delivered: row.delivered ? 1 : 0,
    attempt_count: row.attempt_count,
    last_try_time: row.last_try_time ?? "",
    last_failure_reason: row.last_failure_reason ?? "",
    next_delivery_try_time: row.next_delivery_try_time ?? "",
  };
}

/**
 * Record each field of a written row: every field of a new row carries new
 * only; a field whose value changed carries both old and new; a field that did
 * not change is not a change and gets no entry.
 */
function record_each_field(input: {
  record: SavedChangeEntry[];
  table: string;
  row: string;
  before: Record<string, unknown> | undefined;
  after: Record<string, unknown>;
}): void {
  for (const [field, value] of Object.entries(input.after)) {
    const old = input.before?.[field];
    if (input.before === undefined) {
      input.record.push(
        create_saved_change_entry({
          table: input.table,
          row: input.row,
          field,
          new: saved_change_value_text(value),
        }),
      );
      continue;
    }
    if (old !== value) {
      input.record.push(
        create_saved_change_entry({
          table: input.table,
          row: input.row,
          field,
          old: saved_change_value_text(old),
          new: saved_change_value_text(value),
        }),
      );
    }
  }
}

/**
 * The Situation store’s door: one object per situation, one private SQLite.
 *
 * Every row lives in this object’s SQLite and is read back from it on the
 * call. There is no cache, so a restarted object reads exactly what the last
 * committed transaction wrote.
 */

export type SituationSaveStepName =
  | "begin_transaction"
  | "append_version_row"
  | "write_wait_rows_for_this_save"
  | "build_and_write_pending_notice_rows"
  | "commit"
  | "rollback";

/**
 * One save’s staged writes. Nothing is in the store until commit; commit
 * applies everything inside one SQLite transaction, or nothing.
 */
export type SituationSaveTransaction = {
  situation_id: string;
  append_version_row: (row: SituationVersionRow) => void;
  upsert_wait_row: (row: SituationWaitRow) => void;
  insert_pending_notice_row: (row: PendingNoticeRow) => void;
  /**
   * Commits every staged row in one transaction and answers the change record.
   * `count_the_send_before_the_rows` runs first inside that same transaction
   * (R16): when it answers a refusal, only the refusal row it stored is kept
   * and no staged row is written; a fault rolls everything back.
   */
  commit: (
    count_the_send_before_the_rows?: () => RefusedOrFaultWriteResult | undefined,
  ) => SavedChangeRecord;
  rollback: () => void;
};

/**
 * The product door other folders may call on the Situation store.
 * The test-only hooks of the old in-memory double are not here.
 */

/** One undelivered notice row as `read_undelivered_notice_rows` lists it (R104). */
export type AnUndeliveredNoticeRow = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  from_situation_id?: string;
  attempt_count: number;
  last_try_time?: string;
  last_failure_reason?: string;
  next_delivery_try_time?: string;
};

/** R37: the read answers the rows, or a typed cannot-read, never an empty list as an error. */
export type ReadUndeliveredNoticeRowsOutcome =
  | { ok: true; rows: AnUndeliveredNoticeRow[] }
  | { ok: false; reason: "cannot_read"; detail: string };

export type TheSituationStoreDoor = {
  read_tip_snapshot_for_situation: (situation_id: string) => TipReadOutcome;
  /** Open wait ids on this situation, for the wait parts check (R50). */
  list_open_wait_ids_for_situation: (situation_id: string) => string[];
  /** R3: where an arrival for this situation should go (itself, or the one it continues in). */
  where_an_arrival_for_this_situation_should_go: (situation_id: string) => string;
  begin_situation_save_transaction: (
    situation_id: string,
  ) => SituationSaveTransaction;
  read_version_row: (
    situation_id: string,
    version_number: number,
  ) => SituationVersionRow | undefined;
  list_version_rows: (situation_id: string) => SituationVersionRow[];
  list_wait_rows: (situation_id: string) => SituationWaitRow[];
  list_open_wait_rows: (situation_id: string) => SituationWaitRow[];
  list_pending_notice_rows: (situation_id: string) => PendingNoticeRow[];
  list_pending_acting_hearers_for_version: (
    situation_id: string,
    version_number: number,
  ) => string[];
  list_pending_freshness_hearers_for_version: (
    situation_id: string,
    version_number: number,
  ) => string[];
  list_undelivered_pending_notice_rows: (
    situation_id: string,
  ) => PendingNoticeRow[];
  /**
   * R104: each undelivered notice row with its hearer, attempt_count, last try
   * time, last failure reason and next try time; a typed cannot-read when the
   * store cannot answer, never an empty list as an error.
   */
  read_undelivered_notice_rows: (
    situation_id: string,
  ) => ReadUndeliveredNoticeRowsOutcome;
  /**
   * R80: count one try that did not deliver, keeping when it ran and why it
   * failed beside attempt_count. A successful try is counted by its mark.
   */
  count_the_failed_try_on_a_pending_notice: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    from_situation_id?: string;
    tried_at: string;
    failure_reason: string;
  }) => { ok: true; attempt_count: number } | { ok: false };
  /** R80: keep the next-try time on every undelivered row of this situation. */
  keep_the_next_delivery_try_time: (input: {
    situation_id: string;
    next_try_time: string;
  }) => void;
  /** R75: clear the stored next-try time when nothing remains. */
  clear_the_next_delivery_try_time: (situation_id: string) => void;
  /** R16: count one send from another situation, or refuse the fourth and store the refusal. */
  count_a_send_against_the_budget: (input: {
    receiving_situation_id: string;
    sending_situation_id: string;
    sent_at: string;
  }) => CountASendAgainstTheBudgetOutcome;
  /** R17: store an owed arrival for this destination’s worker; a repeat is a no-op. */
  store_an_owed_arrival: (input: {
    situation_id: string;
    from_situation_id: string;
    version_number: number;
    notice_kind: AnOwedArrivalNoticeKind;
  }) => { ok: true; already_stored: boolean };
  mark_pending_notice_delivered: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    /** The fifth part of the row’s identity (R85); absent is the empty string. */
    from_situation_id?: string;
  }) => { ok: true; already_marked: boolean } | { ok: false };
  has_open_situation_save_transaction: () => boolean;
  read_current_understanding: (situation_id: string) => string;
  read_belongs_to_person_id: (situation_id: string) => string;
  /**
   * The opened-for record this situation was saved with at version 1, or
   * nothing. It is fixed at version 1 and read before the tip read (R46).
   */
  read_the_stored_opened_for: (
    situation_id: string,
  ) => StoredOpenedFor | undefined;
  /**
   * The situation’s present person: its stored person, or empty. The public
   * read door of R37, used by delivery to find a per-person door. A door that
   * reaches another situation’s object answers a promise.
   */
  read_present_person_for_situation: (
    situation_id: string,
  ) => string | Promise<string>;
  /** R89: append one Level A point beside this situation’s rows. */
  append_product_evidence_point: (
    point: ProductEvidencePoint,
    recorded_at: string,
  ) => { sequence_number: number };
  /** R89/R37: read Level A rows in append order, or a typed cannot-read. */
  read_product_evidence_points: () =>
    | { ok: true; rows: ProductEvidenceRecord[] }
    | { ok: false; reason: "cannot_read"; detail: string };
};

const FRESHNESS_HEARERS = new Set(["person_file", "register"]);

type VersionRowSql = {
  situation_id: string;
  version_number: number;
  built_on_version: number;
  shape_version: number;
  idempotency_key: string;
  written_by: string;
  change_kind: string;
  belongs_to_person_id: string;
  caused_by_json: string;
  numbers_first_recorded_json: string;
  why: string;
  saved_at: string;
  where_the_work_stands: string;
  partners_json: string;
  payload_json: string;
  team: string;
};

type WaitRowSql = {
  wait_id: string;
  situation_id: string;
  open_or_ended: string;
  what_it_waits_on: string;
  what_ends_it: string;
  due_time: string;
  written_in_version: number;
  ended_in_version: number;
};

type PendingRowSql = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  from_situation_id: string;
  delivered: number;
  attempt_count: number;
  last_try_time: string;
  last_failure_reason: string;
  next_delivery_try_time: string;
};

type SituationStateSql = {
  belongs_to_person_id: string;
  team: string;
  current_understanding: string;
  where_the_work_stands: string;
  outcome: string;
  reopened_mark: number;
};

/** Create this store’s tables when the object first wakes. */
export function create_the_situation_store_tables(
  executor: StoreSqlExecutor,
): void {
  executor.run(
    `CREATE TABLE IF NOT EXISTS belongs_to (
       one_row INTEGER PRIMARY KEY CHECK (one_row = 1),
       shop TEXT NOT NULL,
       object_identity TEXT NOT NULL
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS situation_state (
       one_row INTEGER PRIMARY KEY CHECK (one_row = 1),
       belongs_to_person_id TEXT NOT NULL DEFAULT '',
       team TEXT NOT NULL DEFAULT '',
       current_understanding TEXT NOT NULL DEFAULT '',
       where_the_work_stands TEXT NOT NULL DEFAULT '',
       outcome TEXT NOT NULL DEFAULT '',
       reopened_mark INTEGER NOT NULL DEFAULT 0
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS version_rows (
       situation_id TEXT NOT NULL,
       version_number INTEGER NOT NULL,
       built_on_version INTEGER NOT NULL,
       shape_version INTEGER NOT NULL,
       idempotency_key TEXT NOT NULL,
       written_by TEXT NOT NULL,
       change_kind TEXT NOT NULL,
       belongs_to_person_id TEXT NOT NULL DEFAULT '',
       caused_by_json TEXT NOT NULL,
       numbers_first_recorded_json TEXT NOT NULL,
       why TEXT NOT NULL,
       saved_at TEXT NOT NULL,
       where_the_work_stands TEXT NOT NULL,
       partners_json TEXT NOT NULL,
       payload_json TEXT NOT NULL,
       team TEXT NOT NULL DEFAULT '',
       PRIMARY KEY (situation_id, version_number)
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS wait_rows (
       wait_id TEXT PRIMARY KEY,
       situation_id TEXT NOT NULL,
       open_or_ended TEXT NOT NULL,
       what_it_waits_on TEXT NOT NULL,
       what_ends_it TEXT NOT NULL,
       due_time TEXT NOT NULL DEFAULT '',
       written_in_version INTEGER NOT NULL,
       ended_in_version INTEGER NOT NULL DEFAULT 0
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS pending_notice_rows (
       situation_id TEXT NOT NULL,
       version_number INTEGER NOT NULL,
       hearer TEXT NOT NULL,
       notice_kind TEXT NOT NULL,
       from_situation_id TEXT NOT NULL DEFAULT '',
       delivered INTEGER NOT NULL DEFAULT 0,
       attempt_count INTEGER NOT NULL DEFAULT 0,
       last_try_time TEXT NOT NULL DEFAULT '',
       last_failure_reason TEXT NOT NULL DEFAULT '',
       next_delivery_try_time TEXT NOT NULL DEFAULT '',
       PRIMARY KEY (situation_id, version_number, hearer, notice_kind, from_situation_id)
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS send_rows (
       send_number INTEGER PRIMARY KEY AUTOINCREMENT,
       situation_id TEXT NOT NULL,
       from_situation_id TEXT NOT NULL,
       sent_at TEXT NOT NULL,
       outcome TEXT NOT NULL
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS product_evidence_points (
       sequence_number INTEGER PRIMARY KEY AUTOINCREMENT,
       point_kind TEXT NOT NULL,
       point_fields_json TEXT NOT NULL,
       recorded_at TEXT NOT NULL
     )`,
  );
}

const REQUIRED_SITUATION_TABLES: Record<string, string[]> = {
  belongs_to: ["one_row", "shop", "object_identity"],
  situation_state: [
    "one_row",
    "belongs_to_person_id",
    "team",
    "current_understanding",
    "where_the_work_stands",
  ],
  version_rows: [
    "situation_id",
    "version_number",
    "built_on_version",
    "shape_version",
    "idempotency_key",
    "written_by",
    "change_kind",
    "belongs_to_person_id",
    "caused_by_json",
    "numbers_first_recorded_json",
    "why",
    "saved_at",
    "where_the_work_stands",
    "partners_json",
    "payload_json",
  ],
  wait_rows: ["wait_id", "situation_id", "open_or_ended", "written_in_version"],
  pending_notice_rows: [
    "situation_id",
    "version_number",
    "hearer",
    "notice_kind",
    "from_situation_id",
    "delivered",
    "attempt_count",
    "last_try_time",
    "last_failure_reason",
    "next_delivery_try_time",
  ],
  send_rows: [
    "send_number",
    "situation_id",
    "from_situation_id",
    "sent_at",
    "outcome",
  ],
  product_evidence_points: [
    "sequence_number",
    "point_kind",
    "point_fields_json",
    "recorded_at",
  ],
};

/**
 * R28: when the object wakes, it checks its own tables before any request
 * runs. A table that cannot answer is a typed failure, never a wrong answer
 * or an empty list.
 */
export function check_the_situation_store_tables_on_wake(
  executor: StoreSqlExecutor,
): StoreReadOutcome<true> {
  try {
    if (!the_store_object_has_been_used_before(executor)) {
      create_the_situation_store_tables(executor);
    }
    for (const [table, columns] of Object.entries(REQUIRED_SITUATION_TABLES)) {
      const found = executor.read_all<{ name: string }>(
        `PRAGMA table_info(${table})`,
      );
      const names = new Set(found.map((column) => column.name));
      for (const column of columns) {
        if (!names.has(column)) {
          return {
            ok: false,
            reason: "cannot_read",
            detail: `The Situation store’s table ${table} cannot answer: column ${column} is missing.`,
          };
        }
      }
    }
    return { ok: true, value: true };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Situation store’s tables could not be read on wake: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/**
 * R6–R7: write this object’s shop and situation id once, then refuse another
 * shop. The business is fixed by which object runs.
 */
export function ensure_the_situation_store_belongs_to(
  executor: StoreSqlExecutor,
  input: { shop: string; situation_id: string },
): StoreBelongsToOutcome {
  create_the_situation_store_tables(executor);
  return ensure_the_one_row_belongs_to_table(executor, {
    shop: input.shop,
    object_identity: input.situation_id,
  });
}

function parse_json_object(text: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(text);
  return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function version_row_from_sql(row: VersionRowSql): SituationVersionRow {
  return {
    situation_id: row.situation_id,
    version_number: row.version_number,
    built_on_version: row.built_on_version,
    shape_version: row.shape_version,
    idempotency_key: row.idempotency_key,
    written_by: row.written_by as SituationVersionRow["written_by"],
    change_kind: row.change_kind,
    belongs_to_person_id: row.belongs_to_person_id,
    caused_by: parse_json_object(
      row.caused_by_json,
    ) as SituationVersionRow["caused_by"],
    numbers_first_recorded: JSON.parse(
      row.numbers_first_recorded_json,
    ) as NumberFirstRecorded[],
    why: row.why,
    when: row.saved_at,
    where_the_work_stands: row.where_the_work_stands,
    partners: parse_json_object(row.partners_json),
    payload: parse_json_object(row.payload_json),
    team: row.team,
  };
}

function wait_row_from_sql(row: WaitRowSql): SituationWaitRow {
  const wait: SituationWaitRow = {
    wait_id: row.wait_id,
    situation_id: row.situation_id,
    open_or_ended: row.open_or_ended as SituationWaitRow["open_or_ended"],
    what_it_waits_on: row.what_it_waits_on,
    what_ends_it: row.what_ends_it,
    written_in_version: row.written_in_version,
  };
  if (row.due_time.length > 0) {
    wait.due_time = row.due_time;
  }
  if (row.ended_in_version > 0) {
    wait.ended_in_version = row.ended_in_version;
  }
  return wait;
}

function pending_row_from_sql(row: PendingRowSql): PendingNoticeRow {
  const pending: PendingNoticeRow = {
    situation_id: row.situation_id,
    version_number: row.version_number,
    hearer: row.hearer,
    notice_kind: row.notice_kind,
    delivered: row.delivered === 1,
    attempt_count: row.attempt_count,
  };
  if (row.from_situation_id.length > 0) {
    pending.from_situation_id = row.from_situation_id;
  }
  if (row.last_try_time.length > 0) {
    pending.last_try_time = row.last_try_time;
  }
  if (row.last_failure_reason.length > 0) {
    pending.last_failure_reason = row.last_failure_reason;
  }
  if (row.next_delivery_try_time.length > 0) {
    pending.next_delivery_try_time = row.next_delivery_try_time;
  }
  return pending;
}

function read_situation_state(
  executor: StoreSqlExecutor,
): SituationStateSql | undefined {
  return executor.read_one<SituationStateSql>(
    `SELECT belongs_to_person_id, team, current_understanding,
            where_the_work_stands, outcome, reopened_mark
       FROM situation_state WHERE one_row = 1`,
  );
}

/**
 * The tip: newest version, current state, the person it belongs to and the
 * recent finished keys. Read from this object’s rows every time.
 */
export function read_the_tip_snapshot(
  executor: StoreSqlExecutor,
  situation_id: string,
): TipReadOutcome {
  try {
    const newest = executor.read_one<{ newest_version: number | null }>(
      "SELECT MAX(version_number) AS newest_version FROM version_rows WHERE situation_id = ?",
      situation_id,
    );
    const keys = executor.read_all<{
      idempotency_key: string;
      version_number: number;
    }>(
      "SELECT idempotency_key, version_number FROM version_rows WHERE situation_id = ? ORDER BY version_number",
      situation_id,
    );
    const state = read_situation_state(executor);
    const newest_version = newest?.newest_version ?? 0;
    const idempotency_keys_recent = Object.fromEntries(
      keys.map((row) => [row.idempotency_key, row.version_number]),
    );
    let tip: TipSnapshot;
    if (newest_version === 0) {
      tip = {
        has_a_saved_version: false,
        newest_version: 0,
        idempotency_keys_recent,
      };
    } else {
      if (state === undefined || state.where_the_work_stands.length === 0) {
        // A saved situation always has a state (version 1 stores one, R51).
        // A store that cannot answer it is a read that cannot answer (R37),
        // never an empty default.
        return {
          ok: false,
          reason: "store_unavailable",
          detail: `Situation ${situation_id} has saved versions but no readable where-the-work-stands.`,
        };
      }
      tip = {
        has_a_saved_version: true,
        newest_version,
        where_the_work_stands: state.where_the_work_stands as WhereTheWorkStands,
        idempotency_keys_recent,
      };
    }
    // For a key already used: the content it was saved with, so a retry with
    // the same key and a different content is refused (R44).
    const contents: Record<string, string> = {};
    for (const row of executor.read_all<VersionRowSql>(
      "SELECT * FROM version_rows WHERE situation_id = ? ORDER BY version_number",
      situation_id,
    )) {
      contents[row.idempotency_key] = the_content_of_a_version_row(
        version_row_from_sql(row),
      );
    }
    if (Object.keys(contents).length > 0) {
      tip.content_of_recent_keys = contents;
    }
    // A key saved but unfinished: its version still has undelivered owed rows.
    // The retry hands off to finish those writes instead of appending.
    const unfinished = executor.read_all<{
      idempotency_key: string;
      version_number: number;
    }>(
      `SELECT versions.idempotency_key, MIN(versions.version_number) AS version_number
         FROM version_rows versions
         JOIN pending_notice_rows pending
           ON pending.situation_id = versions.situation_id
          AND pending.version_number = versions.version_number
        WHERE versions.situation_id = ? AND pending.delivered = 0
          AND pending.hearer IN ('person_file', 'register')
        GROUP BY versions.idempotency_key
        ORDER BY version_number`,
      situation_id,
    );
    if (unfinished.length > 0) {
      tip.unfinished_owed_writes_by_key = Object.fromEntries(
        unfinished.map((row) => [row.idempotency_key, row.version_number]),
      );
    }
    if (state !== undefined && state.belongs_to_person_id.length > 0) {
      tip.belongs_to_person_id = state.belongs_to_person_id;
    }
    return { ok: true, tip };
  } catch (error) {
    return {
      ok: false,
      reason: "store_unavailable",
      detail: `Tip read failed for situation ${situation_id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

function read_version_rows(
  executor: StoreSqlExecutor,
  situation_id: string,
): VersionRowSql[] {
  return executor.read_all<VersionRowSql>(
    "SELECT * FROM version_rows WHERE situation_id = ? ORDER BY version_number",
    situation_id,
  );
}

function apply_committed_version_to_situation_state(
  executor: StoreSqlExecutor,
  row: SituationVersionRow,
): void {
  const state = read_situation_state(executor);
  if (state === undefined) {
    executor.run(
      `INSERT INTO situation_state
         (one_row, belongs_to_person_id, team, current_understanding,
          where_the_work_stands, outcome, reopened_mark)
       VALUES (1, ?, ?, ?, ?, ?, ?)`,
      row.belongs_to_person_id,
      row.team ?? "",
      typeof row.payload.current_understanding === "string"
        ? row.payload.current_understanding
        : "",
      row.where_the_work_stands,
      typeof row.partners.outcome === "string" ? row.partners.outcome : "",
      row.change_kind === "reopened" ? 1 : 0,
    );
    return;
  }
  executor.run(
    `UPDATE situation_state
        SET belongs_to_person_id = CASE WHEN ? = '' THEN belongs_to_person_id ELSE ? END,
            team = CASE WHEN team = '' THEN ? ELSE team END,
            current_understanding = CASE WHEN ? = '' THEN current_understanding ELSE ? END,
            where_the_work_stands = ?,
            outcome = ?,
            reopened_mark = ?
      WHERE one_row = 1`,
    row.belongs_to_person_id,
    row.belongs_to_person_id,
    row.team ?? "",
    typeof row.payload.current_understanding === "string"
      ? row.payload.current_understanding
      : "",
    typeof row.payload.current_understanding === "string"
      ? row.payload.current_understanding
      : "",
    row.where_the_work_stands,
    // The outcome is this version’s: a reopened version clears it.
    typeof row.partners.outcome === "string" ? row.partners.outcome : "",
    row.change_kind === "reopened" ? 1 : 0,
  );
}

/**
 * Build the product door over one executor. One object handles one save at a
 * time; a second begin while one is open is refused, exactly like the
 * object’s one-at-a-time line.
 */
export function create_the_situation_store_door(
  executor: StoreSqlExecutor,
): TheSituationStoreDoor {
  let open_transaction: SituationSaveTransaction | null = null;

  const door: TheSituationStoreDoor = {
    read_tip_snapshot_for_situation(situation_id) {
      return read_the_tip_snapshot(executor, situation_id);
    },
    list_open_wait_ids_for_situation(situation_id) {
      return door
        .list_open_wait_rows(situation_id)
        .map((wait) => wait.wait_id);
    },
    where_an_arrival_for_this_situation_should_go(situation_id) {
      return where_an_arrival_for_this_situation_should_go({
        situation_id,
        versions: door.list_version_rows(situation_id),
      });
    },
    read_version_row(situation_id, version_number) {
      const row = executor.read_one<VersionRowSql>(
        "SELECT * FROM version_rows WHERE situation_id = ? AND version_number = ?",
        situation_id,
        version_number,
      );
      return row === undefined ? undefined : version_row_from_sql(row);
    },
    list_version_rows(situation_id) {
      return read_version_rows(executor, situation_id).map(version_row_from_sql);
    },
    list_wait_rows(situation_id) {
      return executor
        .read_all<WaitRowSql>(
          "SELECT * FROM wait_rows WHERE situation_id = ? ORDER BY wait_id",
          situation_id,
        )
        .map(wait_row_from_sql);
    },
    list_open_wait_rows(situation_id) {
      return executor
        .read_all<WaitRowSql>(
          "SELECT * FROM wait_rows WHERE situation_id = ? AND open_or_ended = 'open' ORDER BY wait_id",
          situation_id,
        )
        .map(wait_row_from_sql);
    },
    list_pending_notice_rows(situation_id) {
      return executor
        .read_all<PendingRowSql>(
          "SELECT * FROM pending_notice_rows WHERE situation_id = ? ORDER BY version_number, hearer, notice_kind",
          situation_id,
        )
        .map(pending_row_from_sql);
    },
    list_pending_acting_hearers_for_version(situation_id, version_number) {
      return door
        .list_pending_notice_rows(situation_id)
        .filter(
          (row) =>
            row.version_number === version_number &&
            !FRESHNESS_HEARERS.has(row.hearer),
        )
        .map((row) => row.hearer);
    },
    list_pending_freshness_hearers_for_version(situation_id, version_number) {
      return door
        .list_pending_notice_rows(situation_id)
        .filter(
          (row) =>
            row.version_number === version_number &&
            FRESHNESS_HEARERS.has(row.hearer),
        )
        .map((row) => row.hearer);
    },
    list_undelivered_pending_notice_rows(situation_id) {
      return executor
        .read_all<PendingRowSql>(
          "SELECT * FROM pending_notice_rows WHERE situation_id = ? AND delivered = 0 ORDER BY version_number, hearer, notice_kind",
          situation_id,
        )
        .map(pending_row_from_sql);
    },
    read_undelivered_notice_rows(situation_id) {
      try {
        return {
          ok: true,
          rows: executor
            .read_all<PendingRowSql>(
              `SELECT * FROM pending_notice_rows
                WHERE situation_id = ? AND delivered = 0
                ORDER BY version_number, hearer, notice_kind, from_situation_id`,
              situation_id,
            )
            .map(pending_row_from_sql),
        };
      } catch (error) {
        // R37: a store that cannot answer says so; it never answers an empty
        // list as if the situation had no undelivered rows.
        return {
          ok: false,
          reason: "cannot_read",
          detail: `The Situation store could not read the undelivered notice rows of ${situation_id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
      }
    },
    count_the_failed_try_on_a_pending_notice(input) {
      try {
        return executor.with_one_transaction(() => {
          const row = executor.read_one<{ attempt_count: number }>(
            `SELECT attempt_count FROM pending_notice_rows
              WHERE situation_id = ? AND version_number = ? AND hearer = ?
                AND notice_kind = ? AND from_situation_id = ? AND delivered = 0`,
            input.situation_id,
            input.version_number,
            input.hearer,
            input.notice_kind,
            input.from_situation_id ?? "",
          );
          if (row === undefined) {
            return { ok: false as const };
          }
          executor.run(
            `UPDATE pending_notice_rows
                SET attempt_count = attempt_count + 1,
                    last_try_time = ?,
                    last_failure_reason = ?
              WHERE situation_id = ? AND version_number = ? AND hearer = ?
                AND notice_kind = ? AND from_situation_id = ? AND delivered = 0`,
            input.tried_at,
            input.failure_reason,
            input.situation_id,
            input.version_number,
            input.hearer,
            input.notice_kind,
            input.from_situation_id ?? "",
          );
          return { ok: true as const, attempt_count: row.attempt_count + 1 };
        });
      } catch {
        return { ok: false };
      }
    },
    keep_the_next_delivery_try_time(input) {
      executor.run(
        `UPDATE pending_notice_rows SET next_delivery_try_time = ?
          WHERE situation_id = ? AND delivered = 0`,
        input.next_try_time,
        input.situation_id,
      );
    },
    clear_the_next_delivery_try_time(situation_id) {
      executor.run(
        `UPDATE pending_notice_rows SET next_delivery_try_time = ''
          WHERE situation_id = ? AND delivered = 0`,
        situation_id,
      );
    },
    count_a_send_against_the_budget(input) {
      return count_a_send_against_the_budget({
        executor,
        receiving_situation_id: input.receiving_situation_id,
        sending_situation_id: input.sending_situation_id,
        sent_at: input.sent_at,
      });
    },
    store_an_owed_arrival(input) {
      return store_an_owed_arrival({
        executor,
        situation_id: input.situation_id,
        from_situation_id: input.from_situation_id,
        version_number: input.version_number,
        notice_kind: input.notice_kind,
      });
    },
    mark_pending_notice_delivered(input) {
      try {
        // The row is the one the five-part key names (R85), so two owed
        // arrivals of one version, differing only in origin, mark apart.
        const row = executor.read_one<{ delivered: number; attempt_count: number }>(
          `SELECT delivered, attempt_count FROM pending_notice_rows
            WHERE situation_id = ? AND version_number = ? AND hearer = ? AND notice_kind = ? AND from_situation_id = ?`,
          input.situation_id,
          input.version_number,
          input.hearer,
          input.notice_kind,
          input.from_situation_id ?? "",
        );
        if (row === undefined) {
          return { ok: false };
        }
        if (row.delivered === 1) {
          return { ok: true, already_marked: true };
        }
        executor.run(
          `UPDATE pending_notice_rows SET delivered = 1, attempt_count = attempt_count + 1
            WHERE situation_id = ? AND version_number = ? AND hearer = ? AND notice_kind = ? AND from_situation_id = ?`,
          input.situation_id,
          input.version_number,
          input.hearer,
          input.notice_kind,
          input.from_situation_id ?? "",
        );
        return { ok: true, already_marked: false };
      } catch {
        return { ok: false };
      }
    },
    has_open_situation_save_transaction() {
      return open_transaction !== null;
    },
    read_current_understanding(situation_id) {
      const state = read_situation_state(executor);
      if (state !== undefined) {
        return state.current_understanding;
      }
      const versions = read_version_rows(executor, situation_id);
      for (let index = versions.length - 1; index >= 0; index -= 1) {
        const payload = parse_json_object(versions[index]!.payload_json);
        if (typeof payload.current_understanding === "string") {
          return payload.current_understanding;
        }
      }
      return "";
    },
    read_belongs_to_person_id(situation_id) {
      const state = read_situation_state(executor);
      if (state !== undefined && state.belongs_to_person_id.length > 0) {
        return state.belongs_to_person_id;
      }
      const versions = read_version_rows(executor, situation_id);
      for (let index = versions.length - 1; index >= 0; index -= 1) {
        const person = versions[index]!.belongs_to_person_id;
        if (person.length > 0) {
          return person;
        }
      }
      return "";
    },
    read_the_stored_opened_for(situation_id) {
      // The opened-for record is fixed at version 1, so version 1 is read and
      // no later version can change it (R46).
      const version_one = executor.read_one<{ partners_json: string }>(
        "SELECT partners_json FROM version_rows WHERE situation_id = ? AND version_number = 1",
        situation_id,
      );
      if (version_one === undefined) {
        return undefined;
      }
      const partners = parse_json_object(version_one.partners_json);
      const text = (field: string): string =>
        typeof partners[field] === "string" ? partners[field] : "";
      const opened_for = {
        opened_for_reason: text("opened_for_reason"),
        opened_for_situation_id: text("opened_for_situation_id"),
        opened_for_request_id: text("opened_for_request_id"),
        opened_for_question: text("opened_for_question"),
        opened_for_deadline: text("opened_for_deadline"),
      };
      const is_an_opened_for_situation =
        opened_for.opened_for_reason.length > 0 ||
        opened_for.opened_for_situation_id.length > 0;
      return is_an_opened_for_situation ? opened_for : undefined;
    },
    read_present_person_for_situation(situation_id) {
      return door.read_belongs_to_person_id(situation_id);
    },
    append_product_evidence_point(point, recorded_at) {
      return append_a_product_evidence_point_row(executor, point, recorded_at);
    },
    read_product_evidence_points() {
      try {
        return {
          ok: true,
          rows: read_the_product_evidence_point_rows(executor),
        };
      } catch (error) {
        return {
          ok: false,
          reason: "cannot_read",
          detail: `The Situation store could not read its Level A rows: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
      }
    },
    begin_situation_save_transaction(situation_id) {
      if (open_transaction !== null) {
        throw new Error(
          `A situation save transaction is already open for ${open_transaction.situation_id}; one situation store handles one save at a time.`,
        );
      }
      const staged_versions: SituationVersionRow[] = [];
      const staged_waits: SituationWaitRow[] = [];
      const staged_pending: PendingNoticeRow[] = [];
      let active = true;

      const transaction: SituationSaveTransaction = {
        situation_id,
        append_version_row(row) {
          if (!active) {
            throw new Error(
              `Situation save transaction for ${situation_id} is no longer open.`,
            );
          }
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Append version refused: row situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          staged_versions.push(row);
        },
        upsert_wait_row(row) {
          if (!active) {
            throw new Error(
              `Situation save transaction for ${situation_id} is no longer open.`,
            );
          }
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Wait row refused: situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          staged_waits.push(row);
        },
        insert_pending_notice_row(row) {
          if (!active) {
            throw new Error(
              `Situation save transaction for ${situation_id} is no longer open.`,
            );
          }
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Pending notice refused: situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          staged_pending.push(row);
        },
        commit(count_the_send_before_the_rows?): SavedChangeRecord {
          if (!active) {
            throw new Error(
              `Situation save transaction for ${situation_id} is no longer open.`,
            );
          }
          const record: SavedChangeEntry[] = [];
          try {
            executor.with_one_transaction(() => {
            if (count_the_send_before_the_rows !== undefined) {
              const refusal = count_the_send_before_the_rows();
              if (refusal !== undefined) {
                // R16: the count refused and stored its refusal row. The save
                // writes nothing, and this transaction keeps only that row.
                return;
              }
            }
            for (const row of staged_versions) {
              const key = `${row.situation_id}:${row.version_number}`;
              for (const [field, value] of Object.entries(version_row_sql_values(row))) {
                record.push(
                  create_saved_change_entry({
                    table: "version_rows",
                    row: key,
                    field,
                    new: saved_change_value_text(value),
                  }),
                );
              }
              executor.run(
                `INSERT INTO version_rows
                   (situation_id, version_number, built_on_version, shape_version,
                    idempotency_key, written_by, change_kind, belongs_to_person_id,
                    caused_by_json, numbers_first_recorded_json, why, saved_at,
                    where_the_work_stands, partners_json, payload_json, team)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                row.situation_id,
                row.version_number,
                row.built_on_version,
                row.shape_version,
                row.idempotency_key,
                row.written_by,
                row.change_kind,
                row.belongs_to_person_id,
                JSON.stringify(row.caused_by),
                JSON.stringify(row.numbers_first_recorded),
                row.why,
                row.when,
                row.where_the_work_stands,
                JSON.stringify(row.partners),
                JSON.stringify(row.payload),
                row.team ?? "",
              );
            }
            for (const wait of staged_waits) {
              const before = executor.read_one<WaitRowSql>(
                "SELECT * FROM wait_rows WHERE wait_id = ?",
                wait.wait_id,
              );
              record_each_field({
                record,
                table: "wait_rows",
                row: wait.wait_id,
                before: before as unknown as Record<string, unknown> | undefined,
                after: wait_row_sql_values(wait),
              });
              executor.run(
                `INSERT INTO wait_rows
                   (wait_id, situation_id, open_or_ended, what_it_waits_on,
                    what_ends_it, due_time, written_in_version, ended_in_version)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(wait_id) DO UPDATE SET
                   open_or_ended = excluded.open_or_ended,
                   what_it_waits_on = excluded.what_it_waits_on,
                   what_ends_it = excluded.what_ends_it,
                   due_time = excluded.due_time,
                   written_in_version = excluded.written_in_version,
                   ended_in_version = excluded.ended_in_version`,
                wait.wait_id,
                wait.situation_id,
                wait.open_or_ended,
                wait.what_it_waits_on,
                wait.what_ends_it,
                wait.due_time ?? "",
                wait.written_in_version,
                wait.ended_in_version ?? 0,
              );
            }
            for (const pending of staged_pending) {
              // The row’s identity (R85): the fifth part, the origin, is named
              // only when the row has one, so an ordinary row keeps its label
              // and two owed arrivals of one version are two rows.
              const from_situation_id = pending.from_situation_id ?? "";
              const key = `${pending.situation_id}:${pending.version_number}:${pending.hearer}:${pending.notice_kind}${
                from_situation_id.length > 0 ? `:${from_situation_id}` : ""
              }`;
              for (const [field, value] of Object.entries(pending_row_sql_values(pending))) {
                record.push(
                  create_saved_change_entry({
                    table: "pending_notice_rows",
                    row: key,
                    field,
                    new: saved_change_value_text(value),
                  }),
                );
              }
              executor.run(
                `INSERT INTO pending_notice_rows
                   (situation_id, version_number, hearer, notice_kind,
                    from_situation_id, delivered, attempt_count, last_try_time,
                    last_failure_reason, next_delivery_try_time)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                pending.situation_id,
                pending.version_number,
                pending.hearer,
                pending.notice_kind,
                pending.from_situation_id ?? "",
                pending.delivered ? 1 : 0,
                pending.attempt_count,
                pending.last_try_time ?? "",
                pending.last_failure_reason ?? "",
                pending.next_delivery_try_time ?? "",
              );
            }
            for (const row of staged_versions) {
              const before = read_situation_state(executor);
              apply_committed_version_to_situation_state(executor, row);
              const after = read_situation_state(executor);
              record_each_field({
                record,
                table: "situation_state",
                row: "1",
                before: before as unknown as Record<string, unknown> | undefined,
                after: after as unknown as Record<string, unknown>,
              });
            }
            });
          } finally {
            active = false;
            open_transaction = null;
            staged_versions.length = 0;
            staged_waits.length = 0;
            staged_pending.length = 0;
          }
          return create_saved_change_record(record);
        },
        rollback() {
          if (!active) return;
          active = false;
          open_transaction = null;
          staged_versions.length = 0;
          staged_waits.length = 0;
          staged_pending.length = 0;
        },
      };
      open_transaction = transaction;
      return transaction;
    },
  };
  return door;
}

export {
  read_tip_snapshot_for_situation,
  copy_tip_snapshot,
  create_in_memory_situation_tip_store,
  type SituationTipStoreDoor,
} from "./read_tip_snapshot_for_situation";
export type { TipSnapshot, TipReadOutcome } from "./tip_snapshot";
export {
  create_in_memory_situation_store_for_save,
  type SituationStoreForSaveDoor,
} from "./situation_store_for_save";
export * from "./look_at_another_situation";
export { where_an_arrival_for_this_situation_should_go } from "./read_where_an_arrival_should_go";
export type { AnOwedArrivalNoticeKind } from "./store_an_owed_arrival";
export {
  count_a_send_against_the_budget,
  the_most_sends_between_one_pair_in_a_day,
  the_send_budget_window_in_milliseconds,
  type CountASendAgainstTheBudgetOutcome,
  type CountASendAgainstTheBudgetInput,
} from "./count_a_send_against_the_budget";
