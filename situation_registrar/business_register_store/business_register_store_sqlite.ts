import {
  ensure_the_one_row_belongs_to_table,
  the_store_object_has_been_used_before,
  type StoreBelongsToOutcome,
  type StoreReadOutcome,
  type StoreSqlExecutor,
} from "../shapes/shapes_door";

/**
 * The Business register store’s door: one object per business, one private
 * SQLite. It holds every situation and person ever created, which situations
 * carry each order or incident number, and the links between situations.
 *
 * The business is the object that holds these rows; no row carries a shop
 * column.
 */

export type NumberSource = "business_system" | "person_confirmed" | "typed_only";

/**
 * R9: the link reasons, one row per pair and reason. A link naming anything
 * else refuses link_reason_unknown.
 */
export const LINK_REASONS = [
  "opened for",
  "handed on from",
  "central",
  "same order",
  "same incident",
  "came before",
  "split from",
  "continues in",
  "an employee’s word",
  "found while gathering",
] as const;

export type LinkReason = (typeof LINK_REASONS)[number];

export function link_reason_is_known(reason: string): reason is LinkReason {
  return (LINK_REASONS as readonly string[]).includes(reason);
}


export type CreatedRow = {
  created_kind: "situation" | "person";
  created_id: string;
  created_time: string;
  team: string;
  unassigned_mark: boolean;
  opened_for_situation_id: string;
  open: boolean;
};

export type NumberRow = {
  number_kind: "order" | "incident";
  number: string;
  situation_id: string;
  source: NumberSource;
  source_raised_by: string;
  source_raised_at: string;
  marked_wrong: boolean;
  marked_wrong_by: string;
  marked_wrong_at: string;
};

/** Create this store’s tables when the object first wakes. */
export function create_the_business_register_store_tables(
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
    `CREATE TABLE IF NOT EXISTS created_rows (
       created_kind TEXT NOT NULL,
       created_id TEXT NOT NULL,
       created_time TEXT NOT NULL,
       team TEXT NOT NULL DEFAULT '',
       unassigned_mark INTEGER NOT NULL DEFAULT 0,
       opened_for_situation_id TEXT NOT NULL DEFAULT '',
       open INTEGER NOT NULL DEFAULT 1,
       PRIMARY KEY (created_kind, created_id)
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS number_rows (
       number_kind TEXT NOT NULL,
       number TEXT NOT NULL,
       situation_id TEXT NOT NULL,
       source TEXT NOT NULL,
       source_raised_by TEXT NOT NULL DEFAULT '',
       source_raised_at TEXT NOT NULL DEFAULT '',
       marked_wrong INTEGER NOT NULL DEFAULT 0,
       marked_wrong_by TEXT NOT NULL DEFAULT '',
       marked_wrong_at TEXT NOT NULL DEFAULT '',
       PRIMARY KEY (number_kind, number, situation_id)
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS link_rows (
       link_number INTEGER PRIMARY KEY AUTOINCREMENT,
       first_situation_id TEXT NOT NULL,
       second_situation_id TEXT NOT NULL,
       reason TEXT NOT NULL,
       signal TEXT NOT NULL DEFAULT '',
       made_by TEXT NOT NULL DEFAULT '',
       made_at TEXT NOT NULL DEFAULT '',
       removed_by TEXT NOT NULL DEFAULT '',
       removed_at TEXT NOT NULL DEFAULT '',
       removal_reason TEXT NOT NULL DEFAULT ''
     )`,
  );
  // One row per pair and reason (R9). The order of the pair does not matter.
  executor.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS one_link_row_per_pair_and_reason
       ON link_rows (
         MIN(first_situation_id, second_situation_id),
         MAX(first_situation_id, second_situation_id),
         reason
       )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS stop_switch_state (
       switch_name TEXT NOT NULL,
       scope TEXT NOT NULL,
       is_on INTEGER NOT NULL DEFAULT 0,
       thrown_by_person_id TEXT NOT NULL DEFAULT '',
       thrown_by_role TEXT NOT NULL DEFAULT '',
       second_person_id TEXT NOT NULL DEFAULT '',
       thrown_at TEXT NOT NULL DEFAULT '',
       PRIMARY KEY (switch_name, scope)
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS stop_switch_use_log (
       use_number INTEGER PRIMARY KEY AUTOINCREMENT,
       switch_name TEXT NOT NULL,
       scope TEXT NOT NULL,
       turned_on INTEGER NOT NULL,
       thrown_by_person_id TEXT NOT NULL,
       thrown_by_role TEXT NOT NULL,
       second_person_id TEXT NOT NULL DEFAULT '',
       thrown_at TEXT NOT NULL
     )`,
  );
}

export type StopSwitchStateRow = {
  switch_name: string;
  scope: string;
  is_on: number;
  thrown_by_person_id: string;
  thrown_by_role: string;
  second_person_id: string;
  thrown_at: string;
};

export type StopSwitchUseLogRow = {
  use_number: number;
  switch_name: string;
  scope: string;
  turned_on: number;
  thrown_by_person_id: string;
  thrown_by_role: string;
  second_person_id: string;
  thrown_at: string;
};

/** Write one switch state row per (switch, scope), updating the previous row. */
export function write_stop_switch_state_row(
  executor: StoreSqlExecutor,
  row: {
    switch_name: string;
    scope: string;
    is_on: boolean;
    thrown_by_person_id: string;
    thrown_by_role: string;
    second_person_id: string;
    thrown_at: string;
  },
): void {
  executor.run(
    `INSERT INTO stop_switch_state
       (switch_name, scope, is_on, thrown_by_person_id, thrown_by_role,
        second_person_id, thrown_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(switch_name, scope) DO UPDATE SET
       is_on = excluded.is_on,
       thrown_by_person_id = excluded.thrown_by_person_id,
       thrown_by_role = excluded.thrown_by_role,
       second_person_id = excluded.second_person_id,
       thrown_at = excluded.thrown_at`,
    row.switch_name,
    row.scope,
    row.is_on ? 1 : 0,
    row.thrown_by_person_id,
    row.thrown_by_role,
    row.second_person_id,
    row.thrown_at,
  );
}

/** Append one use row for a switch throw. */
export function append_stop_switch_use_row(
  executor: StoreSqlExecutor,
  row: {
    switch_name: string;
    scope: string;
    turned_on: boolean;
    thrown_by_person_id: string;
    thrown_by_role: string;
    second_person_id: string;
    thrown_at: string;
  },
): { use_number: number } {
  executor.run(
    `INSERT INTO stop_switch_use_log
       (switch_name, scope, turned_on, thrown_by_person_id, thrown_by_role,
        second_person_id, thrown_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    row.switch_name,
    row.scope,
    row.turned_on ? 1 : 0,
    row.thrown_by_person_id,
    row.thrown_by_role,
    row.second_person_id,
    row.thrown_at,
  );
  const inserted = executor.read_one<{ use_number: number }>(
    "SELECT last_insert_rowid() AS use_number",
  );
  return { use_number: inserted?.use_number ?? 0 };
}

export function read_stop_switch_state_rows(
  executor: StoreSqlExecutor,
): StopSwitchStateRow[] {
  return executor.read_all<StopSwitchStateRow>(
    `SELECT switch_name, scope, is_on, thrown_by_person_id, thrown_by_role,
            second_person_id, thrown_at
       FROM stop_switch_state
      ORDER BY switch_name, scope`,
  );
}

export function read_stop_switch_use_rows(
  executor: StoreSqlExecutor,
): StopSwitchUseLogRow[] {
  return executor.read_all<StopSwitchUseLogRow>(
    `SELECT use_number, switch_name, scope, turned_on, thrown_by_person_id,
            thrown_by_role, second_person_id, thrown_at
       FROM stop_switch_use_log
      ORDER BY use_number ASC`,
  );
}

const REQUIRED_REGISTER_TABLES: Record<string, string[]> = {
  belongs_to: ["one_row", "shop", "object_identity"],
  created_rows: [
    "created_kind",
    "created_id",
    "created_time",
    "team",
    "unassigned_mark",
    "opened_for_situation_id",
    "open",
  ],
  number_rows: [
    "number_kind",
    "number",
    "situation_id",
    "source",
    "marked_wrong",
  ],
  link_rows: [
    "link_number",
    "first_situation_id",
    "second_situation_id",
    "reason",
  ],
  stop_switch_state: [
    "switch_name",
    "scope",
    "is_on",
    "thrown_by_person_id",
    "thrown_by_role",
    "second_person_id",
    "thrown_at",
  ],
  stop_switch_use_log: [
    "use_number",
    "switch_name",
    "scope",
    "turned_on",
    "thrown_by_person_id",
    "thrown_by_role",
    "second_person_id",
    "thrown_at",
  ],
};

/** R28: check the object’s own tables when it wakes, before any request. */
export function check_the_business_register_store_tables_on_wake(
  executor: StoreSqlExecutor,
): StoreReadOutcome<true> {
  try {
    if (!the_store_object_has_been_used_before(executor)) {
      create_the_business_register_store_tables(executor);
    }
    for (const [table, columns] of Object.entries(REQUIRED_REGISTER_TABLES)) {
      const found = executor.read_all<{ name: string }>(
        `PRAGMA table_info(${table})`,
      );
      const names = new Set(found.map((column) => column.name));
      for (const column of columns) {
        if (!names.has(column)) {
          return {
            ok: false,
            reason: "cannot_read",
            detail: `The Business register store’s table ${table} cannot answer: column ${column} is missing.`,
          };
        }
      }
    }
    return { ok: true, value: true };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register store’s tables could not be read on wake: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** R6–R7: this object’s shop, written once, other shops refused. */
export function ensure_the_business_register_store_belongs_to(
  executor: StoreSqlExecutor,
  input: { shop: string },
): StoreBelongsToOutcome {
  create_the_business_register_store_tables(executor);
  return ensure_the_one_row_belongs_to_table(executor, {
    shop: input.shop,
    object_identity: "register",
  });
}

/**
 * Record a newly created situation or person. A second write is harmless; a
 * later write for the same row updates the fields it carries (the open flag of
 * a completed or reopened save) and keeps the creation time.
 */
export function write_a_created_row_into_the_register(
  executor: StoreSqlExecutor,
  row: CreatedRow,
): void {
  executor.run(
    `INSERT INTO created_rows
       (created_kind, created_id, created_time, team, unassigned_mark,
        opened_for_situation_id, open)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(created_kind, created_id) DO UPDATE SET
       open = excluded.open,
       team = CASE WHEN created_rows.team = '' THEN excluded.team ELSE created_rows.team END,
       unassigned_mark = excluded.unassigned_mark`,
    row.created_kind,
    row.created_id,
    row.created_time,
    row.team,
    row.unassigned_mark ? 1 : 0,
    row.opened_for_situation_id,
    row.open ? 1 : 0,
  );
}

const SOURCE_STRENGTH: Record<NumberSource, number> = {
  typed_only: 1,
  person_confirmed: 2,
  business_system: 3,
};

/**
 * List this situation under a number. If the number already lists other
 * situations, this situation is appended anyway. A better source raises the
 * row’s source; it adds no version and wakes nobody.
 */
export function write_a_number_row_for_this_situation(
  executor: StoreSqlExecutor,
  input: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: NumberSource;
    raised_by: string;
    raised_at: string;
  },
  write_by: (input: {
    executor: StoreSqlExecutor;
    entry: {
      number_kind: "order" | "incident";
      number: string;
      situation_id: string;
      source: NumberSource;
      raised_by: string;
      raised_at: string;
    };
  }) => void = write_the_number_row_appending,
): { already_listed: boolean; source_raised: boolean } {
  const existing = executor.read_one<{ source: NumberSource }>(
    `SELECT source FROM number_rows
      WHERE number_kind = ? AND number = ? AND situation_id = ?`,
    input.number_kind,
    input.number,
    input.situation_id,
  );
  if (existing === undefined) {
    write_by({ executor, entry: input });
    return { already_listed: false, source_raised: false };
  }
  if (SOURCE_STRENGTH[input.source] > SOURCE_STRENGTH[existing.source]) {
    executor.run(
      `UPDATE number_rows
          SET source = ?, source_raised_by = ?, source_raised_at = ?
        WHERE number_kind = ? AND number = ? AND situation_id = ?`,
      input.source,
      input.raised_by,
      input.raised_at,
      input.number_kind,
      input.number,
      input.situation_id,
    );
    return { already_listed: true, source_raised: true };
  }
  return { already_listed: true, source_raised: false };
}

/** The real rule: one row per situation under the number; a second situation appends. */
export function write_the_number_row_appending(input: {
  executor: StoreSqlExecutor;
  entry: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: NumberSource;
    raised_by: string;
    raised_at: string;
  };
}): void {
  input.executor.run(
    `INSERT INTO number_rows
       (number_kind, number, situation_id, source, source_raised_by,
        source_raised_at, marked_wrong, marked_wrong_by, marked_wrong_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, '', '')`,
    input.entry.number_kind,
    input.entry.number,
    input.entry.situation_id,
    input.entry.source,
    input.entry.raised_by,
    input.entry.raised_at,
  );
}


/** Every situation listed under one number, from the register’s own rows. */
export function read_the_situations_under_a_number(
  executor: StoreSqlExecutor,
  number_kind: "order" | "incident",
  number: string,
): StoreReadOutcome<string[]> {
  try {
    const rows = executor.read_all<{ situation_id: string }>(
      `SELECT situation_id FROM number_rows
        WHERE number_kind = ? AND number = ? ORDER BY situation_id`,
      number_kind,
      number,
    );
    return { ok: true, value: rows.map((row) => row.situation_id) };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read number ${number_kind}:${number}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/**
 * R11: what one number’s lookup reports per situation, with the marked flag.
 * A marked row is still listed, and says it is marked.
 */
export function read_the_number_lookup_with_marks(
  executor: StoreSqlExecutor,
  number_kind: "order" | "incident",
  number: string,
): StoreReadOutcome<
  { situation_id: string; source: NumberSource; marked_wrong: boolean }[]
> {
  try {
    const rows = executor.read_all<{
      situation_id: string;
      source: NumberSource;
      marked_wrong: number;
    }>(
      `SELECT situation_id, source, marked_wrong FROM number_rows
        WHERE number_kind = ? AND number = ? ORDER BY situation_id`,
      number_kind,
      number,
    );
    return {
      ok: true,
      value: rows.map((row) => ({
        situation_id: row.situation_id,
        source: row.source,
        marked_wrong: row.marked_wrong === 1,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read number ${number_kind}:${number}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/**
 * R37 / R70: the created-rows read door. Every created situation and person
 * row, or a typed cannot-read.
 */
export function read_created_rows_in_register(
  executor: StoreSqlExecutor,
): StoreReadOutcome<CreatedRow[]> {
  return read_the_created_rows(executor);
}

/** Every created situation and person row. */
export function read_the_created_rows(
  executor: StoreSqlExecutor,
): StoreReadOutcome<CreatedRow[]> {
  try {
    const rows = executor.read_all<{
      created_kind: string;
      created_id: string;
      created_time: string;
      team: string;
      unassigned_mark: number;
      opened_for_situation_id: string;
      open: number;
    }>("SELECT * FROM created_rows ORDER BY created_kind, created_id");
    return {
      ok: true,
      value: rows.map((row) => ({
        created_kind: row.created_kind as "situation" | "person",
        created_id: row.created_id,
        created_time: row.created_time,
        team: row.team,
        unassigned_mark: row.unassigned_mark === 1,
        opened_for_situation_id: row.opened_for_situation_id,
        open: row.open === 1,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read its created rows: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** A team’s unassigned situations, so the fallback path can watch them. */
export function read_the_unassigned_situations_for_a_team(
  executor: StoreSqlExecutor,
  team: string,
): StoreReadOutcome<CreatedRow[]> {
  try {
    const rows = executor.read_all<{
      created_kind: string;
      created_id: string;
      created_time: string;
      team: string;
      unassigned_mark: number;
      opened_for_situation_id: string;
      open: number;
    }>(
      `SELECT * FROM created_rows
        WHERE created_kind = 'situation' AND unassigned_mark = 1 AND team = ?
        ORDER BY created_id`,
      team,
    );
    return {
      ok: true,
      value: rows.map((row) => ({
        created_kind: row.created_kind as "situation" | "person",
        created_id: row.created_id,
        created_time: row.created_time,
        team: row.team,
        unassigned_mark: row.unassigned_mark === 1,
        opened_for_situation_id: row.opened_for_situation_id,
        open: row.open === 1,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read unassigned situations for team ${team}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** One number row, for the read-back of a source raise. */
export function read_one_number_row(
  executor: StoreSqlExecutor,
  number_kind: "order" | "incident",
  number: string,
  situation_id: string,
): StoreReadOutcome<NumberRow | undefined> {
  try {
    const row = executor.read_one<NumberRow>(
      `SELECT * FROM number_rows
        WHERE number_kind = ? AND number = ? AND situation_id = ?`,
      number_kind,
      number,
      situation_id,
    );
    if (row === undefined) {
      return { ok: true, value: undefined };
    }
    return {
      ok: true,
      value: { ...row, marked_wrong: Boolean(row.marked_wrong) },
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read number ${number_kind}:${number}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

export * from "./link_door";
