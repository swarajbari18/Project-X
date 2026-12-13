/**
 * Load and save one plain-text note per tier-1 attempt (screen §12).
 * Tier 2 scratch has no attempt note row (WR11).
 */

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

export function read_attempt_note_plain_text(
  sql: SqlStorageLike,
  recording_key: string,
): string {
  const rows = sql
    .exec(
      `SELECT note_plain_text FROM tier_1_attempt_metadata WHERE recording_key = ?`,
      recording_key,
    )
    .toArray();
  if (rows.length === 0) {
    throw new Error(
      `No tier-1 attempt metadata row for recording key ${recording_key} when reading the note.`,
    );
  }
  return String(rows[0]?.note_plain_text ?? "");
}

export function save_attempt_note_plain_text(
  sql: SqlStorageLike,
  recording_key: string,
  note_plain_text: string,
): void {
  const rows = sql
    .exec(
      `SELECT recording_key FROM tier_1_attempt_metadata WHERE recording_key = ?`,
      recording_key,
    )
    .toArray();
  if (rows.length === 0) {
    throw new Error(
      `No tier-1 attempt metadata row for recording key ${recording_key} when saving the note.`,
    );
  }
  sql.exec(
    `UPDATE tier_1_attempt_metadata SET note_plain_text = ? WHERE recording_key = ?`,
    note_plain_text,
    recording_key,
  );
}
