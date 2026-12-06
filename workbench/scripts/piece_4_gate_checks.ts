/**
 * Superseded by piece 5 gate: Vitest CL3-a spec and run_gate_flip_checks.ts.
 * Do not run beside npm run workbench-gate.
 */
import {
  assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock,
  wait_timer_clock_reads_ten_when_only_business_calendar_was_advanced,
} from "../tests/gate/advancing_one_named_clock_leaves_the_other_clock_unchanged";

function fail(message: string): never {
  console.error(`workbench-gate (piece 4): ${message}`);
  process.exit(1);
}

try {
  assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock();
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}

if (wait_timer_clock_reads_ten_when_only_business_calendar_was_advanced()) {
  fail(
    "Anti-cheat flip check: wait_timer_clock_for_same_situation must not read Thursday 10:00 when only business_calendar_clock_for_priya was advanced.",
  );
}

console.log(
  "workbench-gate (piece 4): advancing business_calendar_clock_for_priya does not move wait_timer_clock_for_same_situation; anti-cheat flip check — ok",
);