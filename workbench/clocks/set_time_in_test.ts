import { set_time_in_registry } from "./movable_clock_registry_for_tests_and_simulation";
import type {
  SetOrAdvanceClockTimeOptions,
  WorkbenchClockIdentifier,
  WorkbenchClockInstant,
} from "./types_for_workbench_clock_instant_and_duration";

/**
 * Set one named clock to an instant; other clocks in the same run stay at their own instants.
 * Refuses moving to an earlier instant unless options carry the story backward-time flag (exact refusal copy is open item 3).
 * (Spec rules CL2, CL3.)
 */
export function set_time_in_test(
  clockIdentifier: WorkbenchClockIdentifier,
  instant: WorkbenchClockInstant,
  options?: SetOrAdvanceClockTimeOptions,
): void {
  set_time_in_registry(clockIdentifier, instant, options);
}