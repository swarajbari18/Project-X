/**
 * Door into the business register Durable Object (real isolate or local double).
 * Lists situation ids under an order or incident number.
 *
 * Every door to another Durable Object is asynchronous.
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
    source: "business_system" | "person_confirmed" | "typed_only";
  }) => Promise<BusinessRegisterWriteResult>;
  situations_listed_under_number: (
    number_kind: "order" | "incident",
    number: string,
  ) => Promise<string[]>;
};

export type InMemoryBusinessRegisterDoor = BusinessRegisterDoor & {
  write_attempt_count: () => number;
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
  /**
   * Seed other situations already listed under a number.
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
    async list_this_situation_under_number(input) {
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
    async situations_listed_under_number(number_kind, number) {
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

/** The part of a Durable Object stub this door needs. */
export type BusinessRegisterObjectStub = {
  fetch: (request: Request) => Promise<Response>;
};

/**
 * The real door: calls the one Business register object of this business.
 */
export function create_business_register_door_calling_a_durable_object(input: {
  register_object: () => BusinessRegisterObjectStub;
}): BusinessRegisterDoor {
  return {
    async list_this_situation_under_number(write) {
      const response = await input.register_object().fetch(
        new Request("https://register/list_situation_under_number", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(write),
        }),
      );
      if (!response.ok) {
        return { ok: false, reason: "register_write_failed" };
      }
      const outcome = (await response.json()) as { already_listed?: boolean };
      return { ok: true, already_listed: outcome.already_listed === true };
    },
    async situations_listed_under_number(number_kind, number) {
      const response = await input.register_object().fetch(
        new Request(
          `https://register/read_situations_under_number?number_kind=${encodeURIComponent(number_kind)}&number=${encodeURIComponent(number)}`,
        ),
      );
      if (!response.ok) {
        return [];
      }
      const body = (await response.json()) as { situation_ids?: string[] };
      return body.situation_ids ?? [];
    },
  };
}
