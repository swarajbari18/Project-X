import { describe, it } from "vitest";

import {
  assert_a_body_author_that_differs_from_the_settings_author_refuses,
  assert_a_caller_time_is_never_the_saved_time,
  assert_a_number_with_no_source_refuses_number_source_missing,
  assert_an_unknown_number_source_refuses_shape_wrong,
  assert_a_cancelled_wait_keeps_its_description_and_due_time,
  assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes,
  assert_a_finished_key_returns_its_version_and_an_unfinished_key_finishes_first,
  assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses,
  assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person,
  assert_an_opened_for_request_id_of_another_shape_refuses_id_shape_wrong,
  assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself,
  assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses,
  assert_a_repeated_opened_for_saves_and_another_refuses,
  assert_only_the_manager_writes_version_1,
  assert_a_used_key_with_different_content_refuses,
  assert_the_look_route_answers_typed_fields_for_a_shared_tied_number,
  assert_the_save_path_names_no_ai_call,
  assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody,
  assert_news_crosses_only_by_the_three_paths,
  assert_a_closing_version_ends_the_situations_own_waits,
  assert_a_persons_file_answers_only_that_persons_situations,
  assert_an_unassigned_situation_is_listed_for_its_team_only,
  assert_a_continues_in_close_passes_on_until_the_reopen,
  assert_hearers_follow_the_map_and_no_ai_runs,
  assert_the_conversation_managers_notices_follow_the_person,
  assert_the_save_answer_carries_the_change_record,
  assert_a_save_with_two_link_rows_commits_and_writes_both,
  assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row,
  assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for,
  assert_exactly_one_person_file_holds_the_saved_version,
  assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it,
  assert_owed_rows_stay_through_a_restart_and_land_when_the_store_returns,
  assert_only_the_own_worker_ends_a_situations_wait,
  assert_a_completed_save_closes_the_created_row_and_a_reopen_opens_it,
  assert_removing_one_link_reason_marks_it_and_keeps_the_other,
  assert_state_moves_follow_the_table_and_a_completed_tip_is_not_overwritten,
  assert_the_look_rule_allows_only_its_three_conditions,
  assert_the_wait_the_tool_declared_is_saved_with_its_version,
  assert_two_situations_recording_one_number_both_stay_listed,
  assert_wait_refusals_refuse_and_save_nothing,
  assert_an_owed_register_row_is_marked_only_after_its_own_write_landed,
} from "./assert_the_save_as_one_flow_exact_rows";

describe("Situation Registrar piece 6.2 — the save as one flow, group 1 (write checks)", () => {
  it("a first version with neither team nor person refuses R5, and a later version carrying a team refuses R5", async () => {
    await assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses();
  });

  it("a body author that differs from the private door settings refuses author_not_allowed with R34", async () => {
    await assert_a_body_author_that_differs_from_the_settings_author_refuses();
  });

  it("a later version naming another person refuses person_mismatch; an accept sets the person and writes the file copy", async () => {
    await assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person();
  });

  it("an opened-for write refuses an unknown asking situation and naming itself", async () => {
    await assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself();
  });

  it("an opened-for write with no reason refuses R46, and an unknown reason refuses R9", async () => {
    await assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses();
  });

  it("a repeated opened-for saves and leaves the stored one; another opened-for refuses", async () => {
    await assert_a_repeated_opened_for_saves_and_another_refuses();
  });

  it("an opened-for request id of another shape refuses id_shape_wrong with R19", async () => {
    await assert_an_opened_for_request_id_of_another_shape_refuses_id_shape_wrong();
  });

  it("a caller’s own time is never the saved time; Tend’s clock stamps it", async () => {
    await assert_a_caller_time_is_never_the_saved_time();
  });

  it("a number entry with no source refuses number_source_missing with R12", async () => {
    await assert_a_number_with_no_source_refuses_number_source_missing();
  });

  it("a number entry whose source is unknown refuses shape_wrong", async () => {
    await assert_an_unknown_number_source_refuses_shape_wrong();
  });

  it("wait refusals: unknown cancel, reused id, malformed wait, nothing saved", async () => {
    await assert_wait_refusals_refuse_and_save_nothing();
  });

  it("a cancelled wait keeps its description and due time, and names the ending version", async () => {
    await assert_a_cancelled_wait_keeps_its_description_and_due_time();
  });

  it("the wait the tool declared is saved with its version", async () => {
    await assert_the_wait_the_tool_declared_is_saved_with_its_version();
  });

  it("a failed register write answers saved-not-finished, and the same-key retry finishes it", async () => {
    await assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes();
  });

  it("a finished key returns its version; an unfinished key appends nothing and finishes first", async () => {
    await assert_a_finished_key_returns_its_version_and_an_unfinished_key_finishes_first();
  });

  it("owed rows stay through a restart and land when the store returns", async () => {
    await assert_owed_rows_stay_through_a_restart_and_land_when_the_store_returns();
  });

  it("exactly one person file holds the saved version: the situation’s person, not the causer", async () => {
    await assert_exactly_one_person_file_holds_the_saved_version();
  });

  it("state moves follow the table; a completed tip is not overwritten without the reopened mark", async () => {
    await assert_state_moves_follow_the_table_and_a_completed_tip_is_not_overwritten();
  });

  it("a link written by the register door adds no version and wakes nobody", async () => {
    await assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody();
  });

  it("removing one link reason marks it and keeps the other", async () => {
    await assert_removing_one_link_reason_marks_it_and_keeps_the_other();
  });

  it("marking a number row wrong keeps it, and a lookup by the number reports it marked", async () => {
    await assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it();
  });

  it("a typed number lists without linking, and a better source raises the row", async () => {
    await assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row();
  });

  it("the look rule allows only a shared person, a shared tied number or an opened-for pair", async () => {
    await assert_the_look_rule_allows_only_its_three_conditions();
  });

  it("an approval and a handoff open their own situation; the open count skips opened-for ones", async () => {
    await assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for();
  });

  it("two situations recording one number in the same second both stay listed", async () => {
    await assert_two_situations_recording_one_number_both_stay_listed();
  });

  it("only the own worker ends a situation’s wait", async () => {
    await assert_only_the_own_worker_ends_a_situations_wait();
  });

  it("a completed save closes the created row, and a reopen opens it again", async () => {
    await assert_a_completed_save_closes_the_created_row_and_a_reopen_opens_it();
  });

  it("a save with two link rows commits, and both rows are written before save-done", async () => {
    await assert_a_save_with_two_link_rows_commits_and_writes_both();
  });

  it("news crosses only by the three paths, and a link carries no change", async () => {
    await assert_news_crosses_only_by_the_three_paths();
  });

  it("a closing version ends the situation’s own waits, keeping their fields", async () => {
    await assert_a_closing_version_ends_the_situations_own_waits();
  });

  it("a person’s file answers only that person’s situations", async () => {
    await assert_a_persons_file_answers_only_that_persons_situations();
  });

  it("an unassigned situation is listed for its team only", async () => {
    await assert_an_unassigned_situation_is_listed_for_its_team_only();
  });

  it("a continues-in close passes arrivals on until the reopen", async () => {
    await assert_a_continues_in_close_passes_on_until_the_reopen();
  });

  it("hearers follow the map: answered-from-holds wakes memory only, an update reaches the person’s manager, no AI runs", async () => {
    await assert_hearers_follow_the_map_and_no_ai_runs();
  });

  it("the accept always has one conversation manager row, and the notice follows the person", async () => {
    await assert_the_conversation_managers_notices_follow_the_person();
  });

  it("the save’s answer carries the change record: every written field, new rows with no old", async () => {
    await assert_the_save_answer_carries_the_change_record();
  });

  it("only the conversation manager writes version 1; a new situation starts running", async () => {
    await assert_only_the_manager_writes_version_1();
  });

  it("a used key with different content refuses idempotency_key_reused_with_different_content", async () => {
    await assert_a_used_key_with_different_content_refuses();
  });

  it("the look route answers typed fields for a shared tied number", async () => {
    await assert_the_look_route_answers_typed_fields_for_a_shared_tied_number();
  });

  it("the save path marks only a row it wrote: a landed row marks after its answer, a failed write never marks", async () => {
    await assert_an_owed_register_row_is_marked_only_after_its_own_write_landed();
  });

  it("the save path names no AI call, and a save-path source calling a model is caught", async () => {
    await assert_the_save_path_names_no_ai_call();
  });
});
