/**
 * GT3 flip check: wrong expected beliefs must fail the gate (Node step after Vitest).
 */
import {
  assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock,
  wait_timer_clock_reads_ten_when_only_business_calendar_was_advanced,
} from "../tests/gate/advancing_one_named_clock_leaves_the_other_clock_unchanged";
import {
  assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data,
  bloom_read_of_bob_record_B_1_returns_ok_instead_of_refused,
} from "../tests/gate/forbidden_cross_shop_read_when_bloom_asks_for_bobs_record_B_1";
import {
  assert_http_body_unchanged_when_dev_log_path_misbehaves,
  wrong_body_that_would_pass_a_loose_gate,
} from "../tests/gate/logging_must_not_change_http_answer_when_dev_log_fails";
import {
  assert_after_display_number_1_is_changed_then_came_out,
  wrong_after_n_order_that_would_pass_a_loose_gate,
} from "../tests/gate/read_after_display_number_returns_changed_then_came_out";
import { assert_mid_rank_child_used_shift_and_bumped_parent_came_out } from "../tests/gate/mid_rank_child_insert_shifts_later_display_numbers_not_fallback_only";
import { assert_finished_run_walk_apply_path_within_100_ms } from "../tests/gate/finished_run_walk_apply_path_completes_within_one_tenth_second";
import {
  assert_bundled_profiles_match_disk_for_simulation_controls,
  assert_simulation_controls_hidden_under_quiet_and_shown_under_full,
} from "../tests/gate/simulation_controls_hidden_on_quiet_shown_on_full_profile";
import {
  assert_alarm_handler_ran_exactly_once,
  empty_durable_schedule_ledger_wrongly_treated_as_recorded,
  zero_alarm_runs_wrongly_treated_as_success,
} from "../tests/gate/named_clock_advance_fires_durable_object_alarm_once";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "../tests/gate/count_the_broken_version_failed_only_by_the_rows_own_words";

function fail(message: string): never {
  console.error(`workbench-gate (flip check): ${message}`);
  process.exit(1);
}

if (process.env.WORKBENCH_GATE_SIMULATE_FLIP_FAILURE === "1") {
  fail(
    "Simulated anti-cheat flip failure for gate self-check: expected value deliberately wrong.",
  );
}

try {
  assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data();
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}

if (bloom_read_of_bob_record_B_1_returns_ok_instead_of_refused()) {
  fail(
    "Anti-cheat flip check: Bloom must not succeed (outcome ok) when reading Bob-only record B-1.",
  );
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

try {
  assert_http_body_unchanged_when_dev_log_path_misbehaves(
    wrong_body_that_would_pass_a_loose_gate(),
  );
  fail(
    "Anti-cheat flip check: wrong DL4 probe body must not satisfy the locked byte-identical HTTP body assertion.",
  );
} catch (error) {
  count_the_broken_version_failed_only_by_the_rows_own_words(error, [
    "Business HTTP body must stay byte-identical when dev log push fails or succeeds",
  ]);
}

try {
  assert_after_display_number_1_is_changed_then_came_out(
    wrong_after_n_order_that_would_pass_a_loose_gate(),
  );
  fail(
    "Anti-cheat flip check: wrong after-N order must not satisfy the changed-then-came-out assertion.",
  );
} catch (error) {
  count_the_broken_version_failed_only_by_the_rows_own_words(error, [
    "First line after display number 1 must be the changed moment",
  ]);
}

try {
  assert_mid_rank_child_used_shift_and_bumped_parent_came_out(
    "fallback_renumber_whole_bucket",
    [
      { number: 1, display_line_number: 1 },
      { number: 3, display_line_number: 2 },
      { number: 2, display_line_number: 3 },
    ],
  );
  fail(
    "Anti-cheat flip check: fallback-only path label must not satisfy the mid-rank shift assertion.",
  );
} catch (error) {
  count_the_broken_version_failed_only_by_the_rows_own_words(error, [
    "Mid-rank child insert must use the shift path",
  ]);
}

try {
  assert_finished_run_walk_apply_path_within_100_ms(101);
  fail(
    "Anti-cheat flip check: walk apply path over 100 ms must not satisfy the WB13 latency assertion.",
  );
} catch (error) {
  count_the_broken_version_failed_only_by_the_rows_own_words(error, [
    "Finished-run walk apply path took",
  ]);
}

try {
  assert_bundled_profiles_match_disk_for_simulation_controls();
  assert_simulation_controls_hidden_under_quiet_and_shown_under_full();
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}

try {
  assert_alarm_handler_ran_exactly_once(1);
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}

if (!zero_alarm_runs_wrongly_treated_as_success(0)) {
  fail(
    "Anti-cheat flip check: zero alarm runs wrongly treated as success must be detectable.",
  );
}

if (!empty_durable_schedule_ledger_wrongly_treated_as_recorded(0)) {
  fail(
    "Anti-cheat flip check: empty durable named-clock schedule ledger wrongly treated as recorded must be detectable.",
  );
}

console.log(
  "workbench-gate (flip check): cross-shop read, clock independence, dev log HTTP isolation, after-N order, mid-rank shift, walk latency, profile controls, and named-clock alarm bridge anti-cheat probes — ok",
);