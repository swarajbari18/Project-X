/**
 * Runs only the live row for a 3 MiB line. Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_row_for_a_three_mebibyte_line.ts
 * It starts the private programs and stops each by process id, even when the row throws.
 *
 * Rejected: one shared --persist-to folder for both programs; a size limit that refuses or loses
 * a line (it is split into deliveries that fit, never refused).
 */
import { exit_code_for_a_run_that_may_have_left_a_process } from "./start_and_stop_wrangler_programs_on_private_ports";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev,
  start_the_large_line_world,
  stop_everything_the_large_line_row_started,
} from "./row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev";

const world = await start_the_large_line_world();
console.log(`node ${process.version}; run folder: ${world.check_folder_absolute}`);

let rows: Awaited<ReturnType<typeof run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev>> = [];
let error: unknown;
try {
  rows = await run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev(world);
} catch (caught) {
  error = caught;
} finally {
  console.log("\nStopped by process id:");
  for (const line of await stop_everything_the_large_line_row_started(world)) {
    console.log(`  ${line}`);
  }
}

for (const row of rows) {
  console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
  if (row.how_it_was_read) {
    console.log(`  read: ${row.how_it_was_read}`);
  }
  for (const line of row.seen_lines) {
    console.log(`  ${line}`);
  }
}
if (error) {
  console.log(`\nA row threw: ${error instanceof Error ? error.stack : String(error)}`);
}
const passed = !error && rows.length > 0 && rows.every((row) => row.passed);
remove_or_keep_the_run_folders_when_the_run_ends({ run_folders_absolute: [world.check_folder_absolute], whether_the_run_ended_well: passed });
process.exitCode = exit_code_for_a_run_that_may_have_left_a_process(passed ? 0 : 1);
