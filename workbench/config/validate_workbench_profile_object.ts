import {
  DL10_LOGGING_CONFIG_KEYS,
  REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS,
  type WorkbenchProfileConfig,
  type WorkbenchProfileId,
} from "./list_workbench_profile_config_keys";

const ON_OFF = new Set(["on", "off"]);
const VIEW_DEPTHS = new Set(["surface", "detail_1", "detail_2"]);
const OUTSIDE_SYSTEMS = new Set(["minimal", "full"]);
const WB19_VISIBILITY = new Set(["hidden", "shown"]);

export type WorkbenchProfileValidationError = {
  code: string;
  message: string;
};

export function validateWorkbenchProfileObject(
  profileId: WorkbenchProfileId,
  value: unknown,
): WorkbenchProfileValidationError[] {
  const errors: WorkbenchProfileValidationError[] = [];
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [
      {
        code: "CFG3_parse",
        message: "Profile must be a JSON object.",
      },
    ];
  }
  const record = value as Record<string, unknown>;

  for (const key of REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS) {
    if (!(key in record)) {
      errors.push({
        code: "CFG3_missing_key",
        message: `Missing config key: ${key}`,
      });
    }
  }

  const active = record.which_simulation_profile_is_active;
  if (active !== profileId) {
    errors.push({
      code: "CFG3_profile_id",
      message: `which_simulation_profile_is_active must be ${profileId}, got ${String(active)}`,
    });
  }

  const scratch = record.whether_scratch_watches_are_allowed;
  if (profileId === "laptop_quiet" && scratch !== "on") {
    errors.push({
      code: "CFG6",
      message:
        "Profile laptop_quiet must set whether_scratch_watches_are_allowed to on.",
    });
  }
  if (profileId === "full_simulation" && scratch !== "off") {
    errors.push({
      code: "CFG6",
      message:
        "Profile full_simulation must set whether_scratch_watches_are_allowed to off.",
    });
  }

  const recordAll = record.whether_all_moment_kinds_are_recorded;
  if (typeof recordAll !== "string" || !ON_OFF.has(recordAll)) {
    errors.push({
      code: "CFG5_record_all",
      message: "whether_all_moment_kinds_are_recorded must be on or off.",
    });
  }

  const viewDepth = record.which_view_depth_on_whiteboard;
  if (typeof viewDepth !== "string" || !VIEW_DEPTHS.has(viewDepth)) {
    errors.push({
      code: "CFG5_view_depth",
      message: `which_view_depth_on_whiteboard must be one of ${[...VIEW_DEPTHS].join(", ")}.`,
    });
  }

  for (const key of DL10_LOGGING_CONFIG_KEYS) {
    if (!(key in record)) {
      errors.push({
        code: "CFG5_missing_dl10_key",
        message: `DL10 logging key missing: ${key}`,
      });
    }
  }

  const outside = record.whether_fake_outside_payment_and_carrier_systems_run;
  if (typeof outside !== "string" || !OUTSIDE_SYSTEMS.has(outside)) {
    errors.push({
      code: "CFG3_outside_systems",
      message:
        "whether_fake_outside_payment_and_carrier_systems_run must be minimal or full.",
    });
  }

  const wb19 = record.whether_whiteboard_shows_simulation_start_and_scale_controls;
  if (typeof wb19 !== "string" || !WB19_VISIBILITY.has(wb19)) {
    errors.push({
      code: "CFG3_wb19",
      message:
        "whether_whiteboard_shows_simulation_start_and_scale_controls must be hidden or shown.",
    });
  }

  for (const key of [
    "maximum_unsent_bytes_held_by_one_program",
    "maximum_temporary_line_bytes_kept_by_the_log_service",
  ]) {
    const value = record[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
      errors.push({
        code: "CFG3_byte_cap",
        message: `${key} must be a positive number of bytes.`,
      });
    }
  }

  const secretNames = record.known_secret_field_names_for_redaction;
  if (!Array.isArray(secretNames) || secretNames.some((name) => typeof name !== "string")) {
    errors.push({
      code: "DL30_secret_names",
      message: "known_secret_field_names_for_redaction must be a list of field names.",
    });
  }

  const pollMs = record.how_many_milliseconds_between_whiteboard_polls;
  if (typeof pollMs !== "number" || !Number.isFinite(pollMs) || pollMs < 1) {
    errors.push({
      code: "CFG3_poll_interval",
      message:
        "how_many_milliseconds_between_whiteboard_polls must be a positive number.",
    });
  }

  const storyList = record.list_of_story_ids_allowed_on_this_profile;
  if (!Array.isArray(storyList)) {
    errors.push({
      code: "CFG3_story_list",
      message: "list_of_story_ids_allowed_on_this_profile must be an array.",
    });
  }

  if (errors.length === 0) {
    return [];
  }
  return errors;
}

export function assertValidWorkbenchProfile(
  profileId: WorkbenchProfileId,
  value: unknown,
): WorkbenchProfileConfig {
  const errors = validateWorkbenchProfileObject(profileId, value);
  if (errors.length > 0) {
    const detail = errors.map((e) => e.message).join("; ");
    throw new Error(
      `Invalid workbench profile ${profileId} (${errors[0]?.code}): ${detail}`,
    );
  }
  return value as WorkbenchProfileConfig;
}