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
  {
    plan_test_id: "RS4-a",
    vitest_spec_relative_path:
      "tests/gate/read_after_display_number_returns_changed_then_came_out.spec.ts",
  },
  {
    plan_test_id: "RS6-a",
    vitest_spec_relative_path:
      "tests/gate/three_hundred_sent_lines_are_stored_once_each.spec.ts",
  },
  {
    plan_test_id: "DL1-a",
    vitest_spec_relative_path:
      "tests/gate/watched_call_lines_land_in_run_store_with_core_fields.spec.ts",
  },
  {
    plan_test_id: "DL11-a",
    vitest_spec_relative_path:
      "tests/gate/child_lines_arriving_first_still_display_in_tree_order.spec.ts",
  },
  {
    plan_test_id: "RS8-a",
    vitest_spec_relative_path:
      "tests/gate/mid_rank_child_insert_shifts_later_display_numbers_not_fallback_only.spec.ts",
  },
  {
    plan_test_id: "WB13-a",
    vitest_spec_relative_path:
      "tests/gate/finished_run_walk_apply_path_completes_within_one_tenth_second.spec.ts",
  },
  {
    plan_test_id: "CFG2-a",
    vitest_spec_relative_path:
      "tests/gate/simulation_controls_hidden_on_quiet_shown_on_full_profile.spec.ts",
  },
  {
    plan_test_id: "DL32-a",
    vitest_spec_relative_path:
      "tests/gate/watched_call_lines_land_in_run_store_with_core_fields.spec.ts",
  },
  {
    plan_test_id: "SD3-a",
    vitest_spec_relative_path:
      "tests/gate/named_clock_advance_fires_durable_object_alarm_once.spec.ts",
  },
  {
    plan_test_id: "SD4-a",
    vitest_spec_relative_path:
      "tests/gate/deployed_simulation_wait_until_batch_lands_in_run_store.spec.ts",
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

export const gate_whiteboard_program_only_scan_manifest_row = {
  plan_test_id: "ST5-a",
  gate_script_relative_path:
    "scripts/run_gate_whiteboard_talks_only_to_workbench_program.ts",
} as const;

export const gate_development_injector_moment_catalog_manifest_row = {
  plan_test_id: "DL25-a",
  gate_script_relative_path:
    "scripts/run_gate_development_injector_emits_full_moment_catalog.ts",
} as const;

export const gate_development_shaped_watched_instrumentation_manifest_row = {
  plan_test_id: "GT11-a",
  gate_script_relative_path:
    "scripts/run_gate_development_shaped_bundle_has_watched_instrumentation.ts",
} as const;

export const gate_simulation_deploy_target_manifest_row = {
  plan_test_id: "SD1-a",
  gate_script_relative_path:
    "scripts/run_gate_simulation_deploy_target_is_documented.ts",
} as const;

export const all_locked_manifest_test_ids_in_gate_manifest = [
  "TS4-a",
  "CL3-a",
  "RS3-a",
  "DL4-a",
  "DL8-a",
  "RS4-a",
  "RS6-a",
  "DL1-a",
  "DL11-a",
  "RS8-a",
  "WB13-a",
  "CFG2-a",
  "ST5-a",
  "DL32-a",
  "DL25-a",
  "GT11-a",
  "SD1-a",
  "SD3-a",
  "SD4-a",
] as const;
