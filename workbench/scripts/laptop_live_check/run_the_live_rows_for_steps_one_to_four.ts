/**
 * Runs the live rows built so far against the temporary registrar copy and prints each row's
 * raw lines. Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_steps_one_to_four.ts
 * Everything it starts is stopped by process id (interrupt first), even when a row throws.
 */
import {
  run_rows_and_always_stop_the_programs_this_check_started,
  start_the_private_programs_around_a_temporary_registrar_copy,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";
import { run_row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files } from "./row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files";
import { run_row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy } from "./row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy";
import { run_row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it } from "./row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it";
import { run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe } from "./row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe";
import {
  find_the_scratch_keys_the_probe_saw_after,
  run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row,
  run_row_every_call_has_one_went_in_and_every_caller_is_a_call_in_the_same_recording,
  run_row_the_calls_of_one_curl_hang_where_the_code_runs_them_and_carry_the_part_of_the_registrar,
  run_row_the_scratch_lines_include_went_in_for_the_registrar_functions,
} from "./rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl";
import { run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev } from "./row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev";
import { read_every_batch_the_probe_saw, read_scratch_lines_through_the_tee_probe } from "./read_what_the_tee_probe_saw_and_the_lines_it_can_read_back";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import { wait_for_something_to_appear } from "./small_helpers_for_live_rows";
import type { LiveRowResult } from "./small_helpers_for_live_rows";

const world = await start_the_private_programs_around_a_temporary_registrar_copy({
  whether_to_start_the_registrar_copy: false,
});
console.log(`Run folder (left in place): ${world.check_folder_absolute}`);
console.log(`Temporary registrar copy (left in place): ${world.registrar_copy_root_absolute}`);

const outcome = await run_rows_and_always_stop_the_programs_this_check_started(world, async () => {
  const results: LiveRowResult[] = [];
  results.push(await run_row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files(world));
  results.push(...(await run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev(world)));
  if (world.registrar_copy) {
    results.push(await run_row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy(world));
    results.push(
      await run_row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it(
        world,
        world.registrar_copy.log_file_absolute,
      ),
    );
    results.push(await run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe());
    const keys_seen: string[] = [];
    const batches_before_the_curl = (await read_every_batch_the_probe_saw()).length;
    const curl_answer = send_the_locked_curl_to_the_registrar_copy();
    let outcome_in_answer = "";
    try {
      outcome_in_answer = String((JSON.parse(curl_answer.answer_text) as { result?: { outcome?: string } }).result?.outcome ?? "");
    } catch {
      outcome_in_answer = `not JSON: ${curl_answer.answer_text.slice(0, 200)}`;
    }
    console.log(`\nLocked curl sent to the registrar copy; result.outcome in the answer: ${outcome_in_answer}`);
    const scratch_keys = await wait_for_something_to_appear(async () => {
      const keys = await find_the_scratch_keys_the_probe_saw_after(batches_before_the_curl);
      return keys.length > 0 ? keys : undefined;
    });
    console.log(`Scratch keys the probe saw for that curl: ${scratch_keys?.join(", ") ?? "none"}`);
    if (scratch_keys && scratch_keys.length >= 1) {
      keys_seen.push(...scratch_keys);
      const reader_options = { scratch_key: scratch_keys[0]!, read_lines: read_scratch_lines_through_the_tee_probe };
      results.push(await run_row_the_scratch_lines_include_went_in_for_the_registrar_functions(reader_options));
      results.push(await run_row_every_call_has_one_went_in_and_every_caller_is_a_call_in_the_same_recording(reader_options));
      results.push(await run_row_the_calls_of_one_curl_hang_where_the_code_runs_them_and_carry_the_part_of_the_registrar(reader_options));
    } else {
      results.push({ row_in_words: "The locked curl made the registrar copy send lines under one scratch key", passed: false, seen_lines: ["No scratch key was seen."] });
    }
    results.push(await run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row({ keys_already_seen_for_earlier_curls: keys_seen }));
  }
  return results;
});

for (const row of outcome.result ?? []) {
  console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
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
