import { describe, it } from "vitest";

import {
  assert_append_only_leaves_old_version_payload_unchanged,
  assert_arrival_needs_work_pending_names_worker_and_memory,
  assert_answered_from_holds_pending_names_memory_only_not_worker,
  assert_commit_lands_version_wait_and_pending_together_with_locked_tx_order,
  assert_completed_pending_names_worker_and_memory,
  assert_crash_before_commit_leaves_nothing_after_commit_leaves_pending,
  assert_erasure_carry_out_refuses_author_not_allowed_on_this_save_path,
  assert_handoff_pending_names_conversation_manager_and_memory,
  assert_link_or_unlink_creates_no_acting_hearer_rows,
  assert_needs_work_builds_h1_acting_and_causer_freshness_without_register,
  assert_first_recorded_numbers_create_register_freshness_row,
  assert_opt_in_pending_includes_communication_consent,
  assert_outside_system_wait_pending_also_names_status_check,
  assert_outreach_pending_also_names_intake,
  assert_the_intake_row_goes_to_the_central_situations_present_person,
  assert_owner_alert_shaped_pending_also_names_owner_view,
  assert_pending_insert_failure_rolls_back_and_success_keeps_tx_order,
  assert_pending_notice_insert_preserves_four_tuple_uniqueness,
  assert_platform_rule_version_pending_names_worker_and_memory,
  assert_situation_save_folder_layout_exists,
  assert_situation_save_rejects_deliver_person_register_ai_outside_tx_broadcast,
  assert_update_worth_telling_pending_names_memory_and_communication_layer,
  assert_version_append_round_trip_leaves_prior_version_unchanged,
  assert_wait_cancel_lands_in_same_commit_without_business_wide_copy,
  assert_worker_conclusion_omits_writer_as_acting_hearer,
  assert_worker_conclusion_pending_names_conversation_manager_and_memory,
  assert_worker_save_pending_includes_cm_and_causer_freshness_not_worker,
} from "./assert_situation_save_piece_2_exact_rows";

describe("Situation Registrar piece 2 — situation save", () => {
  it("situation_save folder has the Spec module files", async () => {
    await assert_situation_save_folder_layout_exists();
  });

  it("commit lands version, wait change, and pending together with locked transaction order", async () => {
    await assert_commit_lands_version_wait_and_pending_together_with_locked_tx_order();
  });

  it("answered-from-holds pending names memory only, never the situation worker", async () => {
    await assert_answered_from_holds_pending_names_memory_only_not_worker();
  });

  it("arrival-needs-work pending names situation worker and memory", async () => {
    await assert_arrival_needs_work_pending_names_worker_and_memory();
  });

  it("needs-work builds H1 acting hearers plus causer freshness without a register row", async () => {
    await assert_needs_work_builds_h1_acting_and_causer_freshness_without_register();
  });

  it("first-recorded order number creates register freshness destination with causer person file", async () => {
    await assert_first_recorded_numbers_create_register_freshness_row();
  });

  it("worker conclusion omits the writer as an acting hearer", async () => {
    await assert_worker_conclusion_omits_writer_as_acting_hearer();
  });

  it("opt-in pending includes communication consent", async () => {
    await assert_opt_in_pending_includes_communication_consent();
  });

  it("platform-rule pending names worker and memory", async () => {
    await assert_platform_rule_version_pending_names_worker_and_memory();
  });

  it("completed pending names worker and memory", async () => {
    await assert_completed_pending_names_worker_and_memory();
  });

  it("worker conclusion pending names conversation manager and memory", async () => {
    await assert_worker_conclusion_pending_names_conversation_manager_and_memory();
  });

  it("outside-system wait pending also names the status-check service", async () => {
    await assert_outside_system_wait_pending_also_names_status_check();
  });

  it("owner-alert-shaped pending also names the owner view", async () => {
    await assert_owner_alert_shaped_pending_also_names_owner_view();
  });

  it("outreach pending also names intake", async () => {
    await assert_outreach_pending_also_names_intake();
  });

  it("the intake row goes to the central situation's present person, read afresh", async () => {
    await assert_the_intake_row_goes_to_the_central_situations_present_person();
  });

  it("link or unlink creates no acting-hearer pending rows", async () => {
    await assert_link_or_unlink_creates_no_acting_hearer_rows();
  });

  it("pending insert failure rolls back; success keeps transaction order", async () => {
    await assert_pending_insert_failure_rolls_back_and_success_keeps_tx_order();
  });

  it("crash before commit leaves nothing; crash after commit leaves pending", async () => {
    await assert_crash_before_commit_leaves_nothing_after_commit_leaves_pending();
  });

  it("append-only leaves the old version payload unchanged", async () => {
    await assert_append_only_leaves_old_version_payload_unchanged();
  });

  it("wait cancel lands in the same commit without business-wide waits or time-signals", async () => {
    await assert_wait_cancel_lands_in_same_commit_without_business_wide_copy();
  });

  it("worker save pending includes conversation manager and causer freshness, not the worker", async () => {
    await assert_worker_save_pending_includes_cm_and_causer_freshness_not_worker();
  });

  it("situation_save does not deliver, write person or register, call AI, or broadcast", async () => {
    await assert_situation_save_rejects_deliver_person_register_ai_outside_tx_broadcast();
  });

  it("version append round-trip leaves the prior version unchanged", async () => {
    await assert_version_append_round_trip_leaves_prior_version_unchanged();
  });

  it("pending notice insert preserves four-tuple uniqueness", async () => {
    await assert_pending_notice_insert_preserves_four_tuple_uniqueness();
  });

  it("update_worth_telling pending names memory and the communication layer", async () => {
    await assert_update_worth_telling_pending_names_memory_and_communication_layer();
  });

  it("erasure carry-out refuses author_not_allowed on this save path", async () => {
    await assert_erasure_carry_out_refuses_author_not_allowed_on_this_save_path();
  });

  it("handoff pending names conversation manager and memory", async () => {
    await assert_handoff_pending_names_conversation_manager_and_memory();
  });
});
