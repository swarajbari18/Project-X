/**
 * Door into the business register Durable Object (real isolate or local double).
 * Lists situation ids under an order or incident number.
 */

export type BusinessRegisterWriteResult =
  | { ok: true; already_listed: boolean }
  | { ok: false; reason: "register_write_failed" };

export type BusinessRegisterDoor = {
  /**
   * Ensure this situation is listed under the number.
   * Create the number’s bucket if needed; if other situations already share
   * the number, append this situation. If this situation is already listed,
   * do not block (harmless no-op).
   */
  list_this_situation_under_number: (input: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
  }) => BusinessRegisterWriteResult;
  situations_listed_under_number: (
    number_kind: "order" | "incident",
    number: string,
  ) => string[];
  write_attempt_count: () => number;
};

export type InMemoryBusinessRegisterDoor = BusinessRegisterDoor & {
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
  /**
   * Seed other situations already listed under a number (EX-R8(b) fixture).
   */
  seed_situations_under_number: (
    number_kind: "order" | "incident",
    number: string,
    situation_ids: string[],
  ) => void;
};

function number_key(
  number_kind: "order" | "incident",
  number: string,
): string {
  return `${number_kind}:${number}`;
}

/**
 * Local double that obeys Spec append / no-op / fail shapes for register freshness.
 */
export function create_in_memory_business_register_door(): InMemoryBusinessRegisterDoor {
  const listings = new Map<string, string[]>();
  let attempts = 0;
  let fail_once = false;

  return {
    list_this_situation_under_number(input) {
      attempts += 1;
      if (fail_once) {
        fail_once = false;
        return { ok: false, reason: "register_write_failed" };
      }
      const key = number_key(input.number_kind, input.number);
      const current = listings.get(key) ?? [];
      if (current.includes(input.situation_id)) {
        return { ok: true, already_listed: true };
      }
      listings.set(key, [...current, input.situation_id]);
      return { ok: true, already_listed: false };
    },
    situations_listed_under_number(number_kind, number) {
      return [...(listings.get(number_key(number_kind, number)) ?? [])];
    },
    write_attempt_count() {
      return attempts;
    },
    fail_next_write() {
      fail_once = true;
    },
    clear_fail_next_write() {
      fail_once = false;
    },
    seed_situations_under_number(number_kind, number, situation_ids) {
      listings.set(number_key(number_kind, number), [...situation_ids]);
    },
  };
}
