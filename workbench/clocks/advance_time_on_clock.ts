import { advance_time_in_registry } from "./movable_clock_registry_for_tests_and_simulation";
import type {
  SetOrAdvanceClockTimeOptions,
  WorkbenchClockDuration,
  WorkbenchClockIdentifier,
} from "./types_for_workbench_clock_instant_and_duration";

/**
 * Move one named clock forward by a duration; other named clocks stay unchanged.
 * Refuses a net backward move unless the story backward-time flag is present.
 * (Spec rule CL3: advancing clock A must not change clock B unless B is also set.)
 *
 * After advancing a clock that has Durable Object alarms scheduled, callers that
 * need those alarms must await
 * `fire_due_durable_object_alarms_after_named_clocks_moved` (SD3 bridge).
 */
export function advance_time_on_clock(
  clockIdentifier: WorkbenchClockIdentifier,
  duration: WorkbenchClockDuration,
  options?: SetOrAdvanceClockTimeOptions,
): void {
  advance_time_in_registry(clockIdentifier, duration, options);
}
