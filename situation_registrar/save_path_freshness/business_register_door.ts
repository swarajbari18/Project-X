/**
 * Door into the business register Durable Object (real isolate or local double).
 * Lists situation ids under an order or incident number.
 *
 * Every door to another Durable Object is asynchronous.
 */

import {
  write_stop_switch_settings_header_on,
  type StopSwitchSettings,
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
