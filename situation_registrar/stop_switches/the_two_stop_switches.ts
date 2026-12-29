import type { StoreSqlExecutor } from "../shapes/shapes_door";
import {
  append_stop_switch_use_row,
  read_stop_switch_state_rows,
  read_stop_switch_use_rows,
  write_stop_switch_state_row,
} from "../business_register_store/business_register_store_sqlite";

/**
 * The two stop switches (R91, R92, R93, R94): stop_saving and
 * pause_notice_delivery. There is no third, and any other name refuses
 * shape_wrong. State and every use live in the Business register object’s own
 * SQLite.
 */

export const STOP_SWITCH_NAMES = [
  "stop_saving",
  "pause_notice_delivery",
] as const;

export type StopSwitchName = (typeof STOP_SWITCH_NAMES)[number];

export const STOP_SWITCH_SCOPES = ["one_business", "all_businesses"] as const;
export type StopSwitchScope = (typeof STOP_SWITCH_SCOPES)[number];

export type ThrowerRole = "owner" | "configurator" | "product_team";

export type StopSwitchSettings = {
  shop: string;
  person_id: string;
  role: ThrowerRole;
  second_person_id?: string;
};

export const STOP_SWITCH_SETTINGS_HEADER_NAME = "x-tend-private-door-settings";

const TEND_SHOP_SETTING = "TEND_SHOP";
const TEND_PERSON_ID_SETTING = "TEND_PERSON_ID";
const TEND_ROLE_SETTING = "TEND_ROLE";
const TEND_SECOND_PERSON_ID_SETTING = "TEND_SECOND_PERSON_ID";

export type StopSwitchRefusal = {
  ok: false;
  outcome: "refused";
  reason_kind: "shape_wrong" | "author_not_allowed" | "parts_missing";
  rule_id: "R91" | "R92";
  detail: string;
};

export type StopSwitchFault = {
  ok: false;
  outcome: "fault";
  reason_kind: "store_unavailable";
  rule_id: "R93";
  detail: string;
};

export type ThrowStopSwitchOutcome =
  | {
      ok: true;
      switch_name: StopSwitchName;
      scope: StopSwitchScope;
      turned_on: boolean;
      stop_saving: boolean;
      pause_notice_delivery: boolean;
    }
  | StopSwitchRefusal
  | StopSwitchFault;

export type ReadStopSwitchSettingsOutcome =
  | { ok: true; settings: StopSwitchSettings }
  | StopSwitchRefusal;

export type StopSwitchUse = {
  use_number: number;
  switch_name: StopSwitchName;
  scope: StopSwitchScope;
  turned_on: boolean;
  thrown_by_person_id: string;
  thrown_by_role: ThrowerRole;
  second_person_id: string;
  thrown_at: string;
};

export type ReadStopSwitchesOutcome =
  | {
      ok: true;
      stop_saving: boolean;
      pause_notice_delivery: boolean;
      uses: StopSwitchUse[];
    }
  | { ok: false; reason: "cannot_read"; detail: string };

function a_role(value: unknown): value is ThrowerRole {
  return value === "owner" || value === "configurator" || value === "product_team";
}

function a_switch_name(value: unknown): value is StopSwitchName {
  return (
    typeof value === "string" &&
    (STOP_SWITCH_NAMES as readonly string[]).includes(value)
  );
}

function a_switch_scope(value: unknown): value is StopSwitchScope {
  return (
    typeof value === "string" &&
    (STOP_SWITCH_SCOPES as readonly string[]).includes(value)
  );
}

function a_refusal(
  reason_kind: StopSwitchRefusal["reason_kind"],
  rule_id: StopSwitchRefusal["rule_id"],
  detail: string,
): StopSwitchRefusal {
  return { ok: false, outcome: "refused", reason_kind, rule_id, detail };
}

/** Write the stop-switch settings into the one private door settings header. */
export function write_stop_switch_settings_header_on(
  headers: Headers,
  settings: StopSwitchSettings,
): void {
  const value: Record<string, string> = {
    [TEND_SHOP_SETTING]: settings.shop,
    [TEND_PERSON_ID_SETTING]: settings.person_id,
    [TEND_ROLE_SETTING]: settings.role,
  };
  if (
    typeof settings.second_person_id === "string" &&
    settings.second_person_id.length > 0
  ) {
    value[TEND_SECOND_PERSON_ID_SETTING] = settings.second_person_id;
  }
  headers.set(STOP_SWITCH_SETTINGS_HEADER_NAME, JSON.stringify(value));
}

/** Read the stop-switch settings from the request’s one settings header. */
export function read_stop_switch_settings_from_request(
  request: Request,
): ReadStopSwitchSettingsOutcome {
  const raw = request.headers.get(STOP_SWITCH_SETTINGS_HEADER_NAME);
  if (raw === null) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The request carries no ${STOP_SWITCH_SETTINGS_HEADER_NAME} header; a switch throw needs the thrower settings.`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return a_refusal(
      "parts_missing",
      "R92",
      `The ${STOP_SWITCH_SETTINGS_HEADER_NAME} header is not readable settings.`,
    );
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The ${STOP_SWITCH_SETTINGS_HEADER_NAME} header is not a settings object.`,
    );
  }
  const fields = parsed as Record<string, unknown>;
  const shop = fields[TEND_SHOP_SETTING];
  const person_id = fields[TEND_PERSON_ID_SETTING];
  const role = fields[TEND_ROLE_SETTING];
  const second = fields[TEND_SECOND_PERSON_ID_SETTING];
  if (typeof shop !== "string" || shop.length === 0) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The switch settings do not name a business in ${TEND_SHOP_SETTING}.`,
    );
  }
  if (typeof person_id !== "string" || person_id.length === 0) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The switch settings do not name the thrower in ${TEND_PERSON_ID_SETTING}.`,
    );
  }
  if (!a_role(role)) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The switch settings do not name a thrower role in ${TEND_ROLE_SETTING}.`,
    );
  }
  if (
    second !== undefined &&
    (typeof second !== "string" || second.length === 0)
  ) {
    return a_refusal(
      "parts_missing",
      "R92",
      `The switch settings second person in ${TEND_SECOND_PERSON_ID_SETTING} must be a non-empty string when given.`,
    );
  }
  const settings: StopSwitchSettings = {
    shop,
    person_id,
    role,
    ...(typeof second === "string" && second.length > 0
      ? { second_person_id: second }
      : {}),
  };
  return { ok: true, settings };
}

export type CheckedStopSwitchThrow =
  | {
      ok: true;
      switch_name: StopSwitchName;
      scope: StopSwitchScope;
      turned_on: boolean;
      second_person_id?: string;
    }
  | StopSwitchRefusal;

/**
 * Validate one throw against the fixed tables: exactly two switch names, the
 * two scopes, and the role/second-person matrix (R91, R92).
 */
export function check_a_stop_switch_throw(
  settings: StopSwitchSettings,
  input: {
    switch_name: unknown;
    scope: unknown;
    turned_on: unknown;
  },
): CheckedStopSwitchThrow {
  if (!a_switch_name(input.switch_name)) {
    return a_refusal(
      "shape_wrong",
      "R91",
      `There are exactly two stop switches, stop_saving and pause_notice_delivery; ${String(input.switch_name)} is not one.`,
    );
  }
  if (!a_switch_scope(input.scope)) {
    return a_refusal(
      "shape_wrong",
      "R91",
      `A stop-switch throw names scope one_business or all_businesses; got ${String(input.scope)}.`,
    );
  }
  if (typeof input.turned_on !== "boolean") {
    return a_refusal(
      "shape_wrong",
      "R91",
      "A stop-switch throw names turned_on true or false.",
    );
  }
  if (typeof settings.person_id !== "string" || settings.person_id.length === 0) {
    return a_refusal(
      "parts_missing",
      "R92",
      "A stop-switch throw must name the thrower’s person id.",
    );
  }
  if (input.scope === "one_business") {
    if (settings.role !== "owner" && settings.role !== "configurator") {
      return a_refusal(
        "author_not_allowed",
        "R92",
        `Only a business’s owner or configurator throws a switch for one business; ${String(settings.role)} may not.`,
      );
    }
    return {
      ok: true,
      switch_name: input.switch_name,
      scope: input.scope,
      turned_on: input.turned_on,
    };
  }
  if (settings.role !== "product_team") {
    return a_refusal(
      "author_not_allowed",
      "R92",
      `Only the product team throws a switch for all businesses; ${String(settings.role)} may not.`,
    );
  }
  if (
    typeof settings.second_person_id !== "string" ||
    settings.second_person_id.length === 0
  ) {
    return a_refusal(
      "parts_missing",
      "R92",
      "An all-businesses throw needs a second product-team person.",
    );
  }
  if (settings.second_person_id === settings.person_id) {
    return a_refusal(
      "parts_missing",
      "R92",
      "An all-businesses throw needs a second person different from the thrower.",
    );
  }
  return {
    ok: true,
    switch_name: input.switch_name,
    scope: input.scope,
    turned_on: input.turned_on,
    second_person_id: settings.second_person_id,
  };
}

/**
 * Throw one switch in the business register object’s own SQLite: update the
 * one state row per (switch, scope), append one use row, and answer the
 * resulting state (R91, R92).
 */
export function throw_stop_switch(
  executor: StoreSqlExecutor,
  settings: StopSwitchSettings,
  input: {
    switch_name: unknown;
    scope: unknown;
    turned_on: unknown;
    thrown_at: string;
  },
): ThrowStopSwitchOutcome {
  const checked = check_a_stop_switch_throw(settings, input);
  if (!checked.ok) return checked;
  return executor.with_one_transaction(() => {
    const second_person_id = checked.second_person_id ?? "";
    write_stop_switch_state_row(executor, {
      switch_name: checked.switch_name,
      scope: checked.scope,
      is_on: checked.turned_on,
      thrown_by_person_id: settings.person_id,
      thrown_by_role: settings.role,
      second_person_id,
      thrown_at: input.thrown_at,
    });
    append_stop_switch_use_row(executor, {
      switch_name: checked.switch_name,
      scope: checked.scope,
      turned_on: checked.turned_on,
      thrown_by_person_id: settings.person_id,
      thrown_by_role: settings.role,
      second_person_id,
      thrown_at: input.thrown_at,
    });
    const state = read_stop_switches(executor);
    if (!state.ok) {
      throw new Error(state.detail);
    }
    return {
      ok: true as const,
      switch_name: checked.switch_name,
      scope: checked.scope,
      turned_on: checked.turned_on,
      stop_saving: state.stop_saving,
      pause_notice_delivery: state.pause_notice_delivery,
    };
  });
}

/** Read the effective switch state and every recorded use, in append order. */
export function read_stop_switches(
  executor: StoreSqlExecutor,
): ReadStopSwitchesOutcome {
  try {
    const state_rows = read_stop_switch_state_rows(executor);
    const use_rows = read_stop_switch_use_rows(executor);
    const is_on = (name: StopSwitchName): boolean =>
      state_rows.some((row) => row.switch_name === name && row.is_on === 1);
    return {
      ok: true,
      stop_saving: is_on("stop_saving"),
      pause_notice_delivery: is_on("pause_notice_delivery"),
      uses: use_rows.map((row) => ({
        use_number: row.use_number,
        switch_name: row.switch_name as StopSwitchName,
        scope: row.scope as StopSwitchScope,
        turned_on: row.turned_on === 1,
        thrown_by_person_id: row.thrown_by_person_id,
        thrown_by_role: row.thrown_by_role as ThrowerRole,
        second_person_id: row.second_person_id,
        thrown_at: row.thrown_at,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not read its stop switches: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}
