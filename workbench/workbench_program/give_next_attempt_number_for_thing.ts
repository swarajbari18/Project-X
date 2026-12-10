type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

type StorageWithTransaction = {
  transactionSync: (work: () => void) => void;
};

/**
 * Allocate the next attempt number for a thing name (never restarts for that thing).
 */
export function give_next_attempt_number_for_thing(
  sql: SqlStorageLike,
  storage: StorageWithTransaction,
  thing_name: string,
): number {
  if (!thing_name.trim()) {
    throw new Error(
      "give_next_attempt_number_for_thing requires a non-empty thing name.",
    );
  }
  let assigned = 1;
  storage.transactionSync(() => {
    const rows = sql
      .exec(
        `SELECT next_attempt_number FROM tier_1_attempt_counter_per_thing WHERE thing_name = ?`,
        thing_name,
      )
      .toArray();
    if (rows.length === 0) {
      sql.exec(
        `INSERT INTO tier_1_attempt_counter_per_thing (thing_name, next_attempt_number) VALUES (?, 2)`,
        thing_name,
      );
      assigned = 1;
      return;
    }
    assigned = Number(rows[0]!.next_attempt_number);
    sql.exec(
      `UPDATE tier_1_attempt_counter_per_thing SET next_attempt_number = ? WHERE thing_name = ?`,
      assigned + 1,
      thing_name,
    );
  });
  return assigned;
}
