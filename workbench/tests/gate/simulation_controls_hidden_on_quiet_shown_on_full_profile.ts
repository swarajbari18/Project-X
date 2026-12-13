import path from "node:path";
import { fileURLToPath } from "node:url";

import { readAndParseWorkbenchProfileFile } from "../../config/read_and_parse_workbench_profile_file";
import {
  BUNDLED_FULL_SIMULATION_PROFILE_CONFIG,
  BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG,
} from "../../config/profile_configs_bundled_beside_jsonc_for_worker";
import {
  expose_active_workbench_profile_to_page,
  whiteboard_profile_flags_from_config,
} from "../../workbench_program/expose_active_workbench_profile_to_page";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { render_simulation_controls_from_profile_flags } from "../../whiteboard/render_simulation_controls_from_profile_flags";

const workbenchRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** Node-only (flip check / piece scripts): bundled configs must match disk .jsonc. */
export function assert_bundled_profiles_match_disk_for_simulation_controls(): void {
  const quietDisk = readAndParseWorkbenchProfileFile(
    workbenchRoot,
    "laptop_quiet",
  );
  const fullDisk = readAndParseWorkbenchProfileFile(
    workbenchRoot,
    "full_simulation",
  );
  if (
    quietDisk.whether_whiteboard_shows_simulation_start_and_scale_controls !==
    BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG.whether_whiteboard_shows_simulation_start_and_scale_controls
  ) {
    throw new Error(
      "Bundled quiet profile disagrees with the quiet .jsonc file on whether simulation Start/scale controls show.",
    );
  }
  if (
    fullDisk.whether_whiteboard_shows_simulation_start_and_scale_controls !==
    BUNDLED_FULL_SIMULATION_PROFILE_CONFIG.whether_whiteboard_shows_simulation_start_and_scale_controls
  ) {
    throw new Error(
      "Bundled full profile disagrees with the full .jsonc file on whether simulation Start/scale controls show.",
    );
  }
  const quietFromDisk = whiteboard_profile_flags_from_config(quietDisk);
  const fullFromDisk = whiteboard_profile_flags_from_config(fullDisk);
  if (quietFromDisk.whether_whiteboard_shows_simulation_start_and_scale_controls) {
    throw new Error("Disk quiet profile mapped to shown controls.");
  }
  if (!fullFromDisk.whether_whiteboard_shows_simulation_start_and_scale_controls) {
    throw new Error("Disk full profile mapped to hidden controls.");
  }
}

/**
 * CFG2-a both seams: profile flags (bundled = workbench/config twins) + paint path.
 * Disk identity is checked in the Node flip step (Workers pool cannot read profile files).
 */
export function assert_simulation_controls_hidden_under_quiet_and_shown_under_full(): void {
  const quietFlags = expose_active_workbench_profile_to_page({
    profile_config: BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG,
  });
  const fullFlags = expose_active_workbench_profile_to_page({
    profile_config: BUNDLED_FULL_SIMULATION_PROFILE_CONFIG,
  });

  if (quietFlags.whether_whiteboard_shows_simulation_start_and_scale_controls) {
    throw new Error(
      "Quiet laptop profile must hide simulation Start and scale controls.",
    );
  }
  if (!fullFlags.whether_whiteboard_shows_simulation_start_and_scale_controls) {
    throw new Error(
      "Full simulation profile must show simulation Start and scale controls.",
    );
  }

  const quietDoc = create_minimal_whiteboard_document();
  render_simulation_controls_from_profile_flags(quietDoc, quietFlags);
  const quietMount = quietDoc.getElementById("whiteboard-simulation-controls");
  if (!quietMount?.hidden) {
    throw new Error(
      "Paint path left simulation controls visible under the quiet laptop profile.",
    );
  }

  const fullDoc = create_minimal_whiteboard_document();
  render_simulation_controls_from_profile_flags(fullDoc, fullFlags);
  const fullMount = fullDoc.getElementById("whiteboard-simulation-controls");
  if (fullMount?.hidden) {
    throw new Error(
      "Paint path left simulation controls hidden under the full simulation profile.",
    );
  }
  if (!String(fullMount?.textContent ?? "").includes("SIMULATION")) {
    throw new Error(
      "Paint path did not render the simulation controls strip under the full profile.",
    );
  }
}
