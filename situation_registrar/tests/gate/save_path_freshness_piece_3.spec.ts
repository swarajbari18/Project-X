import { describe, it } from "vitest";

import {
  assert_a_failed_freshness_write_arms_the_alarm_and_the_wake_delivers_the_owed_row,
  assert_business_isolation_from_object_binding_without_shop_column,
  assert_causer_freshness_uses_person_file_pending_retry_not_queue_or_lag_merge,
  assert_causer_person_file_holds_version_before_work_ends_and_told_before_send_sees_it,
  assert_ending_a_non_business_arrival_writes_no_situation_version,
  assert_exact_truth_reads_named_situation_not_lagging_business_wide_copy,
  assert_first_recorded_order_number_lists_this_situation_even_when_others_share_the_number,
  assert_freshness_call_order_is_causer_person_file_then_register_then_save_done,
  assert_freshness_meeting_points_run_here_without_full_register_or_book_of_waits,
  assert_freshness_rejects_queue_wait_lag_merge_distributed_tx_and_index_wait,
  assert_public_door_write_new_number_into_register_exists,
  assert_register_failure_blocks_save_done_and_leaves_register_freshness_pending,
  assert_save_path_freshness_folder_layout_exists,
  assert_save_path_writes_only_causer_person_file_not_watcher,
  assert_second_causer_freshness_apply_is_noop_person_file_holds_version_once,
  assert_told_before_send_reuses_person_file_write_without_appending_versions,
  assert_writer_success_after_freshness_while_acting_hearer_still_undelivered,
} from "./assert_save_path_freshness_piece_3_exact_rows";

describe("Situation Registrar piece 3 — save-path freshness", () => {
  it("save_path_freshness folder has the Spec module files", async () => {
    await assert_save_path_freshness_folder_layout_exists();
  });

  it("public door write_new_number_into_register exists as Spec names it", async () => {
    await assert_public_door_write_new_number_into_register_exists();
  });

  it("causer person file holds the version before work ends and told-before-send sees it", async () => {
    await assert_causer_person_file_holds_version_before_work_ends_and_told_before_send_sees_it();
  });

  it("first-recorded order number lists this situation even when others already share the number", async () => {
    await assert_first_recorded_order_number_lists_this_situation_even_when_others_share_the_number();
  });

  it("exact truth reads the named situation, not a lagging business-wide copy alone", async () => {
    await assert_exact_truth_reads_named_situation_not_lagging_business_wide_copy();
  });

  it("business isolation comes from object binding without a shop column", async () => {
    await assert_business_isolation_from_object_binding_without_shop_column();
  });

  it("Ending A non-business arrival writes no situation version", async () => {
    await assert_ending_a_non_business_arrival_writes_no_situation_version();
  });

  it("writer success returns after freshness while an acting hearer may still be undelivered", async () => {
    await assert_writer_success_after_freshness_while_acting_hearer_still_undelivered();
  });

  it("causer freshness uses person-file pending retry, not a queue or lag-merge", async () => {
    await assert_causer_freshness_uses_person_file_pending_retry_not_queue_or_lag_merge();
  });

  it("freshness meeting points run here without full register-and-people or book-of-waits", async () => {
    await assert_freshness_meeting_points_run_here_without_full_register_or_book_of_waits();
  });

  it("freshness call order is causer person file, then register if required, then save-done", async () => {
    await assert_freshness_call_order_is_causer_person_file_then_register_then_save_done();
  });

  it("rejects queue-wait, lag-merge, distributed TX, and index wait for save-done", async () => {
    await assert_freshness_rejects_queue_wait_lag_merge_distributed_tx_and_index_wait();
  });

  it("register failure blocks save-done and leaves register freshness pending", async () => {
    await assert_register_failure_blocks_save_done_and_leaves_register_freshness_pending();
  });

  it("a failed freshness write arms the alarm for a time, and the wake delivers the owed row", async () => {
    await assert_a_failed_freshness_write_arms_the_alarm_and_the_wake_delivers_the_owed_row();
  });

  it("second causer freshness apply is a no-op and the person file still shows the version once", async () => {
    await assert_second_causer_freshness_apply_is_noop_person_file_holds_version_once();
  });

  it("told-before-send reuses write_version_into_person_file without appending versions", async () => {
    await assert_told_before_send_reuses_person_file_write_without_appending_versions();
  });

  it("save path writes only the causer person file, not a watcher", async () => {
    await assert_save_path_writes_only_causer_person_file_not_watcher();
  });
});
