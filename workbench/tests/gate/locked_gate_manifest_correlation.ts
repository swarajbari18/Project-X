/**
 * Machine-only map from plan test ids to gate artifacts. Product code must not
 * depend on this file.
 */
export const gate_vitest_specs_bound_to_locked_manifest_rows = [
  {
    plan_test_id: "TS4-a",
    vitest_spec_relative_path:
      "tests/gate/forbidden_cross_shop_read_when_bloom_asks_for_bobs_record_B_1.spec.ts",
  },
  {
    plan_test_id: "CL3-a",
    vitest_spec_relative_path:
      "tests/gate/advancing_one_named_clock_leaves_the_other_clock_unchanged.spec.ts",
  },
  {
    plan_test_id: "DL4-a",
    vitest_spec_relative_path:
      "tests/gate/logging_must_not_change_http_answer_when_dev_log_fails.spec.ts",
  },
] as const;

/** RS3-a and DL8-a are enforced by gate scripts, not Vitest behavioral rows. */
export const gate_forbidden_scan_manifest_row = {
  plan_test_id: "RS3-a",
  sample_product_path_relative_to_workbench:
    "future_workbench_product/practice_situation_handler_that_must_not_import_run_store.ts",
} as const;

export const gate_production_bundle_scan_manifest_row = {
  plan_test_id: "DL8-a",
  gate_script_relative_path:
    "scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts",
} as const;

export const all_locked_manifest_test_ids_in_gate_manifest = [
  "TS4-a",
  "CL3-a",
  "RS3-a",
  "DL4-a",
  "DL8-a",
] as const;