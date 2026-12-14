/**
 * Named-clock ↔ Durable Object alarm bridge (open item 5 option B).
 *
 * Product and tests schedule follow-ups against a named clock. Schedules live in
 * Durable Object SQLite so isolate hibernate/restart does not lose them. When
 * that clock is advanced to the scheduled instant, this bridge fires the target
 * Durable Object alarm handler once through a workbench-owned door — no wall sleep.
 */

import { read_time_from_registry } from "./movable_clock_registry_for_tests_and_simulation";
import type { NamedClockAlarmScheduleRow } from "./named_clock_alarm_schedule_ledger_durable_object";
import type {
  WorkbenchClockIdentifier,
  WorkbenchClockInstant,
} from "./types_for_workbench_clock_instant_and_duration";

export const WORKBENCH_FIRE_NAMED_CLOCK_ALARM_PATH =
  "/workbench_fire_alarm_due_to_named_clock";

export const NAMED_CLOCK_ALARM_SCHEDULE_LEDGER_SINGLETON =
  "named_clock_alarm_schedule_ledger_singleton";

export type NamedClockAlarmBridgeEnv = {
  NAMED_CLOCK_ALARM_SCHEDULE_LEDGER: DurableObjectNamespace;
  NAMED_CLOCK_ALARM_PROBE: DurableObjectNamespace;
};

export type NamedClockAlarmSchedule = {
  clock_identifier: WorkbenchClockIdentifier;
  fire_when_clock_reaches: WorkbenchClockInstant;
  /** idFromName for the Durable Object whose alarm handler must run. */
  target_object_name: string;
  schedule_key: string;
};

function parse_instant_to_epoch_ms(instant: WorkbenchClockInstant): number {
  const ms = Date.parse(instant);
  if (Number.isNaN(ms)) {
    throw new Error(
      `Named-clock alarm bridge needs an ISO instant with offset; got ${instant}.`,
    );
  }
  return ms;
}

function ledger_stub(env: NamedClockAlarmBridgeEnv): DurableObjectStub {
  const id = env.NAMED_CLOCK_ALARM_SCHEDULE_LEDGER.idFromName(
    NAMED_CLOCK_ALARM_SCHEDULE_LEDGER_SINGLETON,
  );
  return env.NAMED_CLOCK_ALARM_SCHEDULE_LEDGER.get(id);
}

/** Clears durable schedules so each gate story starts clean. */
export async function reset_named_clock_alarm_bridge_for_isolated_test_run(
  env: NamedClockAlarmBridgeEnv,
): Promise<void> {
  const response = await ledger_stub(env).fetch(
    "https://named-clock-alarm-schedule-ledger/reset-for-isolated-test",
    { method: "POST" },
  );
  if (!response.ok) {
    throw new Error(
      `Named-clock alarm schedule ledger reset failed; status ${response.status}.`,
    );
  }
}

/**
 * Record in Durable Object storage: when named clock C reaches instant T,
 * Durable Object X's alarm handler must run (via the workbench fire path).
 */
export async function schedule_durable_object_alarm_on_named_clock(
  env: NamedClockAlarmBridgeEnv,
  args: NamedClockAlarmSchedule,
): Promise<void> {
  const response = await ledger_stub(env).fetch(
    "https://named-clock-alarm-schedule-ledger/schedule",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        schedule_key: args.schedule_key,
        clock_identifier: args.clock_identifier,
        fire_when_clock_reaches: args.fire_when_clock_reaches,
        target_object_name: args.target_object_name,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Named-clock alarm schedule ledger failed to record schedule ${args.schedule_key}; status ${response.status}.`,
    );
  }
}

async function list_schedules_from_durable_ledger(
  env: NamedClockAlarmBridgeEnv,
): Promise<NamedClockAlarmScheduleRow[]> {
  const response = await ledger_stub(env).fetch(
    "https://named-clock-alarm-schedule-ledger/list-pending",
    { method: "POST" },
  );
  if (!response.ok) {
    throw new Error(
      `Named-clock alarm schedule ledger list failed; status ${response.status}.`,
    );
  }
  const body = (await response.json()) as {
    schedules: NamedClockAlarmScheduleRow[];
  };
  return body.schedules;
}

/**
 * After a named clock moves, fire every due scheduled alarm once.
 * Reads schedules only from Durable Object storage (no Worker module array).
 * Advancing a different clock does not fire schedules tied to another clock.
 */
export async function fire_due_durable_object_alarms_after_named_clocks_moved(
  env: NamedClockAlarmBridgeEnv,
): Promise<{
  fired_schedule_keys: string[];
}> {
  const schedules = await list_schedules_from_durable_ledger(env);
  const fired_schedule_keys: string[] = [];

  for (const pending of schedules) {
    if (pending.already_fired) {
      continue;
    }
    let clock_now: WorkbenchClockInstant;
    try {
      clock_now = read_time_from_registry(pending.clock_identifier);
    } catch {
      continue;
    }
    if (
      parse_instant_to_epoch_ms(clock_now) <
      parse_instant_to_epoch_ms(pending.fire_when_clock_reaches)
    ) {
      continue;
    }

    const target_id = env.NAMED_CLOCK_ALARM_PROBE.idFromName(
      pending.target_object_name,
    );
    const target_stub = env.NAMED_CLOCK_ALARM_PROBE.get(target_id);
    const response = await target_stub.fetch(
      `https://named-clock-alarm-bridge${WORKBENCH_FIRE_NAMED_CLOCK_ALARM_PATH}`,
      { method: "POST" },
    );
    if (!response.ok) {
      throw new Error(
        `Named-clock alarm bridge failed to fire schedule ${pending.schedule_key}; status ${response.status}.`,
      );
    }

    const mark = await ledger_stub(env).fetch(
      "https://named-clock-alarm-schedule-ledger/mark-fired",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schedule_key: pending.schedule_key }),
      },
    );
    if (!mark.ok) {
      throw new Error(
        `Named-clock alarm schedule ledger failed to mark ${pending.schedule_key} fired; status ${mark.status}.`,
      );
    }
    fired_schedule_keys.push(pending.schedule_key);
  }
  return { fired_schedule_keys };
}

/**
 * Gate helper: count unfired rows still in Durable Object storage (proves the
 * schedule is not only a Worker module array).
 */
export async function count_unfired_named_clock_alarm_schedules_in_durable_ledger(
  env: NamedClockAlarmBridgeEnv,
): Promise<number> {
  const schedules = await list_schedules_from_durable_ledger(env);
  return schedules.filter((row) => !row.already_fired).length;
}
