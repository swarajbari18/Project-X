import { describe, it } from "vitest";

import {
  assert_author_table_allows_manager_completed_and_denies_worker_completed,
  assert_base_old_and_missing_refuse_without_already_saved,
  assert_completed_idempotency_key_returns_existing_version_without_save,
  assert_first_refuse_wins_and_later_checks_do_not_run,
  assert_the_check_order_is_shape_parts_writer_tip_idempotency_person_state_base,
  assert_form_valid_write_is_not_refused_for_business_merit_and_no_ai_on_path,
  assert_idempotency_hit_skips_state_base_and_save,
  assert_missing_required_fields_refuse_shape_wrong_through_outer_door,
  assert_new_code_accepts_current_and_previous_shape_versions_old_code_refuses_newer,
  assert_parts_missing_for_completed_without_outcome_and_pass_for_work_item_with_owner,
  assert_pending_notice_uniqueness_contract_four_tuple,
  assert_plain_check_functions_and_rejected_checker_designs,
  assert_refuse_and_fault_result_shape_uses_locked_reason_kinds,
  assert_refuse_is_return_value_not_throw_with_locked_reason_kind,
  assert_rejected_top_maps_are_not_the_component_structure,
  assert_reply_that_failed_to_cancel_wait_is_not_refused_for_that_alone,
  assert_required_write_fields_include_causer_and_numbers_list,
  assert_same_key_replays_and_new_key_rechecks_base,
  assert_save_call_chain_top_folders_are_exactly_four_named_folders,
  assert_situation_worker_completed_refuses_author_not_allowed_and_stops_before_save,
  assert_stale_built_on_refuses_built_on_old_version_and_tip_stays,
  assert_tip_store_is_outside_four_folder_map_and_checks_never_open_sqlite,
  assert_tip_unavailable_returns_store_unavailable_fault,
  assert_unknown_extra_field_refuses_shape_wrong,
  assert_version_row_shape_contract_fields_and_increasing_number,
  assert_worker_blocked_to_completed_refused_and_manager_completed_allowed,
  assert_write_checks_never_saves_and_refuses_from_fixed_tables_only,
  assert_write_goes_through_named_create_door,
} from "./assert_write_checks_piece_1_exact_rows";

describe("Situation Registrar piece 1 — write checks and shapes", () => {
  it("form-valid write is not refused for business merit and save path does not call AI", async () => {
    await assert_form_valid_write_is_not_refused_for_business_merit_and_no_ai_on_path();
  });

  it("missing required fields through the outer door refuse shape_wrong and save nothing", async () => {
    await assert_missing_required_fields_refuse_shape_wrong_through_outer_door();
  });

  it("situation worker writing completed refuses author_not_allowed before save", async () => {
    await assert_situation_worker_completed_refuses_author_not_allowed_and_stops_before_save();
  });

  it("completed idempotency key returns the existing version without calling save", async () => {
    await assert_completed_idempotency_key_returns_existing_version_without_save();
  });

  it("stale built-on refuses built_on_old_version and tip stays at six", async () => {
    await assert_stale_built_on_refuses_built_on_old_version_and_tip_stays();
  });

  it("refuse is a return value with a locked reason_kind, not a throw", async () => {
    await assert_refuse_is_return_value_not_throw_with_locked_reason_kind();
  });

  it("save call chain top folders are exactly the four named folders", async () => {
    await assert_save_call_chain_top_folders_are_exactly_four_named_folders();
  });

  it("rejected top maps are not the component structure", async () => {
    await assert_rejected_top_maps_are_not_the_component_structure();
  });

  it("tip store sits outside the four-folder map and checks never open SQLite", async () => {
    await assert_tip_store_is_outside_four_folder_map_and_checks_never_open_sqlite();
  });

  it("write_checks never saves and refuses from fixed tables only", async () => {
    await assert_write_checks_never_saves_and_refuses_from_fixed_tables_only();
  });

  it("reply with cancel partners present is not refused solely for failing to cancel in business terms", async () => {
    await assert_reply_that_failed_to_cancel_wait_is_not_refused_for_that_alone();
  });

  it("first refuse wins and later checks do not run", async () => {
    await assert_first_refuse_wins_and_later_checks_do_not_run();
  });

  it("check order is shape, parts, writer, tip, idempotency, person, state, base", async () => {
    await assert_the_check_order_is_shape_parts_writer_tip_idempotency_person_state_base();
  });

  it("idempotency hit returns existing version and skips state, base, and save", async () => {
    await assert_idempotency_hit_skips_state_base_and_save();
  });

  it("checks are plain functions; rejected checker designs are absent", async () => {
    await assert_plain_check_functions_and_rejected_checker_designs();
  });

  it("unknown extra field refuses shape_wrong with handwritten checks", async () => {
    await assert_unknown_extra_field_refuses_shape_wrong();
  });

  it("unavailable tip door returns store_unavailable fault", async () => {
    await assert_tip_unavailable_returns_store_unavailable_fault();
  });

  it("author table allows manager completed and denies worker completed", async () => {
    await assert_author_table_allows_manager_completed_and_denies_worker_completed();
  });

  it("parts check refuses completed without outcome and passes work_item with owner", async () => {
    await assert_parts_missing_for_completed_without_outcome_and_pass_for_work_item_with_owner();
  });

  it("state move refuses worker blocked-to-completed and allows manager completed", async () => {
    await assert_worker_blocked_to_completed_refused_and_manager_completed_allowed();
  });

  it("base check refuses old and missing bases without treating them as already saved", async () => {
    await assert_base_old_and_missing_refuse_without_already_saved();
  });

  it("same key replays without append; new key re-checks base", async () => {
    await assert_same_key_replays_and_new_key_rechecks_base();
  });

  it("required write fields include causer_person_id and numbers_first_recorded", async () => {
    await assert_required_write_fields_include_causer_and_numbers_list();
  });

  it("new code accepts current and previous shape versions; old code refuses newer", async () => {
    await assert_new_code_accepts_current_and_previous_shape_versions_old_code_refuses_newer();
  });

  it("write construction goes through the named create door", async () => {
    await assert_write_goes_through_named_create_door();
  });

  it("version row shape contract carries minimum fields and increasing version_number", async () => {
    await assert_version_row_shape_contract_fields_and_increasing_number();
  });

  it("pending notice uniqueness contract preserves the four-tuple", async () => {
    await assert_pending_notice_uniqueness_contract_four_tuple();
  });

  it("refuse and fault results use locked reason_kind values", async () => {
    await assert_refuse_and_fault_result_shape_uses_locked_reason_kinds();
  });
});
