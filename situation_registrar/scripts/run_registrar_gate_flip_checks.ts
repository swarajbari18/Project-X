import { assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse } from "../tests/gate/assert_write_checks_piece_1_exact_rows";
import { prove_every_piece_61_row_catches_its_fault } from "../tests/gate/assert_four_stores_restart_exact_rows";

/**
 * Flip checks:
 *  - mechanism Exact first-refuse-wins: the wrong belief (later checks still
 *    run) must fail;
 *  - every row piece 6.1 owns: the row runs on the real product (must pass)
 *    and under its fault (must fail). A row that stops catching its fault
 *    exits the gate non-zero.
 */
let failed_as_required = false;
try {
  await assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse();
} catch {
  failed_as_required = true;
}

if (!failed_as_required) {
  console.error(
    "Flip check failed: wrong belief that later checks still run after the first refuse did not fail.",
  );
  process.exit(1);
}

await prove_every_piece_61_row_catches_its_fault();

console.log(
  "Flip check passed: wrong belief that later checks still run after the first refuse correctly failed, and every piece 6.1 row caught its fault.",
);
