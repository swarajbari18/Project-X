import { advance_time_on_clock } from "./advance_time_on_clock";
import {
  fire_due_durable_object_alarms_after_named_clocks_moved,
  type NamedClockAlarmBridgeEnv,
} from "./named_clock_durable_object_alarm_bridge";
import type {
  SetOrAdvanceClockTimeOptions,
  WorkbenchClockDuration,
  WorkbenchClockIdentifier,
} from "./types_for_workbench_clock_instant_and_duration";

/**
 * Advance one named clock, then fire due Durable Object alarms through the
 * named-clock bridge (no wall sleep). Schedules are read from durable storage.
 */
export async function advance_named_clock_and_fire_due_alarms(
  env: NamedClockAlarmBridgeEnv,
  clockIdentifier: WorkbenchClockIdentifier,
  duration: WorkbenchClockDuration,
  options?: SetOrAdvanceClockTimeOptions,
): Promise<{ fired_schedule_keys: string[] }> {
  advance_time_on_clock(clockIdentifier, duration, options);
  return fire_due_durable_object_alarms_after_named_clocks_moved(env);
}
