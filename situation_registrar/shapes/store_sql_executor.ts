/**
 * The small SQL surface every store door is written against.
 *
 * Product code passes the Durable Object’s own SQLite (one object, one
 * private store). Gate tests pass a Node SQLite database standing in for the
 * object’s storage, so the same store functions run against real SQLite and
 * survive a close-and-reopen exactly as the object survives a restart.
 *
 * A store door never opens its own database and never keeps a cache: every
 * answer is read from the executor on the call.
 */
export type StoreSqlValue = string | number | null;

export type StoreSqlExecutor = {
  /** Run one statement that writes or changes schema. */
  run: (statement: string, ...values: StoreSqlValue[]) => void;
  /** Read every row of one query. */
  read_all: <Row>(statement: string, ...values: StoreSqlValue[]) => Row[];
  /** Read the first row of one query, or undefined. */
  read_one: <Row>(
    statement: string,
    ...values: StoreSqlValue[]
  ) => Row | undefined;
  /**
   * Run the work inside one transaction on this store: every write lands or
   * none does. A throw inside rolls everything back and comes out again.
   */
  with_one_transaction: <T>(work: () => T) => T;
};

/** One row of a “belongs to” table: the shop and the object’s own id. */
export type BelongsToRow = {
  one_row: number;
  shop: string;
  object_identity: string;
};

/** A store answer that could not be read, never an empty list pretending success. */
export type StoreCannotRead = {
  ok: false;
  reason: "cannot_read";
  detail: string;
  /** R86/R39: a down address lookup is also a typed fault with its rule id. */
  outcome?: "fault";
  reason_kind?: "store_unavailable";
  rule_id?: string;
};

export type StoreReadOutcome<Value> =
  | { ok: true; value: Value }
  | StoreCannotRead;

/** A store write that was refused because the object belongs to another shop. */
export type StoreRefusedBecauseAnotherShop = {
  ok: false;
  outcome: "refused";
  reason_kind: "object_name_is_not_this_shops";
  rule_id: "R35";
  detail: string;
};

export type StoreBelongsToOutcome =
  | { ok: true; shop: string; object_identity: string }
  | StoreRefusedBecauseAnotherShop;

/**
 * R28: has this object been used before? True when its one-row “belongs to”
 * table exists and holds its row. On first use the store creates its tables;
 * after that a missing table is a fault, never a fresh empty start.
 */
export function the_store_object_has_been_used_before(
  executor: StoreSqlExecutor,
): boolean {
  try {
    const table = executor.read_one<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'belongs_to'",
    );
    if (table === undefined) {
      return false;
    }
    return (
      executor.read_one("SELECT one_row FROM belongs_to WHERE one_row = 1") !==
      undefined
    );
  } catch {
    return true;
  }
}

/**
 * Write the object’s shop and id on first use, then refuse any request that
 * names another shop. The one-row table is the object’s whole business
 * identity; no other row carries a shop column.
 */
export function ensure_the_one_row_belongs_to_table(
  executor: StoreSqlExecutor,
  requested: { shop: string; object_identity: string },
): StoreBelongsToOutcome {
  const existing = executor.read_one<BelongsToRow>(
    "SELECT one_row, shop, object_identity FROM belongs_to WHERE one_row = 1",
  );
  if (existing === undefined) {
    executor.run(
      "INSERT INTO belongs_to (one_row, shop, object_identity) VALUES (1, ?, ?)",
      requested.shop,
      requested.object_identity,
    );
    return {
      ok: true,
      shop: requested.shop,
      object_identity: requested.object_identity,
    };
  }
  if (existing.shop !== requested.shop) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "object_name_is_not_this_shops",
      rule_id: "R35",
      detail: `This store object belongs to shop ${existing.shop}, not ${requested.shop}; a request from another shop is refused and nothing is read or written for it.`,
    };
  }
  return {
    ok: true,
    shop: existing.shop,
    object_identity: existing.object_identity,
  };
}
