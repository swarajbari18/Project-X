type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

export const SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM = 2;

/**
 * Idempotent SQLite schema for one tier-1 run-store object (one recording key). Safe to call on
 * every write-path entry (CREATE IF NOT EXISTS).
 *
 * From piece 10.2 the new form is `schema_version` 2 with the tables `lines`, `line_values`,
 * `places` and `programs`. The old `tier_1_dev_log_lines` table stays for runs saved before it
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
      UNIQUE (program, number),
      UNIQUE (display_line_number)
    )
  `);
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
