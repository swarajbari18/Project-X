import { set_time_in_registry } from "./movable_clock_registry_for_tests_and_simulation";
import type {
  SetOrAdvanceClockTimeOptions,
  WorkbenchClockIdentifier,
  WorkbenchClockInstant,
} from "./types_for_workbench_clock_instant_and_duration";

/**
 * Set one named clock to an instant; other clocks in the same run stay at their own instants.
 * Refuses moving to an earlier instant unless options carry the story backward-time flag.
 *
 * After setting a clock that has Durable Object alarms scheduled, callers that
 * need those alarms must await
 * `fire_due_durable_object_alarms_after_named_clocks_moved` (SD3 bridge).
 */
export function set_time_in_test(
  clockIdentifier: WorkbenchClockIdentifier,
  instant: WorkbenchClockInstant,
  options?: SetOrAdvanceClockTimeOptions,
): void {
  set_time_in_registry(clockIdentifier, instant, options);
}
