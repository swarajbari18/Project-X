/**
 * Gate: development injector emits the full moment catalog beyond Phase A
 * went_in / came_out alone.
 */
import {
  assert_instrumented_source_includes_non_phase_a_moment_kinds,
  instrument_sample_shop_cart_fixture_source,
  phase_a_only_instrumented_source_that_must_fail_assertion,
} from "../tests/gate/development_injector_emits_non_phase_a_moment_kinds";

function fail(message: string): never {
  console.error(`workbench-gate (development injector moment catalog): ${message}`);
  process.exit(1);
}

const instrumented = instrument_sample_shop_cart_fixture_source();
try {
  assert_instrumented_source_includes_non_phase_a_moment_kinds(instrumented);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

try {
  assert_instrumented_source_includes_non_phase_a_moment_kinds(
    phase_a_only_instrumented_source_that_must_fail_assertion(),
  );
  fail(
    "Anti-cheat flip: Phase-A-only instrumented source must not satisfy the full moment catalog assertion.",
  );
} catch {
  // expected
}

console.log(
  "workbench-gate (development injector moment catalog): non–Phase-A moment kinds present — ok",
);
