import type { NumberFirstRecorded } from "../shapes/situation_write_request";
import {
  ensure_the_one_row_belongs_to_table,
  the_store_object_has_been_used_before,
  type StoreBelongsToOutcome,
  type StoreReadOutcome,
  type StoreSqlExecutor,
} from "../shapes/store_sql_executor";

/**
 * The Person file store’s door: one object per person, one private SQLite.
 *
 * Truth: the person’s own record. Copy: that person’s own situations, one row
 * per situation, each holding the highest version this file has taken in.
 */

export type ThePersonFileRecord = {
  person_id: string;
  name: string;
  language: string;
  preferences: Record<string, unknown>;
  relationship: string;
  addresses: string[];
};

export type ThePersonFileSituationCopy = {
  situation_id: string;
  version_held: number;
  kind_of_last_change: string;
  status: string;
  last_movement_time: string;
  numbers: NumberFirstRecorded[];
  waits: string[];
  questions_asked_of_this_person: string[];
  current_understanding: string;
  closed_or_open: "open" | "closed";
};

export type ThePersonFileRead = {
  record: ThePersonFileRecord;
  per_situation: ThePersonFileSituationCopy[];
};

export type WriteOneSituationVersionIntoThePersonFileInput = {
  person_id: string;
  situation_id: string;
  version_number: number;
  kind_of_last_change: string;
  status: string;
  last_movement_time: string;
  numbers: NumberFirstRecorded[];
  waits: string[];
  questions_asked_of_this_person: string[];
  current_understanding: string;
  closed_or_open: "open" | "closed";
};

export type PersonFileWriteOutcome =
  | { ok: true; already_held: boolean }
  | { ok: false; reason: "cannot_write" };

type PersonRecordSql = {
  name: string;
  language: string;
  preferences_json: string;
  relationship: string;
};

type SituationCopySql = {
  situation_id: string;
  version_held: number;
  kind_of_last_change: string;
  status: string;
  last_movement_time: string;
  numbers_json: string;
  waits_json: string;
  questions_asked_json: string;
  current_understanding: string;
  closed_or_open: string;
};

/** Create this store’s tables when the object first wakes. */
export function create_the_person_file_store_tables(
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
    `CREATE TABLE IF NOT EXISTS person_record (
       one_row INTEGER PRIMARY KEY CHECK (one_row = 1),
       name TEXT NOT NULL DEFAULT '',
       language TEXT NOT NULL DEFAULT '',
       preferences_json TEXT NOT NULL DEFAULT '{}',
       relationship TEXT NOT NULL DEFAULT 'unknown'
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS addresses (
       address TEXT PRIMARY KEY
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS per_situation (
       situation_id TEXT PRIMARY KEY,
       version_held INTEGER NOT NULL,
       kind_of_last_change TEXT NOT NULL DEFAULT '',
       status TEXT NOT NULL DEFAULT '',
       last_movement_time TEXT NOT NULL DEFAULT '',
       numbers_json TEXT NOT NULL DEFAULT '[]',
       waits_json TEXT NOT NULL DEFAULT '[]',
       questions_asked_json TEXT NOT NULL DEFAULT '[]',
       current_understanding TEXT NOT NULL DEFAULT '',
       closed_or_open TEXT NOT NULL DEFAULT 'open'
     )`,
  );
}

const REQUIRED_PERSON_FILE_TABLES: Record<string, string[]> = {
  belongs_to: ["one_row", "shop", "object_identity"],
  person_record: ["one_row", "name", "language", "preferences_json", "relationship"],
  addresses: ["address"],
  per_situation: ["situation_id", "version_held", "current_understanding"],
};

/** R28: check the object’s own tables when it wakes, before any request. */
export function check_the_person_file_store_tables_on_wake(
  executor: StoreSqlExecutor,
): StoreReadOutcome<true> {
  try {
    if (!the_store_object_has_been_used_before(executor)) {
      create_the_person_file_store_tables(executor);
    }
    for (const [table, columns] of Object.entries(REQUIRED_PERSON_FILE_TABLES)) {
      const found = executor.read_all<{ name: string }>(
        `PRAGMA table_info(${table})`,
      );
      const names = new Set(found.map((column) => column.name));
      for (const column of columns) {
        if (!names.has(column)) {
          return {
            ok: false,
            reason: "cannot_read",
            detail: `The Person file store’s table ${table} cannot answer: column ${column} is missing.`,
          };
        }
      }
    }
    return { ok: true, value: true };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Person file store’s tables could not be read on wake: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** R6–R7: this object’s shop and person id, written once, other shops refused. */
export function ensure_the_person_file_store_belongs_to(
  executor: StoreSqlExecutor,
  input: { shop: string; person_id: string },
): StoreBelongsToOutcome {
  create_the_person_file_store_tables(executor);
  return ensure_the_one_row_belongs_to_table(executor, {
    shop: input.shop,
    object_identity: input.person_id,
  });
}

/**
 * Take in one situation’s version. A copy keeps the highest version it has
 * seen: a late older version changes nothing, and a second write of the same
 * version is harmless.
 */
export function write_one_situation_version_into_the_person_file(
  executor: StoreSqlExecutor,
  input: WriteOneSituationVersionIntoThePersonFileInput,
): PersonFileWriteOutcome {
  try {
    const existing = executor.read_one<{ version_held: number }>(
      "SELECT version_held FROM per_situation WHERE situation_id = ?",
      input.situation_id,
    );
    if (existing !== undefined) {
      if (existing.version_held >= input.version_number) {
        return { ok: true, already_held: existing.version_held === input.version_number };
      }
      executor.run(
        `UPDATE per_situation
            SET version_held = ?, kind_of_last_change = ?, status = ?,
                last_movement_time = ?, numbers_json = ?, waits_json = ?,
                questions_asked_json = ?, current_understanding = ?,
                closed_or_open = ?
          WHERE situation_id = ?`,
        input.version_number,
        input.kind_of_last_change,
        input.status,
        input.last_movement_time,
        JSON.stringify(input.numbers),
        JSON.stringify(input.waits),
        JSON.stringify(input.questions_asked_of_this_person),
        input.current_understanding,
        input.closed_or_open,
        input.situation_id,
      );
      return { ok: true, already_held: false };
    }
    executor.run(
      `INSERT INTO per_situation
         (situation_id, version_held, kind_of_last_change, status,
          last_movement_time, numbers_json, waits_json, questions_asked_json,
          current_understanding, closed_or_open)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.situation_id,
      input.version_number,
      input.kind_of_last_change,
      input.status,
      input.last_movement_time,
      JSON.stringify(input.numbers),
      JSON.stringify(input.waits),
      JSON.stringify(input.questions_asked_of_this_person),
      input.current_understanding,
      input.closed_or_open,
    );
    return { ok: true, already_held: false };
  } catch {
    return { ok: false, reason: "cannot_write" };
  }
}

/** The version this file holds for one situation, or undefined. */
export function read_the_version_held_for_a_situation(
  executor: StoreSqlExecutor,
  situation_id: string,
): StoreReadOutcome<number | undefined> {
  try {
    const row = executor.read_one<{ version_held: number }>(
      "SELECT version_held FROM per_situation WHERE situation_id = ?",
      situation_id,
    );
    return { ok: true, value: row?.version_held };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Person file store could not read its held version for ${situation_id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** Situations this person file has taken a version in for. */
export function read_the_situation_ids_written_for_the_person(
  executor: StoreSqlExecutor,
): StoreReadOutcome<string[]> {
  try {
    const rows = executor.read_all<{ situation_id: string }>(
      "SELECT situation_id FROM per_situation ORDER BY situation_id",
    );
    return { ok: true, value: rows.map((row) => row.situation_id) };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Person file store could not list its situations: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** The person’s record and the copies of that person’s own situations. */
export function read_the_person_file(
  executor: StoreSqlExecutor,
): StoreReadOutcome<ThePersonFileRead> {
  try {
    const record = executor.read_one<PersonRecordSql>(
      "SELECT name, language, preferences_json, relationship FROM person_record WHERE one_row = 1",
    );
    const copies = executor.read_all<SituationCopySql>(
      "SELECT * FROM per_situation ORDER BY situation_id",
    );
    const addresses = executor
      .read_all<{ address: string }>("SELECT address FROM addresses ORDER BY address")
      .map((row) => row.address);
    return {
      ok: true,
      value: {
        record: {
          person_id: "",
          name: record?.name ?? "",
          language: record?.language ?? "",
          preferences: record === undefined ? {} : JSON.parse(record.preferences_json),
          relationship: record?.relationship ?? "unknown",
          addresses,
        },
        per_situation: copies.map((row) => ({
          situation_id: row.situation_id,
          version_held: row.version_held,
          kind_of_last_change: row.kind_of_last_change,
          status: row.status,
          last_movement_time: row.last_movement_time,
          numbers: JSON.parse(row.numbers_json),
          waits: JSON.parse(row.waits_json),
          questions_asked_of_this_person: JSON.parse(row.questions_asked_json),
          current_understanding: row.current_understanding,
          closed_or_open: row.closed_or_open as "open" | "closed",
        })),
      },
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Person file store could not read this person’s file: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** Note one address that points at this person, so an erasure can find them all. */
export function add_an_address_that_points_at_this_person(
  executor: StoreSqlExecutor,
  address: string,
): void {
  executor.run("INSERT OR IGNORE INTO addresses (address) VALUES (?)", address);
}
