/**
 * Door into the business register Durable Object (real isolate or local double).
 * Lists situation ids under an order or incident number.
 *
 * Every door to another Durable Object is asynchronous.
 */

import {
  check_a_stop_switch_throw,
  write_stop_switch_settings_header_on,
  type StopSwitchName,
  type StopSwitchScope,
  type StopSwitchSettings,
  type StopSwitchUse,
  type ThrowStopSwitchOutcome,
} from "../stop_switches/the_two_stop_switches";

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
    /** Who recorded the number, and when: kept on the row. */
    raised_by?: string;
    raised_at?: string;
  }) => Promise<BusinessRegisterWriteResult>;
  situations_listed_under_number: (
    number_kind: "order" | "incident",
    number: string,
  ) => Promise<string[]>;
  /**
   * Whether this shop’s register lists a situation in its created rows
   * (R46’s opened-for check). A register that cannot answer is a typed
   * cannot-read, never “not listed”.
   */
  situation_is_listed_in_the_created_rows: (
    situation_id: string,
  ) => Promise<{ ok: true; listed: boolean } | { ok: false; reason: "cannot_read" }>;
  /** R11: mark a number row wrong; the row stays and a lookup reports it. */
  mark_number_row_wrong: (input: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    marked_by: string;
    marked_at: string;
  }) => Promise<{ ok: boolean }>;
  /** The created Situation row (written once, its open flag kept true). */
  write_a_created_row: (row: {
    created_kind: "situation" | "person";
    created_id: string;
    created_time: string;
    team: string;
    unassigned_mark: boolean;
    opened_for_situation_id: string;
    open: boolean;
  }) => Promise<{ ok: boolean; already_written: boolean }>;
  /** One link row, per pair and reason. */
  write_a_link_row: (row: {
    first_situation_id: string;
    second_situation_id: string;
    reason: string;
    signal: string;
    made_by: string;
    made_at: string;
  }) => Promise<{ ok: boolean; already_written: boolean }>;
  /** R20: how many open problems? It counts open situations with no opened-for id. */
  count_open_problems: () => Promise<{ ok: true; value: number } | { ok: false; reason: "cannot_read" }>;
  /** R13: one situation’s person, numbers and live link partners, for a look. */
  read_a_situation_for_a_look: (input: {
    situation_id: string;
    numbers_tied_to_this_person_only: boolean;
  }) => Promise<
    | {
        ok: true;
        belongs_to_person_id: string;
        numbers: { number_kind: "order" | "incident"; number: string; source: string }[];
        link_partners: { other_situation_id: string; reason: string }[];
      }
    | { ok: false; reason: "cannot_read" }
  >;
  /** R93: read the effective stop-switch state once at the start of a save or delivery. */
  read_stop_switches: () => Promise<
    | {
        ok: true;
        stop_saving: boolean;
        pause_notice_delivery: boolean;
      }
    | { ok: false; reason: "cannot_read" }
  >;
  /** R91/R92: throw one of the two stop switches in the register object. */
  throw_stop_switch: (input: {
    settings: StopSwitchSettings;
    switch_name: unknown;
    scope: unknown;
    turned_on: unknown;
    thrown_at: string;
  }) => Promise<ThrowStopSwitchOutcome>;
};

export type InMemoryBusinessRegisterDoor = BusinessRegisterDoor & {
  write_attempt_count: () => number;
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
  /** How many hearers this door invoked: it invokes none, so it stays 0. */
  hearer_invoke_count: () => number;
  /**
   * Seed other situations already listed under a number.
   */
  seed_situations_under_number: (
    number_kind: "order" | "incident",
    number: string,
    situation_ids: string[],
  ) => void;
  /** Note a situation as created in the register, for the opened-for check. */
  note_a_created_situation: (situation_id: string) => void;
  /** A number row as stored, marked wrong or not (R11’s read-back). */
  read_a_number_row: (
    number_kind: "order" | "incident",
    number: string,
    situation_id: string,
  ) =>
    | {
        situation_id: string;
        source: string;
        marked_wrong: boolean;
        marked_wrong_by: string;
        marked_wrong_at: string;
      }
    | undefined;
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
  const marked_wrong_rows: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: string;
    marked_wrong: boolean;
    marked_wrong_by: string;
    marked_wrong_at: string;
  }[] = [];
  const created_rows_written = new Map<string, Record<string, unknown>>();
  const link_rows_written = new Map<string, Record<string, unknown>>();
  const stop_switch_states = new Map<string, boolean>();
  const stop_switch_uses: StopSwitchUse[] = [];
  let attempts = 0;
  let fail_once = false;

  const switch_flags = (): {
    stop_saving: boolean;
    pause_notice_delivery: boolean;
  } => {
    let stop_saving = false;
    let pause_notice_delivery = false;
    for (const [key, is_on] of stop_switch_states) {
      if (!is_on) continue;
      if (key.startsWith("stop_saving|")) stop_saving = true;
      if (key.startsWith("pause_notice_delivery|")) pause_notice_delivery = true;
    }
    return { stop_saving, pause_notice_delivery };
  };

  return {
    async list_this_situation_under_number(input) {
      attempts += 1;
      if (fail_once) {
        fail_once = false;
        return { ok: false, reason: "register_write_failed" };
      }
      const key = number_key(input.number_kind, input.number);
      const current = listings.get(key) ?? [];
      if (!marked_wrong_rows.some(
        (row) =>
          row.number_kind === input.number_kind &&
          row.number === input.number &&
          row.situation_id === input.situation_id,
      )) {
        marked_wrong_rows.push({
          number_kind: input.number_kind,
          number: input.number,
          situation_id: input.situation_id,
          source: input.source,
          marked_wrong: false,
          marked_wrong_by: "",
          marked_wrong_at: "",
        });
      }
      if (current.includes(input.situation_id)) {
        return { ok: true, already_listed: true };
      }
      listings.set(key, [...current, input.situation_id]);
      return { ok: true, already_listed: false };
    },
    async situations_listed_under_number(number_kind, number) {
      return [...(listings.get(number_key(number_kind, number)) ?? [])];
    },
    async situation_is_listed_in_the_created_rows(situation_id) {
      return {
        ok: true,
        listed: created_rows_written.has(`situation:${situation_id}`),
      };
    },
    async count_open_problems() {
      const open = [...created_rows_written.values()].filter(
        (row) =>
          row.created_kind === "situation" &&
          row.open === true &&
          row.opened_for_situation_id === "",
      );
      return { ok: true, value: open.length };
    },
    async mark_number_row_wrong(input) {
      const row = marked_wrong_rows.find(
        (row) =>
          row.number_kind === input.number_kind &&
          row.number === input.number &&
          row.situation_id === input.situation_id,
      );
      if (row === undefined) {
        return { ok: false };
      }
      row.marked_wrong = true;
      row.marked_wrong_by = input.marked_by;
      row.marked_wrong_at = input.marked_at;
      return { ok: true };
    },
    async write_a_created_row(row) {
      const key = `${row.created_kind}:${row.created_id}`;
      const existing = created_rows_written.get(key);
      created_rows_written.set(key, { ...row, created_time: existing?.created_time ?? row.created_time });
      return { ok: true, already_written: existing !== undefined };
    },
    async write_a_link_row(row) {
      const key = `${row.first_situation_id}|${row.second_situation_id}|${row.reason}`;
      const existing = link_rows_written.get(key);
      link_rows_written.set(key, { ...row });
      return { ok: true, already_written: existing !== undefined };
    },
    async read_a_situation_for_a_look(input_for_the_read) {
      const numbers = marked_wrong_rows
        .filter((row) => row.situation_id === input_for_the_read.situation_id)
        .map((row) => ({
          number_kind: row.number_kind,
          number: row.number,
          source: row.source,
        }));
      const link_partners = [...link_rows_written.values()]
        .filter(
          (row) =>
            row.first_situation_id === input_for_the_read.situation_id ||
            row.second_situation_id === input_for_the_read.situation_id,
        )
        .map((row) => ({
          other_situation_id: String(
            row.first_situation_id === input_for_the_read.situation_id
              ? row.second_situation_id
              : row.first_situation_id,
          ),
          reason: String(row.reason),
        }));
      return { ok: true, belongs_to_person_id: "", numbers, link_partners };
    },
    async read_stop_switches() {
      return { ok: true as const, ...switch_flags() };
    },
    async throw_stop_switch(input) {
      const checked = check_a_stop_switch_throw(input.settings, input);
      if (!checked.ok) return checked;
      stop_switch_states.set(
        `${checked.switch_name}|${checked.scope}`,
        checked.turned_on,
      );
      const use: StopSwitchUse = {
        use_number: stop_switch_uses.length + 1,
        switch_name: checked.switch_name as StopSwitchName,
        scope: checked.scope as StopSwitchScope,
        turned_on: checked.turned_on,
        thrown_by_person_id: input.settings.person_id,
        thrown_by_role: input.settings.role,
        second_person_id: checked.second_person_id ?? "",
        thrown_at: input.thrown_at,
      };
      stop_switch_uses.push(use);
      return {
        ok: true as const,
        switch_name: checked.switch_name,
        scope: checked.scope,
        turned_on: checked.turned_on,
        ...switch_flags(),
      };
    },
    hearer_invoke_count: () => 0,
    note_a_created_situation(situation_id) {
      created_rows_written.set(`situation:${situation_id}`, {
        created_kind: "situation",
        created_id: situation_id,
        created_time: "t1",
        team: "",
        unassigned_mark: false,
        opened_for_situation_id: "",
        open: true,
      });
    },
    read_a_number_row(number_kind, number, situation_id) {
      const row = marked_wrong_rows.find(
        (row) =>
          row.number_kind === number_kind &&
          row.number === number &&
          row.situation_id === situation_id,
      );
      return row === undefined ? undefined : { ...row };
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
    async situation_is_listed_in_the_created_rows(situation_id) {
      const response = await input.register_object().fetch(
        new Request(
          `https://register/read_created_rows?situation_id=${encodeURIComponent(situation_id)}`,
        ),
      );
      if (!response.ok) {
        return { ok: false, reason: "cannot_read" };
      }
      const body = (await response.json()) as { listed?: boolean };
      return { ok: true, listed: body.listed === true };
    },
    async mark_number_row_wrong(mark) {
      const response = await input.register_object().fetch(
        new Request("https://register/mark_number_row_wrong", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(mark),
        }),
      );
      if (!response.ok) {
        return { ok: false };
      }
      const body = (await response.json()) as { ok?: boolean };
      return { ok: body.ok === true };
    },
    async write_a_created_row(row) {
      const response = await input.register_object().fetch(
        new Request("https://register/write_created_row", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(row),
        }),
      );
      if (!response.ok) {
        return { ok: false, already_written: false };
      }
      const body = (await response.json()) as { ok?: boolean; already_written?: boolean };
      return { ok: body.ok === true, already_written: body.already_written === true };
    },
    async write_a_link_row(row) {
      const response = await input.register_object().fetch(
        new Request("https://register/write_link_row", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(row),
        }),
      );
      if (!response.ok) {
        return { ok: false, already_written: false };
      }
      const body = (await response.json()) as { ok?: boolean; already_written?: boolean };
      return { ok: body.ok === true, already_written: body.already_written === true };
    },
    async count_open_problems() {
      const response = await input.register_object().fetch(
        new Request("https://register/count_open_problems"),
      );
      if (!response.ok) {
        return { ok: false, reason: "cannot_read" };
      }
      const body = (await response.json()) as { ok?: boolean; open_problems?: number };
      if (body.ok !== true || typeof body.open_problems !== "number") {
        return { ok: false, reason: "cannot_read" };
      }
      return { ok: true, value: body.open_problems };
    },
    async read_a_situation_for_a_look(input_for_the_read) {
      const response = await input.register_object().fetch(
        new Request(
          `https://register/read_a_situation_for_a_look?situation_id=${encodeURIComponent(input_for_the_read.situation_id)}&numbers_tied_to_this_person_only=${input_for_the_read.numbers_tied_to_this_person_only}`,
        ),
      );
      if (!response.ok) {
        return { ok: false, reason: "cannot_read" };
      }
      return (await response.json()) as Awaited<
        ReturnType<BusinessRegisterDoor["read_a_situation_for_a_look"]>
      >;
    },
    async read_stop_switches() {
      try {
        const response = await input.register_object().fetch(
          new Request("https://register/read_stop_switches"),
        );
        if (!response.ok) {
          return { ok: false, reason: "cannot_read" };
        }
        const body = (await response.json()) as {
          ok?: boolean;
          stop_saving?: unknown;
          pause_notice_delivery?: unknown;
        };
        if (
          body.ok !== true ||
          typeof body.stop_saving !== "boolean" ||
          typeof body.pause_notice_delivery !== "boolean"
        ) {
          return { ok: false, reason: "cannot_read" };
        }
        return {
          ok: true,
          stop_saving: body.stop_saving,
          pause_notice_delivery: body.pause_notice_delivery,
        };
      } catch {
        return { ok: false, reason: "cannot_read" };
      }
    },
    async throw_stop_switch(throw_input) {
      try {
        const headers = new Headers({ "content-type": "application/json" });
        write_stop_switch_settings_header_on(headers, throw_input.settings);
        const response = await input.register_object().fetch(
          new Request("https://register/throw_stop_switch", {
            method: "POST",
            headers,
            body: JSON.stringify({
              switch_name: throw_input.switch_name,
              scope: throw_input.scope,
              turned_on: throw_input.turned_on,
            }),
          }),
        );
        const body = (await response.json()) as ThrowStopSwitchOutcome;
        if (body.ok !== undefined) return body;
        return {
          ok: false,
          outcome: "fault",
          reason_kind: "store_unavailable",
          rule_id: "R93",
          detail: `The register answered HTTP ${response.status} without a switch outcome.`,
        };
      } catch (error) {
        return {
          ok: false,
          outcome: "fault",
          reason_kind: "store_unavailable",
          rule_id: "R93",
          detail: `The register could not be reached for the switch throw: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
      }
    },
  };
}
