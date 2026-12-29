import { describe, it } from "vitest";

import {
  assert_a_failed_mark_leaves_the_row_pending_and_the_version_stands,
  assert_a_failed_try_is_readable_with_its_count_reason_and_next_try_time_after_a_restart,
  assert_a_hearer_reads_the_exact_situation_not_the_lagging_index_copy,
  assert_a_hearer_that_answers_late_is_not_treated_as_failed,
  assert_a_restart_re_arms_the_alarm_from_the_stored_next_try_time,
  assert_a_second_delivery_of_version_six_changes_nothing,
  assert_a_stopped_hearer_then_a_drain_applies_the_notice_with_no_new_save,
  assert_a_withdrawal_and_a_return_are_stored_for_the_destination_delivered_and_never_counted,
  assert_lw5_joins_the_alarm_run_to_the_curl_run_and_finds_delivery_there,
  assert_one_alarm_while_undelivered_remain_and_none_after_the_last_delivery,
  assert_only_the_rows_hearer_is_invoked_with_the_typed_payload,
  assert_the_mark_marks_only_the_delivered_row_and_runs_no_side_jobs,
  assert_the_retry_alarm_is_the_objects_own_alarm_and_its_handler_drains,
  assert_the_retry_gaps_double_from_the_stored_schedule_and_cap_at_five_minutes,
  assert_the_send_budget_counts_in_the_receivers_store_and_refuses_the_fourth,
  assert_the_ten_second_hearer_limit_is_one_code_constant_and_a_changed_value_changes_the_give_up,
  assert_the_writer_does_not_wait_for_a_slow_hearer,
  assert_three_failed_tries_are_counted_and_the_success_is_the_fourth,
} from "./assert_a_real_alarm_exact_rows";

describe("Situation Registrar piece 6.3 — telling other parts, with a real alarm", () => {
  it("the retry alarm is the object’s own alarm and its handler drains", async () => {
    await assert_the_retry_alarm_is_the_objects_own_alarm_and_its_handler_drains();
  });

  it("a restart re-arms the alarm from the stored next-try time", async () => {
    await assert_a_restart_re_arms_the_alarm_from_the_stored_next_try_time();
  });

  it("a stopped hearer keeps its notice, and a drain after it answers applies it with no new save", async () => {
    await assert_a_stopped_hearer_then_a_drain_applies_the_notice_with_no_new_save();
  });

  it("three failed tries are counted and the success is the fourth", async () => {
    await assert_three_failed_tries_are_counted_and_the_success_is_the_fourth();
  });

  it("the writer’s answer does not wait for a slow hearer", async () => {
    await assert_the_writer_does_not_wait_for_a_slow_hearer();
  });

  it("a failed mark leaves the row pending and the version stands", async () => {
    await assert_a_failed_mark_leaves_the_row_pending_and_the_version_stands();
  });

  it("the send budget counts in the receiver’s store and refuses the fourth send", async () => {
    await assert_the_send_budget_counts_in_the_receivers_store_and_refuses_the_fourth();
  });

  it("a withdrawal and a return are stored for the destination, delivered, and never counted", async () => {
    await assert_a_withdrawal_and_a_return_are_stored_for_the_destination_delivered_and_never_counted();
  });

  it("a second delivery of version six changes nothing", async () => {
    await assert_a_second_delivery_of_version_six_changes_nothing();
  });

  it("a hearer reads the exact situation, not the lagging index copy", async () => {
    await assert_a_hearer_reads_the_exact_situation_not_the_lagging_index_copy();
  });

  it("one alarm while undelivered rows remain, and none after the last delivery", async () => {
    await assert_one_alarm_while_undelivered_remain_and_none_after_the_last_delivery();
  });

  it("a hearer that answers late is not treated as failed", async () => {
    await assert_a_hearer_that_answers_late_is_not_treated_as_failed();
  });

  it("only the row’s hearer is invoked, with the typed payload", async () => {
    await assert_only_the_rows_hearer_is_invoked_with_the_typed_payload();
  });

  it("the mark marks only the delivered row and runs no side jobs", async () => {
    await assert_the_mark_marks_only_the_delivered_row_and_runs_no_side_jobs();
  });

  it("the ten-second hearer limit is one code constant, and a changed value changes the give-up", async () => {
    await assert_the_ten_second_hearer_limit_is_one_code_constant_and_a_changed_value_changes_the_give_up();
  });

  it("LW5: the alarm’s kept run is joined to the story’s recording and holds delivery, read from the real workbench recording machinery", async () => {
    await assert_lw5_joins_the_alarm_run_to_the_curl_run_and_finds_delivery_there();
  });

  it("the retry gaps double from the stored schedule and cap at five minutes", async () => {
    await assert_the_retry_gaps_double_from_the_stored_schedule_and_cap_at_five_minutes();
  });

  it("a failed try is readable with its count, reason and next try time, after a restart too", async () => {
    await assert_a_failed_try_is_readable_with_its_count_reason_and_next_try_time_after_a_restart();
  });
});
