import {
  ensure_the_one_row_belongs_to_table,
  the_store_object_has_been_used_before,
  type StoreBelongsToOutcome,
  type StoreReadOutcome,
  type StoreSqlExecutor,
} from "../shapes/shapes_door";

/**
 * The Address entry store’s door: one object per phone number or email
 * address, one private SQLite. It answers which person owns one address.
 *
 * A lookup that cannot read answers a typed “cannot read”, never “no person”:
 * the front door must hold the webhook work, not create a second person.
 */

export type AddressOwnerRow = {
  person_id: string;
  since_when: string;
  previous_owner_person_id: string;
};

export type BindAddressOutcome =
  | { ok: true; person_id: string; already_bound: boolean }
  | { ok: false; reason: "cannot_write" };

/** Create this store’s tables when the object first wakes. */
export function create_the_address_entry_store_tables(
  executor: StoreSqlExecutor,
): void {
  executor.run(
    `CREATE TABLE IF NOT EXISTS belongs_to (
       one_row INTEGER PRIMARY KEY CHECK (one_row = 1),
       shop TEXT NOT NULL,
       object_identity TEXT NOT NULL
     )`,
  );
  executor.run(
    `CREATE TABLE IF NOT EXISTS address_owner (
       one_row INTEGER PRIMARY KEY CHECK (one_row = 1),
       person_id TEXT NOT NULL,
       since_when TEXT NOT NULL,
       previous_owner_person_id TEXT NOT NULL DEFAULT ''
     )`,
  );
}

const REQUIRED_ADDRESS_ENTRY_TABLES: Record<string, string[]> = {
  belongs_to: ["one_row", "shop", "object_identity"],
  address_owner: [
    "one_row",
    "person_id",
    "since_when",
    "previous_owner_person_id",
  ],
};

/** R28: check the object’s own tables when it wakes, before any request. */
export function check_the_address_entry_store_tables_on_wake(
  executor: StoreSqlExecutor,
): StoreReadOutcome<true> {
  try {
    if (!the_store_object_has_been_used_before(executor)) {
      create_the_address_entry_store_tables(executor);
    }
    for (const [table, columns] of Object.entries(REQUIRED_ADDRESS_ENTRY_TABLES)) {
      const found = executor.read_all<{ name: string }>(
        `PRAGMA table_info(${table})`,
      );
      const names = new Set(found.map((column) => column.name));
      for (const column of columns) {
        if (!names.has(column)) {
          return {
            ok: false,
            reason: "cannot_read",
            detail: `The Address entry store’s table ${table} cannot answer: column ${column} is missing.`,
          };
        }
      }
    }
    return { ok: true, value: true };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Address entry store’s tables could not be read on wake: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** R6–R7: this object’s shop and address, written once, other shops refused. */
export function ensure_the_address_entry_store_belongs_to(
  executor: StoreSqlExecutor,
  input: { shop: string; address: string },
): StoreBelongsToOutcome {
  create_the_address_entry_store_tables(executor);
  return ensure_the_one_row_belongs_to_table(executor, {
    shop: input.shop,
    object_identity: input.address,
  });
}

/**
 * Which person owns this address: a person id, or null when no person is bound.
 * A store that cannot answer is a typed failure, never null.
 */
export function look_up_the_person_for_an_address(
  executor: StoreSqlExecutor,
): StoreReadOutcome<string | null> {
  try {
    const row = executor.read_one<{ person_id: string }>(
      "SELECT person_id FROM address_owner WHERE one_row = 1",
    );
    return { ok: true, value: row?.person_id ?? null };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      outcome: "fault",
      reason_kind: "store_unavailable",
      rule_id: "R39",
      detail: `The Address entry store could not answer which person owns this address: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/**
 * Bind this address to a person. First bind wins: a second bind answers the
 * owner already stored, so an old message is never credited to a new owner.
 */
export function bind_an_address_to_a_person(
  executor: StoreSqlExecutor,
  input: { person_id: string; since_when: string },
): BindAddressOutcome {
  try {
    const existing = executor.read_one<AddressOwnerRow>(
      "SELECT person_id, since_when, previous_owner_person_id FROM address_owner WHERE one_row = 1",
    );
    if (existing !== undefined) {
      return {
        ok: true,
        person_id: existing.person_id,
        already_bound: true,
      };
    }
    executor.run(
      `INSERT INTO address_owner
         (one_row, person_id, since_when, previous_owner_person_id)
       VALUES (1, ?, ?, '')`,
      input.person_id,
      input.since_when,
    );
    return { ok: true, person_id: input.person_id, already_bound: false };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_write",
    };
  }
}
