import type { PendingNoticeRow } from "../shapes/pending_notice_row";
import type { SituationWaitRow } from "../shapes/situation_wait_row";
import type { NumberFirstRecorded, WhereTheWorkStands } from "../shapes/situation_write_request";
import type { SituationVersionRow } from "../shapes/version_row_contract";
import {
  ensure_the_one_row_belongs_to_table,
  the_store_object_has_been_used_before,
  type StoreBelongsToOutcome,
  type StoreReadOutcome,
  type StoreSqlExecutor,
} from "../shapes/store_sql_executor";
import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";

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
  commit: () => void;
  rollback: () => void;
};

/**
 * The product door other folders may call on the Situation store.
 * The test-only hooks of the old in-memory double are not here.
 */
export type TheSituationStoreDoor = {
  read_tip_snapshot_for_situation: (situation_id: string) => TipReadOutcome;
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
  mark_pending_notice_delivered: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
  }) => { ok: true; already_marked: boolean } | { ok: false };
  has_open_situation_save_transaction: () => boolean;
  read_current_understanding: (situation_id: string) => string;
  read_belongs_to_person_id: (situation_id: string) => string;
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
};

type PendingRowSql = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  delivered: number;
  attempt_count: number;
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
       written_in_version INTEGER NOT NULL
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS pending_notice_rows (
       situation_id TEXT NOT NULL,
       version_number INTEGER NOT NULL,
       hearer TEXT NOT NULL,
       notice_kind TEXT NOT NULL,
       delivered INTEGER NOT NULL DEFAULT 0,
       attempt_count INTEGER NOT NULL DEFAULT 0,
       PRIMARY KEY (situation_id, version_number, hearer, notice_kind)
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
    "delivered",
    "attempt_count",
  ],
  send_rows: [
    "send_number",
    "situation_id",
    "from_situation_id",
    "sent_at",
    "outcome",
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
  return wait;
}

function pending_row_from_sql(row: PendingRowSql): PendingNoticeRow {
  return {
    situation_id: row.situation_id,
    version_number: row.version_number,
    hearer: row.hearer,
    notice_kind: row.notice_kind,
    delivered: row.delivered === 1,
    attempt_count: row.attempt_count,
  };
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
    const tip: TipSnapshot = {
      newest_version: newest?.newest_version ?? 0,
      idempotency_keys_recent: Object.fromEntries(
        keys.map((row) => [row.idempotency_key, row.version_number]),
      ),
    };
    if (state !== undefined && state.where_the_work_stands.length > 0) {
      tip.where_the_work_stands =
        state.where_the_work_stands as WhereTheWorkStands;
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
            outcome = CASE WHEN ? = '' THEN outcome ELSE ? END,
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
    typeof row.partners.outcome === "string" ? row.partners.outcome : "",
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
    mark_pending_notice_delivered(input) {
      try {
        const row = executor.read_one<{ delivered: number; attempt_count: number }>(
          `SELECT delivered, attempt_count FROM pending_notice_rows
            WHERE situation_id = ? AND version_number = ? AND hearer = ? AND notice_kind = ?`,
          input.situation_id,
          input.version_number,
          input.hearer,
          input.notice_kind,
        );
        if (row === undefined) {
          return { ok: false };
        }
        if (row.delivered === 1) {
          return { ok: true, already_marked: true };
        }
        executor.run(
          `UPDATE pending_notice_rows SET delivered = 1, attempt_count = attempt_count + 1
            WHERE situation_id = ? AND version_number = ? AND hearer = ? AND notice_kind = ?`,
          input.situation_id,
          input.version_number,
          input.hearer,
          input.notice_kind,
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
        commit() {
          if (!active) {
            throw new Error(
              `Situation save transaction for ${situation_id} is no longer open.`,
            );
          }
          try {
            executor.with_one_transaction(() => {
            for (const row of staged_versions) {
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
              executor.run(
                `INSERT INTO wait_rows
                   (wait_id, situation_id, open_or_ended, what_it_waits_on,
                    what_ends_it, due_time, written_in_version)
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(wait_id) DO UPDATE SET
                   open_or_ended = excluded.open_or_ended,
                   what_it_waits_on = excluded.what_it_waits_on,
                   what_ends_it = excluded.what_ends_it,
                   due_time = excluded.due_time,
                   written_in_version = excluded.written_in_version`,
                wait.wait_id,
                wait.situation_id,
                wait.open_or_ended,
                wait.what_it_waits_on,
                wait.what_ends_it,
                wait.due_time ?? "",
                wait.written_in_version,
              );
            }
            for (const pending of staged_pending) {
              executor.run(
                `INSERT INTO pending_notice_rows
                   (situation_id, version_number, hearer, notice_kind, delivered, attempt_count)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                pending.situation_id,
                pending.version_number,
                pending.hearer,
                pending.notice_kind,
                pending.delivered ? 1 : 0,
                pending.attempt_count,
              );
            }
            for (const row of staged_versions) {
              apply_committed_version_to_situation_state(executor, row);
            }
            });
          } finally {
            active = false;
            open_transaction = null;
            staged_versions.length = 0;
            staged_waits.length = 0;
            staged_pending.length = 0;
          }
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
