import { describe, it } from "vitest";

import {
  assert_a_quiet_pause_keeps_the_saved_situation,
  assert_a_read_during_a_save_is_never_half,
  assert_a_register_row_has_no_shop_column,
  assert_a_saved_version_records_the_shape_number_and_the_person,
  assert_a_woken_object_checks_its_tables_first,
  assert_address_entry_answers_no_person_then_the_first_owner,
  assert_bloom_and_bob_stay_apart_and_a_forged_shop_refuses,
  assert_each_store_class_is_created_through_its_named_door,
  assert_late_store_and_hearer_doors_are_awaited,
  assert_read_doors_answer_after_restart_and_never_half,
  assert_the_four_store_classes_save_and_read_back_after_a_restart,
  assert_the_new_sqlite_store_door_carries_no_test_switch_or_probe,
  assert_the_object_name_mismatch_refuses_and_saves_nothing,
  assert_the_object_refuses_a_request_with_no_settings_header,
  assert_the_person_file_keeps_the_highest_version,
  assert_the_settings_header_is_written_by_the_entry_and_required_by_the_object,
  assert_the_wrangler_declarations_declare_the_four_data_classes,
  assert_the_write_request_carries_its_required_fields,
  assert_write_shape_three_and_two_accepted_and_causer_refused,
} from "./assert_four_stores_restart_exact_rows";

describe("Situation Registrar piece 6.1 — four real stores with a restart proof", () => {
  it("each of the four store classes saves a row that reads back only from its own object after a restart", async () => {
    await assert_the_four_store_classes_save_and_read_back_after_a_restart();
  });

  it("a quiet pause with no requests keeps the saved situation", async () => {
    await assert_a_quiet_pause_keeps_the_saved_situation();
  });

  it("Bloom and Bob stay apart by object name and belongs-to row; a forged shop refuses", async () => {
    await assert_bloom_and_bob_stay_apart_and_a_forged_shop_refuses();
  });

  it("a register number row carries no shop column; the belongs-to table holds the shop", async () => {
    await assert_a_register_row_has_no_shop_column();
  });

  it("the person file keeps the highest version when an older one arrives late", async () => {
    await assert_the_person_file_keeps_the_highest_version();
  });

  it("each store class is created only through its named create door; a raw name is refused", async () => {
    await assert_each_store_class_is_created_through_its_named_door();
  });

  it("a woken object checks its own tables first; an unreadable table is a typed failure", async () => {
    await assert_a_woken_object_checks_its_tables_first();
  });

  it("a message naming another situation or another shop refuses and saves nothing", async () => {
    await assert_the_object_name_mismatch_refuses_and_saves_nothing();
  });

  it("every read door answers after a restart; a down store is a typed cannot-read", async () => {
    await assert_read_doors_answer_after_restart_and_never_half();
  });

  it("a read during a save shows the state before or after, never half", async () => {
    await assert_a_read_during_a_save_is_never_half();
  });

  it("the address entry answers no person, then the first owner; a down lookup is not unknown", async () => {
    await assert_address_entry_answers_no_person_then_the_first_owner();
  });

  it("the write carries its required fields; state moves and no-shop rules hold", async () => {
    await assert_the_write_request_carries_its_required_fields();
  });

  it("write shape 3 and 2 are accepted, the number is recorded, and causer_person_id refuses", async () => {
    await assert_write_shape_three_and_two_accepted_and_causer_refused();
    await assert_a_saved_version_records_the_shape_number_and_the_person();
  });

  it("the entry writes the settings header itself; the object refuses when it is missing", async () => {
    await assert_the_settings_header_is_written_by_the_entry_and_required_by_the_object();
  });

  it("a message naming another situation or another shop refuses and saves nothing", async () => {
    await assert_the_object_name_mismatch_refuses_and_saves_nothing();
  });
  it("a request with no settings header refuses R103 and saves nothing", async () => {
    await assert_the_object_refuses_a_request_with_no_settings_header();
  });

  it("a message naming another situation or another shop refuses and saves nothing", async () => {
    await assert_the_object_name_mismatch_refuses_and_saves_nothing();
  });

  it("a store door and a hearer door that answer late are awaited, not treated as failed", async () => {
    await assert_late_store_and_hearer_doors_are_awaited();
  });

  it("the new SQLite store door carries no test switch or probe", async () => {
    await assert_the_new_sqlite_store_door_carries_no_test_switch_or_probe();
  });

  it("wrangler.toml declares the four data classes under new_sqlite_classes and none under new_classes", async () => {
    await assert_the_wrangler_declarations_declare_the_four_data_classes();
  });
});
