type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

export const SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM = 2;

/**
 * Idempotent SQLite schema for one tier-1 run-store object (one recording key). Safe to call on
 * every write-path entry (CREATE IF NOT EXISTS).
 *
 * From piece 10.2 the new form is `schema_version` 2 with the tables `lines`, `line_values`,
 * `places` and `programs`, and `run_ending_meta` keeps the count of lines that arrived after
 * the run's ending and were not kept (RS10). The old `tier_1_dev_log_lines` table stays for runs saved before it
 * (RS9): an object whose `schema_version` is 1 answers reads from it, and no new line is written
 * to it. A fresh object gets 2. The old table is never dropped.
 *
 * Returns the schema version the object holds.
 */
export function ensure_run_store_sqlite_schema_ready(sql: SqlStorageLike): number {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS run_store_meta (
      schema_version INTEGER NOT NULL
    )
  `);
  const meta = sql.exec(`SELECT schema_version FROM run_store_meta LIMIT 1`);
  const meta_rows =
    typeof meta.toArray === "function"
      ? (meta.toArray() as Array<{ schema_version: number }>)
      : [];
  if (meta_rows.length === 0) {
    sql.exec(`INSERT INTO run_store_meta (schema_version) VALUES (?)`, SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM);
  }
  /*
   * RS10: the running total of lines that arrived after this run's ending and were not kept,
   * so the page can say "stopped · 12 later lines were not kept" long after the delivery's own
   * answer is gone. One row, id 1, in the run store's own SQLite. A store saved before this
   * row existed starts at 0 and counts from its next later line.
   */
  sql.exec(`
    CREATE TABLE IF NOT EXISTS run_ending_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      later_lines_not_kept INTEGER NOT NULL
    )
  `);
  sql.exec(`INSERT OR IGNORE INTO run_ending_meta (id, later_lines_not_kept) VALUES (1, 0)`);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS lines (
      storage_insert_seq INTEGER PRIMARY KEY AUTOINCREMENT,
      program TEXT NOT NULL,
      number INTEGER NOT NULL,
      moment TEXT NOT NULL,
      place INTEGER NOT NULL,
      call TEXT NOT NULL,
      called_by TEXT NOT NULL,
      position TEXT NOT NULL,
      time INTEGER NOT NULL,
      data_json TEXT NOT NULL,
      display_line_number INTEGER NOT NULL,
      stored_at_epoch_ms INTEGER NOT NULL DEFAULT 0,
      UNIQUE (program, number),
      UNIQUE (display_line_number)
    )
  `);
  /* The moment each line's append transaction committed, on the store's own table (never on the
     line's shape, table 1.2). A store saved before it existed gets the column with 0: a line
     without a stamp says so, rather than a guessed time (RS9). The columns are read as a SELECT
     (`pragma_table_info` is SQLite's own table-valued form of the PRAGMA), so the read goes
     through every SQL path the store runs on, the in-process service included. */
  const line_columns = (sql.exec(`SELECT name FROM pragma_table_info('lines')`).toArray?.() ?? []) as Array<{
    name: unknown;
  }>;
  if (!line_columns.some((column) => String(column.name) === "stored_at_epoch_ms")) {
    sql.exec(`ALTER TABLE lines ADD COLUMN stored_at_epoch_ms INTEGER NOT NULL DEFAULT 0`);
  }
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_lines_display
    ON lines (display_line_number)
  `);
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_lines_call_display
    ON lines (call, display_line_number)
  `);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS line_values (
      program TEXT NOT NULL,
      value_number INTEGER NOT NULL,
      piece INTEGER NOT NULL,
      pieces INTEGER NOT NULL,
      text TEXT NOT NULL,
      UNIQUE (program, value_number, piece)
    )
  `);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS places (
      build TEXT NOT NULL,
      place_number INTEGER NOT NULL,
      file TEXT NOT NULL,
      line INTEGER NOT NULL,
      "function" TEXT NOT NULL,
      "class" TEXT NOT NULL,
      name TEXT NOT NULL,
      kind_word TEXT NOT NULL,
      source_text_of_the_test TEXT NOT NULL,
      written_types TEXT NOT NULL,
      written_inside TEXT NOT NULL,
      asks_an_ai_model INTEGER NOT NULL,
      UNIQUE (build, place_number)
    )
  `);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS programs (
      program TEXT PRIMARY KEY,
      part TEXT NOT NULL,
      build TEXT NOT NULL,
      hangs_under_json TEXT NOT NULL,
      lines_made INTEGER NOT NULL
    )
  `);
  const version = sql.exec(`SELECT schema_version FROM run_store_meta LIMIT 1`);
  const rows =
    typeof version.toArray === "function"
      ? (version.toArray() as Array<{ schema_version: number }>)
      : [];
  return rows[0]?.schema_version ?? SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM;
}
