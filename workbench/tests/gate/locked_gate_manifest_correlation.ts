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
] as const;

/** RS3-a is enforced by the forbidden-import scan, not a Vitest behavioral row. */
export const gate_forbidden_scan_manifest_row = {
  plan_test_id: "RS3-a",
  sample_product_path_relative_to_workbench:
    "future_workbench_product/practice_situation_handler_that_must_not_import_run_store.ts",
} as const;

export const all_locked_manifest_test_ids_in_piece_5_scope = [
  "TS4-a",
  "CL3-a",
  "RS3-a",
] as const;