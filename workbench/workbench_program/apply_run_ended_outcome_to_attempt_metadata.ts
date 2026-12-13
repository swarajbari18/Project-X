/**
 * When a tier-1 `run ended` line is observed, set outcome on the home-catalog attempt row (DL18, WR6).
 * Idempotent: a second run-ended for the same key does not downgrade a finished row.
 */

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

export function apply_run_ended_outcome_to_attempt_metadata(
  sql: SqlStorageLike,
  args: {
    recording_key: string;
    outcome: string;
    outcome_error_message?: string | null;
  },
): { applied: boolean; reason: string } {
  const recording_key = args.recording_key.trim();
  if (!recording_key) {
    throw new Error(
      "Cannot apply run-ended outcome without a tier-1 recording key.",
    );
  }
  const existing = sql
    .exec(
      `SELECT outcome FROM tier_1_attempt_metadata WHERE recording_key = ?`,
      recording_key,
    )
    .toArray();
  if (existing.length === 0) {
    return { applied: false, reason: "no_attempt_row" };
  }
  const prior = existing[0]?.outcome;
  if (prior !== null && prior !== undefined && String(prior).length > 0) {
    return { applied: false, reason: "already_finished" };
  }
  sql.exec(
    `UPDATE tier_1_attempt_metadata
     SET outcome = ?, outcome_error_message = ?
     WHERE recording_key = ?`,
    args.outcome,
    args.outcome_error_message ?? null,
    recording_key,
  );
  return { applied: true, reason: "updated" };
}
