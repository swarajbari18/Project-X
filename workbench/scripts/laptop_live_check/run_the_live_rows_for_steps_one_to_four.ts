/**
 * Runs the live rows built so far against the temporary registrar copy and prints each row's
 * raw lines. Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_steps_one_to_four.ts
 * Everything it starts is stopped by process id (interrupt first), even when a row throws.
 */
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  run_folders_of_this_private_world,
  run_rows_and_always_stop_the_programs_this_check_started,
  start_the_private_programs_around_a_temporary_registrar_copy,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";
import { run_row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files } from "./row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files";
import { run_row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy } from "./row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy";
import { run_row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it } from "./row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it";
import { run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe } from "./row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe";
import {
  find_the_scratch_keys_the_probe_saw_after,
  lines_open_an_alarm_delivery_run,
  list_the_write_path_functions_missing_from,
  run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row,
  run_row_every_call_has_one_went_in_and_every_caller_is_a_call_in_the_same_recording,
  run_row_the_calls_of_one_curl_hang_where_the_code_runs_them_and_carry_the_part_of_the_registrar,
  run_row_the_scratch_lines_include_went_in_for_the_registrar_functions,
} from "./rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl";
import { read_every_batch_the_probe_saw, read_scratch_lines_through_the_tee_probe } from "./read_what_the_tee_probe_saw_and_the_lines_it_can_read_back";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import { wait_for_something_to_appear } from "./small_helpers_for_live_rows";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import { run_the_live_row_for_one_storage_folder_per_program } from "./run_the_live_row_for_one_storage_folder_per_program";
import { run_the_live_row_for_nothing_left_running } from "./run_the_live_row_for_nothing_left_running";
import { exit_code_for_a_run_that_may_have_left_a_process } from "./start_and_stop_wrangler_programs_on_private_ports";

// The ps proof at exit is installed by the first program start (start_and_stop_wrangler_programs_on_private_ports.ts):
// it stops any process group this run started that is still alive, prints the ps line, and fails the run if one survived.

const world = await start_the_private_programs_around_a_temporary_registrar_copy({
  whether_to_start_the_registrar_copy: false,
});
console.log(`Run folder: ${world.check_folder_absolute}`);
console.log(`Temporary registrar copy: ${world.registrar_copy_root_absolute}`);

const outcome = await run_rows_and_always_stop_the_programs_this_check_started(world, async () => {
  const results: LiveRowResult[] = [];
  results.push(await run_row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files(world));
  if (world.registrar_copy) {
    results.push(await run_row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy(world));
    results.push(
      await run_row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it(
        world,
        world.registrar_copy.log_file_absolute,
      ),
    );
    results.push(await run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe());
    const entries_before_the_curl = await read_every_batch_the_probe_saw();
    const batches_before_the_curl = entries_before_the_curl.length;
    const scratch_keys_known_before_the_curl = new Set(
      entries_before_the_curl
        .filter((entry) => entry.request_kind === "batch" && entry.ephemeral_watch_key)
        .map((entry) => entry.ephemeral_watch_key),
    );
    const curl_answer = send_the_locked_curl_to_the_registrar_copy();
    let outcome_in_answer = "";
    try {
      outcome_in_answer = String((JSON.parse(curl_answer.answer_text) as { result?: { outcome?: string } }).result?.outcome ?? "");
    } catch {
      outcome_in_answer = `not JSON: ${curl_answer.answer_text.slice(0, 200)}`;
    }
    console.log(`\nLocked curl sent to the registrar copy; result.outcome in the answer: ${outcome_in_answer}`);
    /* The armed retry alarm runs delivery/retry beside the curl and makes its own tier-2
       scratch recordings. Pick this curl's write-path recording by what its stored lines hold
       (the required write-path functions), only among scratch keys new since before this curl,
       never by key order and never a recording an earlier curl opened. */
    const keys_that_are_alarm_runs = new Set<string>();
    let latest_new_scratch_keys: string[] = [];
    let write_path_candidates: string[] = [];
    await wait_for_something_to_appear(async () => {
      const new_keys = (await find_the_scratch_keys_the_probe_saw_after(batches_before_the_curl)).filter(
        (key) => !scratch_keys_known_before_the_curl.has(key),
      );
      latest_new_scratch_keys = new_keys;
      const hits: string[] = [];
      for (const key of new_keys) {
        if (keys_that_are_alarm_runs.has(key)) {
          continue;
        }
        const lines = await read_scratch_lines_through_the_tee_probe(key);
        if (list_the_write_path_functions_missing_from(lines).length === 0) {
          hits.push(key);
        } else if (lines_open_an_alarm_delivery_run(lines)) {
          keys_that_are_alarm_runs.add(key);
        }
      }
      if (hits.length > 0) {
        write_path_candidates = hits;
        return hits;
      }
      return undefined;
    });
    console.log(`New scratch keys the probe saw for that curl: ${latest_new_scratch_keys.join(", ") || "none"}`);
    if (write_path_candidates.length === 1) {
      const write_path_scratch_key = write_path_candidates[0]!;
      console.log(`Write-path scratch key (chosen by the required write-path functions held in its lines): ${write_path_scratch_key}`);
      const other_keys = latest_new_scratch_keys.filter((key) => key !== write_path_scratch_key);
      console.log(
        `Other new tier-2 scratch keys beside it (the armed alarm/delivery's own recorded runs): ${other_keys.length === 0 ? "none" : other_keys.join(", ")}`,
      );
      const reader_options = { scratch_key: write_path_scratch_key, read_lines: read_scratch_lines_through_the_tee_probe };
      results.push(await run_row_the_scratch_lines_include_went_in_for_the_registrar_functions(reader_options));
      results.push(await run_row_every_call_has_one_went_in_and_every_caller_is_a_call_in_the_same_recording(reader_options));
      results.push(await run_row_the_calls_of_one_curl_hang_where_the_code_runs_them_and_carry_the_part_of_the_registrar(reader_options));
    } else {
      results.push({
        row_in_words:
          "The locked curl made the registrar copy send lines under a new scratch key whose stored lines hold the write path",
        passed: false,
        seen_lines: [
          `Expected exactly one new scratch key holding the write-path functions; found ${write_path_candidates.length === 0 ? "none" : write_path_candidates.join(", ")} within 10 seconds. New scratch keys seen: ${latest_new_scratch_keys.length === 0 ? "none" : latest_new_scratch_keys.join(", ")}`,
        ],
      });
    }
    results.push(await run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row());
  }
  return results;
});

// The storage-folder row starts its own runs on the same live-check ports, so it runs only
// after the world above has stopped.
const storage_outcome = outcome.error ? undefined : await run_the_live_row_for_one_storage_folder_per_program();
// The nothing-left-running row also starts its own runs (and a Ctrl+C child), after the others.
// Its child files and folders go in WORKBENCH_SCRATCH_FOLDER when that is set; otherwise the row
// makes a fresh run folder under the repository root and removes it when the row passes.
const nothing_left_outcome = outcome.error
  ? undefined
  : await run_the_live_row_for_nothing_left_running({ ctrl_c_child_root: process.env.WORKBENCH_SCRATCH_FOLDER });
const every_row = [...(outcome.result ?? []), ...(storage_outcome ?? []), ...(nothing_left_outcome ?? [])];

for (const row of every_row) {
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
const whether_the_run_ended_well = !outcome.error && every_row.every((row) => row.passed);
process.exitCode = exit_code_for_a_run_that_may_have_left_a_process(whether_the_run_ended_well ? 0 : 1);
// The builder world's folders are this run's own: removed when the run ends well, kept (and named)
// after a failure, a time limit or Ctrl+C, so the red run can still be read.
remove_or_keep_the_run_folders_when_the_run_ends({
  run_folders_absolute: run_folders_of_this_private_world(world),
  whether_the_run_ended_well,
});
