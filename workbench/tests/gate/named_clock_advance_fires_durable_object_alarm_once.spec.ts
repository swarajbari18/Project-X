import { env } from "cloudflare:test";
import { beforeEach, describe, it } from "vitest";

import { advance_named_clock_and_fire_due_alarms } from "../../clocks/advance_named_clock_and_fire_due_alarms";
import { advance_time_on_clock } from "../../clocks/advance_time_on_clock";
import {
  count_unfired_named_clock_alarm_schedules_in_durable_ledger,
  fire_due_durable_object_alarms_after_named_clocks_moved,
  reset_named_clock_alarm_bridge_for_isolated_test_run,
  schedule_durable_object_alarm_on_named_clock,
} from "../../clocks/named_clock_durable_object_alarm_bridge";
import { reset_all_movable_clocks_for_isolated_test_run } from "../../clocks/movable_clock_registry_for_tests_and_simulation";
import { set_time_in_test } from "../../clocks/set_time_in_test";
import {
  assert_alarm_handler_ran_exactly_once,
  assert_unfired_schedule_still_in_durable_ledger,
} from "./named_clock_advance_fires_durable_object_alarm_once";

const ALARM_CLOCK = "wait_timer_clock_for_situation_worker";
const OTHER_CLOCK = "business_calendar_clock_for_priya";
const START = "2026-12-02T09:00:00.000Z";
const FIRE_AT = "2026-12-02T10:00:00.000Z";
const PROBE_OBJECT_NAME = "named-clock-alarm-probe-singleton";

describe("named clock durable object alarm bridge", () => {
  beforeEach(async () => {
    reset_all_movable_clocks_for_isolated_test_run();
    await reset_named_clock_alarm_bridge_for_isolated_test_run(env);
  });

  it("fires the probe alarm handler once when the scheduled named clock reaches the instant", async () => {
    const id = env.NAMED_CLOCK_ALARM_PROBE.idFromName(PROBE_OBJECT_NAME);
    const stub = env.NAMED_CLOCK_ALARM_PROBE.get(id);

    set_time_in_test(ALARM_CLOCK, START);
    set_time_in_test(OTHER_CLOCK, START);
    await schedule_durable_object_alarm_on_named_clock(env, {
      clock_identifier: ALARM_CLOCK,
      fire_when_clock_reaches: FIRE_AT,
      target_object_name: PROBE_OBJECT_NAME,
      schedule_key: "probe-alarm-on-wait-timer",
    });

    const unfired_before_due =
      await count_unfired_named_clock_alarm_schedules_in_durable_ledger(env);
    assert_unfired_schedule_still_in_durable_ledger(unfired_before_due);

    advance_time_on_clock(OTHER_CLOCK, { hours: 2 });
    await fire_due_durable_object_alarms_after_named_clocks_moved(env);
    const after_other = await stub.fetch(
      "https://probe/alarm_handler_run_count",
    );
    const after_other_body = (await after_other.json()) as {
      alarm_handler_run_count: number;
    };
    if (after_other_body.alarm_handler_run_count !== 0) {
      throw new Error(
        "Advancing a different named clock must not fire the scheduled Durable Object alarm.",
      );
    }

    await advance_named_clock_and_fire_due_alarms(env, ALARM_CLOCK, {
      hours: 1,
    });
    const after_due = await stub.fetch("https://probe/alarm_handler_run_count");
    const after_due_body = (await after_due.json()) as {
      alarm_handler_run_count: number;
    };
    assert_alarm_handler_ran_exactly_once(
      after_due_body.alarm_handler_run_count,
    );

    await advance_named_clock_and_fire_due_alarms(env, ALARM_CLOCK, {
      hours: 1,
    });
    const after_again = await stub.fetch(
      "https://probe/alarm_handler_run_count",
    );
    const after_again_body = (await after_again.json()) as {
      alarm_handler_run_count: number;
    };
    assert_alarm_handler_ran_exactly_once(
      after_again_body.alarm_handler_run_count,
    );
  });

  it("still fires once after only Durable Object storage holds the schedule", async () => {
    const id = env.NAMED_CLOCK_ALARM_PROBE.idFromName(
      "named-clock-alarm-probe-after-durable-reload",
    );
    const stub = env.NAMED_CLOCK_ALARM_PROBE.get(id);

    set_time_in_test(ALARM_CLOCK, START);
    await schedule_durable_object_alarm_on_named_clock(env, {
      clock_identifier: ALARM_CLOCK,
      fire_when_clock_reaches: FIRE_AT,
      target_object_name: "named-clock-alarm-probe-after-durable-reload",
      schedule_key: "probe-alarm-survives-without-module-memory",
    });

    // No Worker module array to consult — fire path re-lists from Durable Object
    // storage only, which is the fresh-isolate shape.
    const unfired =
      await count_unfired_named_clock_alarm_schedules_in_durable_ledger(env);
    assert_unfired_schedule_still_in_durable_ledger(unfired);

    await advance_named_clock_and_fire_due_alarms(env, ALARM_CLOCK, {
      hours: 1,
    });
    const after_due = await stub.fetch("https://probe/alarm_handler_run_count");
    const after_due_body = (await after_due.json()) as {
      alarm_handler_run_count: number;
    };
    assert_alarm_handler_ran_exactly_once(
      after_due_body.alarm_handler_run_count,
    );
  });
});
