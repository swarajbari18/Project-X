/**
 * The stop-switch throw route at HEAD, kept as a test fixture: it checks the
 * switch name, scope and turned_on shape but has no role or second-person
 * check, so any role may throw for all businesses. It runs against the real
 * Business register store SQLite tables and writes the real state and use
 * rows. It is the old code the law names as a broken version for EX-R92. It is
 * test code; no product file imports it.
 */
import type { StoreSqlExecutor } from "../../shapes/shapes_door";
import { the_registrar_clock_reading_the_platform } from "../../shapes/shapes_door";
import {
  append_stop_switch_use_row,
  write_stop_switch_state_row,
} from "../../business_register_store/business_register_store_sqlite";
import {
  read_stop_switch_settings_from_request,
  read_stop_switches,
  type StopSwitchScope,
  type StopSwitchSettings,
} from "../../stop_switches/the_two_stop_switches";

export type OldSwitchRouteAnswer = {
  status: number;
  body: Record<string, unknown>;
};

type StopSwitchName = "stop_saving" | "pause_notice_delivery";

function is_a_stop_switch_name(value: unknown): value is StopSwitchName {
  return value === "stop_saving" || value === "pause_notice_delivery";
}

function is_a_stop_switch_scope(value: unknown): value is StopSwitchScope {
  return value === "one_business" || value === "all_businesses";
}

/** The old check: shape only; no role check and no second-person check. */
export function check_a_stop_switch_throw_at_HEAD(
  _settings: StopSwitchSettings,
  input: {
    switch_name: unknown;
    scope: unknown;
    turned_on: unknown;
  },
):
  | {
      ok: true;
      switch_name: StopSwitchName;
      scope: StopSwitchScope;
      turned_on: boolean;
    }
  | {
      ok: false;
      outcome: "refused";
      reason_kind: "shape_wrong";
      rule_id: "R91";
      detail: string;
    } {
  if (!is_a_stop_switch_name(input.switch_name)) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "shape_wrong",
      rule_id: "R91",
      detail: `There are exactly two stop switches; ${String(input.switch_name)} is not one.`,
    };
  }
  if (!is_a_stop_switch_scope(input.scope)) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "shape_wrong",
      rule_id: "R91",
      detail: `A stop-switch throw names scope one_business or all_businesses; got ${String(input.scope)}.`,
    };
  }
  if (typeof input.turned_on !== "boolean") {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "shape_wrong",
      rule_id: "R91",
      detail: "A stop-switch throw names turned_on true or false.",
    };
  }
  return {
    ok: true,
    switch_name: input.switch_name,
    scope: input.scope,
    turned_on: input.turned_on,
  };
}

/**
 * The old register store route for one throw: read the settings header the
 * same way, apply the old shape-only check, and write the real Business
 * register store's own SQLite state and use rows.
 */
export async function run_the_register_throw_stop_switch_route_at_HEAD(
  executor: StoreSqlExecutor,
  request: Request,
): Promise<OldSwitchRouteAnswer> {
  const settings_read = read_stop_switch_settings_from_request(request);
  if (!settings_read.ok) {
    return {
      status: 400,
      body: settings_read as unknown as Record<string, unknown>,
    };
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        status: 400,
        body: {
          ok: false,
          outcome: "refused",
          reason_kind: "shape_wrong",
          rule_id: "R91",
          detail: "The throw_stop_switch body must be one JSON object.",
        },
      };
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return {
      status: 400,
      body: {
        ok: false,
        outcome: "refused",
        reason_kind: "shape_wrong",
        rule_id: "R91",
        detail: "The throw_stop_switch body is not JSON.",
      },
    };
  }
  const checked = check_a_stop_switch_throw_at_HEAD(settings_read.settings, {
    switch_name: body.switch_name,
    scope: body.scope,
    turned_on: body.turned_on,
  });
  if (!checked.ok) {
    return {
      status: 400,
      body: checked as unknown as Record<string, unknown>,
    };
  }
  const thrown_at = the_registrar_clock_reading_the_platform.now();
  const second_person_id = settings_read.settings.second_person_id ?? "";
  return executor.with_one_transaction(() => {
    write_stop_switch_state_row(executor, {
      switch_name: checked.switch_name,
      scope: checked.scope,
      is_on: checked.turned_on,
      thrown_by_person_id: settings_read.settings.person_id,
      thrown_by_role: settings_read.settings.role,
      second_person_id,
      thrown_at,
    });
    append_stop_switch_use_row(executor, {
      switch_name: checked.switch_name,
      scope: checked.scope,
      turned_on: checked.turned_on,
      thrown_by_person_id: settings_read.settings.person_id,
      thrown_by_role: settings_read.settings.role,
      second_person_id,
      thrown_at,
    });
    const state = read_stop_switches(executor);
    if (!state.ok) {
      return {
        status: 503,
        body: {
          ok: false,
          outcome: "fault",
          reason_kind: "store_unavailable",
          rule_id: "R93",
          detail: state.detail,
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        switch_name: checked.switch_name,
        scope: checked.scope,
        turned_on: checked.turned_on,
        stop_saving: state.stop_saving,
        pause_notice_delivery: state.pause_notice_delivery,
      },
    };
  });
}
