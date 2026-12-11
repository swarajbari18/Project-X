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
} catch {
  // expected
}

try {
  assert_after_display_number_1_is_changed_then_came_out(
    wrong_after_n_order_that_would_pass_a_loose_gate(),
  );
  fail(
    "Anti-cheat flip check: wrong after-N order must not satisfy the changed-then-came-out assertion.",
  );
} catch {
  // expected
}

try {
  assert_mid_rank_child_used_shift_and_bumped_parent_came_out(
    "fallback_renumber_whole_bucket",
    [
      { logical_line_id: "rs8-parent-in", display_line_number: 1 },
      { logical_line_id: "rs8-child-in", display_line_number: 2 },
      { logical_line_id: "rs8-parent-out", display_line_number: 3 },
    ],
  );
  fail(
    "Anti-cheat flip check: fallback-only path label must not satisfy the mid-rank shift assertion.",
  );
} catch {
  // expected
}

console.log(
  "workbench-gate (flip check): cross-shop read, clock independence, dev log HTTP isolation, after-N order, and mid-rank shift anti-cheat probes — ok",
);