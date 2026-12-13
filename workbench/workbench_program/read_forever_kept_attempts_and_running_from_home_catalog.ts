/**
 * Home and running-bar catalog queries (WR1, screen §2–3).
 * Forever-kept attempt rows and still-running tabs come from the home catalog DO only.
 */

type SqlStorageLike = {
  exec: (
    query: string,
    ...params: unknown[]
  ) => { toArray?: () => unknown[] };
};

export type ForeverKeptAttemptRowFromCatalog = {
  recording_key: string;
  thing_name: string;
  attempt_number_for_thing: number;
  started_at: string;
  how_started: string | null;
  outcome: string | null;
  outcome_error_message: string | null;
  note_plain_text: string;
};

function rows_from_sql(
  sql: SqlStorageLike,
  query: string,
  ...params: unknown[]
): ForeverKeptAttemptRowFromCatalog[] {
  const result = sql.exec(query, ...params);
  const raw =
    typeof result.toArray === "function"
      ? (result.toArray() as Array<Record<string, unknown>>)
      : [];
  return raw.map((row) => ({
    recording_key: String(row.recording_key ?? ""),
    thing_name: String(row.thing_name ?? ""),
    attempt_number_for_thing: Number(row.attempt_number_for_thing ?? 0),
    started_at: String(row.started_at ?? ""),
    how_started:
      row.how_started == null ? null : String(row.how_started),
    outcome: row.outcome == null ? null : String(row.outcome),
    outcome_error_message:
      row.outcome_error_message == null
        ? null
        : String(row.outcome_error_message),
    note_plain_text: String(row.note_plain_text ?? ""),
  }));
}

/** All forever-kept tier-1 attempt rows, newest first within each thing. */
export function list_forever_kept_tier_1_attempt_rows_from_home_catalog(
  sql: SqlStorageLike,
): ForeverKeptAttemptRowFromCatalog[] {
  return rows_from_sql(
    sql,
    `SELECT recording_key, thing_name, attempt_number_for_thing, started_at,
            how_started, outcome, outcome_error_message, note_plain_text
     FROM tier_1_attempt_metadata
     ORDER BY thing_name ASC, attempt_number_for_thing DESC`,
  );
}

/** Tier-1 attempts that have not received run ended yet (outcome IS NULL). */
export function list_running_tier_1_attempt_rows_from_home_catalog(
  sql: SqlStorageLike,
): ForeverKeptAttemptRowFromCatalog[] {
  return rows_from_sql(
    sql,
    `SELECT recording_key, thing_name, attempt_number_for_thing, started_at,
            how_started, outcome, outcome_error_message, note_plain_text
     FROM tier_1_attempt_metadata
     WHERE outcome IS NULL
     ORDER BY started_at DESC`,
  );
}

export function group_forever_kept_attempts_into_home_rows(
  attempts: readonly ForeverKeptAttemptRowFromCatalog[],
): Array<{
  thing_name: string;
  attempt_tiles: Array<{
    recording_key: string;
    attempt_number_for_thing: number;
    outcome: string | null;
  }>;
}> {
  const by_thing = new Map<
    string,
    Array<{
      recording_key: string;
      attempt_number_for_thing: number;
      outcome: string | null;
    }>
  >();
  for (const attempt of attempts) {
    const tiles = by_thing.get(attempt.thing_name) ?? [];
    tiles.push({
      recording_key: attempt.recording_key,
      attempt_number_for_thing: attempt.attempt_number_for_thing,
      outcome: attempt.outcome,
    });
    by_thing.set(attempt.thing_name, tiles);
  }
  return [...by_thing.entries()].map(([thing_name, attempt_tiles]) => ({
    thing_name,
    attempt_tiles,
  }));
}
