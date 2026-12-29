type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

/**
 * The mark on an attempt row whose lines are in the shared run store (table line 854, point E).
 * The row writer writes it and the tier-1 read compares it, so both use this one word.
 */
export const RUN_KEPT_IN_SHARED_RUN_STORE = "shared run store";

/**
 * Attempt-row columns added after the table first shipped. An existing catalog gets each one in
 * place, only when it is absent, so no row and no state is deleted: an old row keeps an empty
 * mark and an empty terminal id.
 */
const ATTEMPT_ROW_COLUMNS_ADDED_LATER = [
  { column_name: "terminal_start_id", column_type: "TEXT" },
  { column_name: "run_kept_in", column_type: "TEXT" },
] as const;

export function ensure_workbench_home_catalog_sqlite_schema_ready(
  sql: SqlStorageLike,
): void {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS workbench_home_catalog_meta (
      schema_version INTEGER NOT NULL
    )
  `);
  const meta = sql.exec(
    `SELECT schema_version FROM workbench_home_catalog_meta LIMIT 1`,
  );
  const meta_rows =
    typeof meta.toArray === "function"
      ? (meta.toArray() as Array<{ schema_version: number }>)
      : [];
  if (meta_rows.length === 0) {
    sql.exec(
      `INSERT INTO workbench_home_catalog_meta (schema_version) VALUES (1)`,
    );
  }
  sql.exec(`
    CREATE TABLE IF NOT EXISTS tier_1_attempt_counter_per_thing (
      thing_name TEXT PRIMARY KEY,
      next_attempt_number INTEGER NOT NULL
    )
  `);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS tier_1_attempt_metadata (
      recording_key TEXT PRIMARY KEY,
      thing_name TEXT NOT NULL,
      attempt_number_for_thing INTEGER NOT NULL,
      started_at TEXT NOT NULL,
      how_started TEXT,
      outcome TEXT,
      outcome_error_message TEXT,
      note_plain_text TEXT NOT NULL DEFAULT '',
      UNIQUE (thing_name, attempt_number_for_thing)
    )
  `);
  /* Migration in place (point E, RS9): a catalog made before piece 10.3 has neither column.
     Read the real columns and add only the absent ones, so this is idempotent on every start
     and an old catalog keeps every row. */
  const table_info = sql.exec(`PRAGMA table_info(tier_1_attempt_metadata)`);
  const existing_columns = new Set(
    (typeof table_info.toArray === "function"
      ? (table_info.toArray() as Array<{ name: unknown }>)
      : []
    ).map((row) => String(row.name)),
  );
  for (const column of ATTEMPT_ROW_COLUMNS_ADDED_LATER) {
    if (!existing_columns.has(column.column_name)) {
      sql.exec(
        `ALTER TABLE tier_1_attempt_metadata ADD COLUMN ${column.column_name} ${column.column_type}`,
      );
    }
  }
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_tier_1_attempt_metadata_thing_started
    ON tier_1_attempt_metadata (thing_name, started_at)
  `);
  /* DL42, the alarm's join: a story sets a Durable Object alarm, the story ends, the alarm
     rings, and the alarm's own kept run is joined to the story. The join is the workbench's
     own record (RS2): it lives here, never in the business's storage. One row per alarm the
     platform holds, keyed by the object and the instant the alarm is for; the row keeps the
     story it was set in, the two moments, and the kept run the alarm got. */
  sql.exec(`
    CREATE TABLE IF NOT EXISTS late_alarm_joins (
      join_id TEXT PRIMARY KEY,
      alarm_object_id TEXT NOT NULL,
      alarm_object_name TEXT NOT NULL DEFAULT '',
      alarm_fire_at_epoch_ms INTEGER NOT NULL,
      joined_to_recording_key TEXT NOT NULL,
      joined_to_attempt_number INTEGER NOT NULL,
      set_at TEXT NOT NULL,
      alarm_recording_key TEXT NOT NULL DEFAULT '',
      rang_at TEXT NOT NULL DEFAULT '',
      made_at TEXT NOT NULL
    )
  `);
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_late_alarm_joins_story
    ON late_alarm_joins (joined_to_recording_key)
  `);
}
