type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

/**
 * Idempotent SQLite schema for one tier-1 run-store object (one recording key).
 * Safe to call on every write-path entry (CREATE IF NOT EXISTS).
 */
export function ensure_run_store_sqlite_schema_ready(sql: SqlStorageLike): void {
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
    sql.exec(`INSERT INTO run_store_meta (schema_version) VALUES (1)`);
  }
  sql.exec(`
    CREATE TABLE IF NOT EXISTS tier_1_dev_log_lines (
      storage_insert_seq INTEGER PRIMARY KEY AUTOINCREMENT,
      logical_line_id TEXT NOT NULL,
      fragment_index INTEGER NOT NULL,
      fragment_count INTEGER NOT NULL,
      run TEXT NOT NULL,
      call TEXT NOT NULL,
      called_by TEXT NOT NULL,
      position TEXT NOT NULL,
      part TEXT NOT NULL,
      "where" TEXT NOT NULL,
      moment TEXT NOT NULL,
      outcome TEXT,
      changed_json TEXT,
      full_data_pointer TEXT,
      payload_json TEXT NOT NULL,
      display_line_number INTEGER NOT NULL,
      UNIQUE (logical_line_id, fragment_index),
      UNIQUE (display_line_number)
    )
  `);
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_tier_1_dev_log_lines_display
    ON tier_1_dev_log_lines (display_line_number)
  `);
}
