import { describe, it } from "vitest";

import {
  assert_a_delivered_hearer_is_never_listed_as_pending,
  assert_a_failed_pending_insert_never_leaves_a_half_save,
  assert_a_mark_is_present_only_when_its_value_is_exactly_true,
  assert_a_stored_version_is_a_deep_copy_of_its_nested_content,
  assert_an_arrival_is_held_while_writes_are_stopped_and_saves_after_unstop,
  assert_bad_json_and_null_body_return_r36_not_http_500,
  assert_every_refusal_site_returns_its_exact_reason_kind_and_rule_id,
  assert_no_test_switch_remains_in_product_code,
  assert_the_register_rows_and_copies_match_what_the_situations_say,
} from "./assert_all_failures_exact_rows";

describe("Situation Registrar piece 6.5 — all failures", () => {
  it("EX-R36: a not-JSON body and a null body return the write envelope with shape_wrong R36, never HTTP 500", async () => {
    await assert_bad_json_and_null_body_return_r36_not_http_500();
  });

  it("EX-R86: every refusal site returns its exact reason_kind and rule id from the Spec table", async () => {
    await assert_every_refusal_site_returns_its_exact_reason_kind_and_rule_id();
  });

  it("EX-R96: product code holds no test switch; test-only behaviour lives in test code", async () => {
    await assert_no_test_switch_remains_in_product_code();
  });

  it("EX-R22: a failed pending insert never leaves a half-save and clears the staged pending rows", async () => {
    await assert_a_failed_pending_insert_never_leaves_a_half_save();
  });

  it("EX-R95: an arrival is held while writes are stopped and the same key saves after unstop", async () => {
    await assert_an_arrival_is_held_while_writes_are_stopped_and_saves_after_unstop();
  });

  it("EX-R70: the register rows and person-file copies match what the situations' versions say", async () => {
    await assert_the_register_rows_and_copies_match_what_the_situations_say();
  });

  it("EX-R98: a delivered hearer is never listed as pending", async () => {
    await assert_a_delivered_hearer_is_never_listed_as_pending();
  });

  it("EX-R99: a mark is present only when exactly true", async () => {
    await assert_a_mark_is_present_only_when_its_value_is_exactly_true();
  });

  it("EX-R100: a stored version is a deep copy of nested partners and payload", async () => {
    await assert_a_stored_version_is_a_deep_copy_of_its_nested_content();
  });
});
