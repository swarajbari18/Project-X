import { describe, it } from "vitest";

import {
  assert_accept_chains_checks_save_freshness_then_starts_delivery,
  assert_accept_is_only_write_door_and_full_chain_order,
  assert_alarm_arms_only_when_undelivered_remain_and_is_not_wait_time_signal,
  assert_answered_from_holds_delivers_to_memory_only_not_worker,
  assert_conversation_manager_containment_map,
  assert_crash_after_commit_still_drains_and_second_deliver_is_noop,
  assert_day_one_transport_is_direct_invoke_not_platform_queue,
  assert_deliver_does_not_run_before_commit_and_uses_row_hearer_only,
  assert_deliver_one_invokes_only_named_memory_hearer,
  assert_deliver_once_then_again_marks_delivered_and_second_copy_changes_nothing,
  assert_drain_marks_successes_leaves_failures_pending_and_arms_iff_remain,
  assert_failed_hearer_leaves_pending_arms_retry_without_rolling_back_version,
  assert_leftover_freshness_rows_drain_and_second_apply_is_harmless,
  assert_an_old_person_file_notice_kind_still_delivers,
  assert_a_stored_old_kind_still_answers_every_read,
  assert_level_a_holds_version_refuse_and_notice_status,
  assert_level_a_kinds_are_the_ledger_refuse_notice_and_owed_write,
  assert_level_a_unchanged_when_level_b_depth_changes,
  assert_level_b_doors_refuse_changed_and_cross_when_recording_on,
  assert_level_b_off_in_beta_production_and_not_business_db,
  assert_mark_delivered_only_from_notice_delivery_without_side_jobs,
  assert_needs_work_delivers_to_worker_and_memory,
  assert_notice_delivery_folder_layout_exists,
  assert_overlay_additive_hearer_only_for_outside_system_wait_mark,
  assert_private_helper_needs_no_level_b_line,
  assert_product_writer_path_supplies_freshness_doors_and_starts_delivery,
  assert_rejected_delivery_strategies_are_not_shipped,
  assert_save_then_deliver_coexists_with_second_copy_noop,
  assert_writer_omit_filter_on_legal_pairs,
  assert_writer_success_after_freshness_while_delivery_may_still_run,
} from "./assert_notice_delivery_piece_4_exact_rows";

describe("Situation Registrar piece 4 — notice delivery and outer door", () => {
  it("notice_delivery folder has the Spec module files", async () => {
    await assert_notice_delivery_folder_layout_exists();
  });

  it("conversation manager holds intake loops and communication; worker stays outside", async () => {
    await assert_conversation_manager_containment_map();
  });

  it("accept chains checks save freshness then starts delivery; intake never calls worker", async () => {
    await assert_accept_chains_checks_save_freshness_then_starts_delivery();
  });

  it("accept alone is the write door with the full folder chain", async () => {
    await assert_accept_is_only_write_door_and_full_chain_order();
  });

  it("product writer path supplies person-file and register doors and starts delivery", async () => {
    await assert_product_writer_path_supplies_freshness_doors_and_starts_delivery();
  });

  it("writer success returns after freshness while delivery may still run", async () => {
    await assert_writer_success_after_freshness_while_delivery_may_still_run();
  });

  it("deliver once then again marks delivered and the second copy changes nothing", async () => {
    await assert_deliver_once_then_again_marks_delivered_and_second_copy_changes_nothing();
  });

  it("crash after commit still drains and a second deliver is a no-op", async () => {
    await assert_crash_after_commit_still_drains_and_second_deliver_is_noop();
  });

  it("drain marks successes leaves failures pending and arms retry only when rows remain", async () => {
    await assert_drain_marks_successes_leaves_failures_pending_and_arms_iff_remain();
  });

  it("failed hearer leaves pending arms retry without rolling back the version", async () => {
    await assert_failed_hearer_leaves_pending_arms_retry_without_rolling_back_version();
  });

  it("alarm arms only when undelivered remain and is not a wait time-signal", async () => {
    await assert_alarm_arms_only_when_undelivered_remain_and_is_not_wait_time_signal();
  });

  it("day-one transport is direct hearer invoke not a platform queue", async () => {
    await assert_day_one_transport_is_direct_invoke_not_platform_queue();
  });

  it("deliver does not run before commit and uses the hearer named on the row", async () => {
    await assert_deliver_does_not_run_before_commit_and_uses_row_hearer_only();
  });

  it("deliver one invokes only the named memory hearer", async () => {
    await assert_deliver_one_invokes_only_named_memory_hearer();
  });

  it("mark delivered happens only from notice_delivery without side jobs", async () => {
    await assert_mark_delivered_only_from_notice_delivery_without_side_jobs();
  });

  it("needs-work delivers to situation worker and memory and knowledge", async () => {
    await assert_needs_work_delivers_to_worker_and_memory();
  });

  it("answered-from-holds delivers to memory only never the situation worker", async () => {
    await assert_answered_from_holds_delivers_to_memory_only_not_worker();
  });

  it("a landed person-file row is marked delivered and a second apply is harmless", async () => {
    await assert_leftover_freshness_rows_drain_and_second_apply_is_harmless();
  });

  it("an undelivered person-file row stored under the old kind name is still delivered and marked, and no second row is written", async () => {
    await assert_an_old_person_file_notice_kind_still_delivers();
  });

  it("a stored version carrying an old change kind still answers every read, and no row is rewritten", async () => {
    await assert_a_stored_old_kind_still_answers_every_read();
  });

  it("save then deliver coexists with second-copy no-op in this Spec", async () => {
    await assert_save_then_deliver_coexists_with_second_copy_noop();
  });

  it("rejected delivery strategies are not shipped", async () => {
    await assert_rejected_delivery_strategies_are_not_shipped();
  });

  it("Level A holds version refuse and notice status with the product record", async () => {
    await assert_level_a_holds_version_refuse_and_notice_status();
  });

  it("Level B may record when workbench is on and is off in beta production", async () => {
    await assert_level_b_off_in_beta_production_and_not_business_db();
  });

  it("Level A stays unchanged when Level B depth changes", async () => {
    await assert_level_a_unchanged_when_level_b_depth_changes();
  });

  it("Level A kinds are the ledger, refusal, notice status, and owed-write landing", async () => {
    await assert_level_a_kinds_are_the_ledger_refuse_notice_and_owed_write();
  });

  it("Level B records named doors refuse changed and cross when recording is on", async () => {
    await assert_level_b_doors_refuse_changed_and_cross_when_recording_on();
  });

  it("a private helper needs no Level B line", async () => {
    await assert_private_helper_needs_no_level_b_line();
  });

  it("writer-omit filter holds on legal author hearer pairs", async () => {
    await assert_writer_omit_filter_on_legal_pairs();
  });

  it("overlay Exact asserts only the additive hearer for outside-system wait", async () => {
    await assert_overlay_additive_hearer_only_for_outside_system_wait_mark();
  });
});
