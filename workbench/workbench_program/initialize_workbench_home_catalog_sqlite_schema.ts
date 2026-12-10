type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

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
  sql.exec(`
    CREATE INDEX IF NOT EXISTS idx_tier_1_attempt_metadata_thing_started
    ON tier_1_attempt_metadata (thing_name, started_at)
  `);
}
