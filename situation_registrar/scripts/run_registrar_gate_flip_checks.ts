import { assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse } from "../tests/gate/assert_write_checks_piece_1_exact_rows";
import { prove_every_row_catches_its_fault } from "../tests/gate/fault_run_runner";
import { PIECE_61_ROWS_WITH_THEIR_FAULTS } from "../tests/gate/assert_four_stores_restart_exact_rows";
import { SAVE_AS_ONE_FLOW_ROWS_WITH_THEIR_FAULTS } from "../tests/gate/assert_the_save_as_one_flow_exact_rows";

/**
 * Flip checks:
 *  - mechanism Exact first-refuse-wins: the wrong belief (later checks still
 *    run) must fail;
 *  - every row a piece owns: the row runs on the real product (must pass) and
 *    under its fault (must fail). A row that stops catching its fault exits
 *    the gate non-zero.
 */
// The words of this check’s own failure, so a crash or another error never
// counts as caught.
const flip_check_expected_fail_words = [
  "Flip check expected writer to have run after shape refuse",
] as const;

let failed_as_required = false;
try {
  await assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  failed_as_required = flip_check_expected_fail_words.every((word) =>
    message.includes(word),
  );
  if (!failed_as_required) {
    console.error(
      `Flip check failed for another reason; expected the words ${flip_check_expected_fail_words.join(" | ")}; caught: ${message}`,
    );
  }
}

if (!failed_as_required) {
  console.error(
    "Flip check failed: wrong belief that later checks still run after the first refuse did not fail.",
  );
  process.exit(1);
}

await prove_every_row_catches_its_fault(PIECE_61_ROWS_WITH_THEIR_FAULTS);
await prove_every_row_catches_its_fault(SAVE_AS_ONE_FLOW_ROWS_WITH_THEIR_FAULTS);

console.log(
  "Flip check passed: wrong belief that later checks still run after the first refuse correctly failed, and every 6.1 and 6.2 row caught its fault.",
);
