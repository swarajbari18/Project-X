type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray?: () => Array<Record<string, unknown>>;
  };
};

export type Tier1AttemptMetadataFromStarter = {
  thing_name: string;
  attempt_number_for_thing: number;
  recording_key: string;
  started_at: string;
  how_started: string;
};

/**
 * Persist one tier-1 attempt row after the starter mints the recording key.
 * Rejects when the attempt number is not the last allocated value for that thing.
 */
export function record_tier_1_attempt_metadata_from_starter(
  sql: SqlStorageLike,
  metadata: Tier1AttemptMetadataFromStarter,
): void {
  if (!metadata.recording_key.trim() || !metadata.thing_name.trim()) {
    throw new Error(
      "record_tier_1_attempt_metadata_from_starter requires thing name and recording key.",
    );
  }
  const counter = sql.exec(
    `SELECT next_attempt_number FROM tier_1_attempt_counter_per_thing WHERE thing_name = ?`,
    metadata.thing_name,
  );
  const counter_rows =
    typeof counter.toArray === "function" ? counter.toArray() : [];
  if (counter_rows.length === 0) {
    throw new Error(
      `Cannot record attempt metadata for ${metadata.thing_name}: no attempt number was allocated yet.`,
    );
  }
  const next_attempt_number = Number(counter_rows[0]!.next_attempt_number);
  const last_allocated = next_attempt_number - 1;
  if (metadata.attempt_number_for_thing !== last_allocated) {
    throw new Error(
      `Attempt metadata for ${metadata.thing_name} must use the last allocated attempt ${last_allocated}; got ${metadata.attempt_number_for_thing}.`,
    );
  }
  sql.exec(
    `
    INSERT INTO tier_1_attempt_metadata (
      recording_key,
      thing_name,
      attempt_number_for_thing,
      started_at,
      how_started,
      note_plain_text
    ) VALUES (?, ?, ?, ?, ?, '')
  `,
    metadata.recording_key,
    metadata.thing_name,
    metadata.attempt_number_for_thing,
    metadata.started_at,
    metadata.how_started,
  );
}
