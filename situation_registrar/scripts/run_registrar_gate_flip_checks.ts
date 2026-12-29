import { assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse } from "../tests/gate/assert_write_checks_piece_1_exact_rows";

/**
 * Flip check for mechanism Exact first-refuse-wins:
 * wrong belief (later checks still run) must fail.
 */
let failed_as_required = false;
try {
  assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse();
} catch {
  failed_as_required = true;
}

if (!failed_as_required) {
  console.error(
    "Flip check failed: wrong belief that later checks still run after the first refuse did not fail.",
  );
  process.exit(1);
}

console.log(
  "Flip check passed: wrong belief that later checks still run after the first refuse correctly failed.",
);
