import { KNOWN_SECRET_FIELD_NAMES_FOR_REDACTION, type WorkbenchProfileConfig } from "./list_workbench_profile_config_keys";

/**
 * Same keys as the .jsonc profile files, bundled for the Worker (no disk at edge).
 * CFG2-a asserts these match the files on disk for the simulation-controls key.
 */
export const BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG = {
  which_simulation_profile_is_active: "laptop_quiet",
  whether_fake_customers_and_staff_agents_run: "off",
  whether_fake_outside_payment_and_carrier_systems_run: "minimal",
  whether_whiteboard_shows_simulation_start_and_scale_controls: "hidden",
  whether_stories_auto_start_when_bench_starts: "off",
  whether_whiteboard_polls_run_store_during_live_run: "on",
  how_many_milliseconds_between_whiteboard_polls: 500,
  whether_all_moment_kinds_are_recorded: "on",
  which_view_depth_on_whiteboard: "detail_2",
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  maximum_temporary_line_bytes_kept_by_the_log_service: 67108864,
  known_secret_field_names_for_redaction: [...KNOWN_SECRET_FIELD_NAMES_FOR_REDACTION],
  whether_scratch_watches_are_allowed: "on",
  path_to_story_registry_markdown_file: "story_registry.md",
  which_story_id_to_run_when_i_trigger_manual_run: "",
  list_of_story_ids_allowed_on_this_profile: [],
  whether_bloom_test_business_is_loaded: true,
  whether_bob_test_business_is_loaded: true,
  whether_tests_use_movable_clocks_instead_of_wall_clock: true,
} as WorkbenchProfileConfig;

export const BUNDLED_FULL_SIMULATION_PROFILE_CONFIG = {
  which_simulation_profile_is_active: "full_simulation",
  whether_fake_customers_and_staff_agents_run: "on",
  whether_fake_outside_payment_and_carrier_systems_run: "full",
  whether_whiteboard_shows_simulation_start_and_scale_controls: "shown",
  whether_stories_auto_start_when_bench_starts: "off",
  whether_whiteboard_polls_run_store_during_live_run: "on",
  how_many_milliseconds_between_whiteboard_polls: 500,
  whether_all_moment_kinds_are_recorded: "on",
  which_view_depth_on_whiteboard: "surface",
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  maximum_temporary_line_bytes_kept_by_the_log_service: 67108864,
  known_secret_field_names_for_redaction: [...KNOWN_SECRET_FIELD_NAMES_FOR_REDACTION],
  whether_scratch_watches_are_allowed: "off",
  path_to_story_registry_markdown_file: "story_registry.md",
  which_story_id_to_run_when_i_trigger_manual_run: "",
  list_of_story_ids_allowed_on_this_profile: [],
  whether_bloom_test_business_is_loaded: true,
  whether_bob_test_business_is_loaded: true,
  whether_tests_use_movable_clocks_instead_of_wall_clock: true,
} as WorkbenchProfileConfig;

export function bundled_profile_config_for_id(
  profile_id: string,
): WorkbenchProfileConfig {
  if (profile_id === "full_simulation") {
    return BUNDLED_FULL_SIMULATION_PROFILE_CONFIG;
  }
  return BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG;
}
