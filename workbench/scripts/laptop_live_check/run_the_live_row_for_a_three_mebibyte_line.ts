/**
 * Runs only the live row for a 3 MiB line. Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_row_for_a_three_mebibyte_line.ts
 * It starts the private programs (no registrar copy) and stops each by process id, even when the row throws.
 */
import { run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev } from "./row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev";
import {
  run_rows_and_always_stop_the_programs_this_check_started,
  start_the_private_programs_around_a_temporary_registrar_copy,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";

const world = await start_the_private_programs_around_a_temporary_registrar_copy({
  whether_to_start_the_registrar_copy: false,
});
console.log(`node ${process.version}; run folder (left in place): ${world.check_folder_absolute}`);

const outcome = await run_rows_and_always_stop_the_programs_this_check_started(world, () =>
  run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev(world),
);

for (const row of outcome.result ?? []) {
  console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
  if (row.how_it_was_read) {
    console.log(`  read: ${row.how_it_was_read}`);
  }
  for (const line of row.seen_lines) {
    console.log(`  ${line}`);
  }
}
if (outcome.error) {
  console.log(`\nA row threw: ${outcome.error instanceof Error ? outcome.error.stack : String(outcome.error)}`);
}
console.log("\nStopped by process id:");
for (const line of outcome.stop_lines) {
  console.log(`  ${line}`);
}
process.exitCode = outcome.error || (outcome.result ?? []).some((row) => !row.passed) ? 1 : 0;
