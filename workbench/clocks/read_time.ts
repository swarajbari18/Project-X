import { read_time_from_registry } from "./movable_clock_registry_for_tests_and_simulation";
import type {
  WorkbenchClockIdentifier,
  WorkbenchClockInstant,
} from "./types_for_workbench_clock_instant_and_duration";

/**
 * Read the current instant on one named movable clock; tests never use wall clock time for business logic.
 * Throws WorkbenchClockNotSetError when the Given never set this clock.
 * (Spec rule CL3: moving one clock does not change another unless that clock is set too.)
 */
export function read_time(
  clockIdentifier: WorkbenchClockIdentifier,
): WorkbenchClockInstant {
  return read_time_from_registry(clockIdentifier);
}