/**
 * Locked key catalog from low_level_spec.md CFG config key table (piece 2).
 * CFG5: DL10-related keys are a subset used by logging depth and stage rules.
 */

export const WORKBENCH_PROFILE_IDS = ["laptop_quiet", "full_simulation"] as const;

export type WorkbenchProfileId = (typeof WORKBENCH_PROFILE_IDS)[number];

/** Every key named in the CFG table except optional `default_clock_identifier_for_tests_that_omit_one`. */
export const REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS = [
  "which_simulation_profile_is_active",
  "whether_fake_customers_and_staff_agents_run",
  "whether_fake_outside_payment_and_carrier_systems_run",
  "whether_whiteboard_shows_simulation_start_and_scale_controls",
  "whether_stories_auto_start_when_bench_starts",
  "whether_whiteboard_polls_run_store_during_live_run",
  "how_many_milliseconds_between_whiteboard_polls",
  "which_stage_rules_apply_to_dev_log_depth",
  "whether_all_moment_kinds_are_recorded",
  "which_view_depth_on_whiteboard",
  "whether_detail_lines_are_stored_in_run_store",
  "maximum_moment_lines_per_watched_call",
  "maximum_loop_iterations_logged_per_loop",
  "whether_scratch_watches_are_allowed",
  "path_to_story_registry_markdown_file",
  "which_story_id_to_run_when_i_trigger_manual_run",
  "list_of_story_ids_allowed_on_this_profile",
  "whether_bloom_test_business_is_loaded",
  "whether_bob_test_business_is_loaded",
  "whether_tests_use_movable_clocks_instead_of_wall_clock",
] as const;

/** CFG5 — config keys for logging must match DL10 stage and view rules. */
export const DL10_LOGGING_CONFIG_KEYS = [
  "which_stage_rules_apply_to_dev_log_depth",
  "whether_all_moment_kinds_are_recorded",
  "which_view_depth_on_whiteboard",
] as const;

export const PROFILE_ID_TO_RELATIVE_FILE = {
  laptop_quiet: "profiles/profile_for_laptop_with_quiet_simulation.jsonc",
  full_simulation:
    "profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc",
} as const satisfies Record<WorkbenchProfileId, string>;

export type WorkbenchProfileConfig = {
  [K in (typeof REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS)[number]]: unknown;
} & {
  default_clock_identifier_for_tests_that_omit_one?: string;
};