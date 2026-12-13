import { bundled_profile_config_for_id } from "../config/profile_configs_bundled_beside_jsonc_for_worker";
import { loadActiveWorkbenchProfile } from "../config/load_active_workbench_profile";
import type { WorkbenchProfileConfig } from "../config/list_workbench_profile_config_keys";
import { readAndParseWorkbenchProfileFile } from "../config/read_and_parse_workbench_profile_file";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Flags the whiteboard page needs from the active bench profile (WR8, CFG6, DL28, WB19).
 */
export type WhiteboardProfileFlagsForPage = {
  which_simulation_profile_is_active: string;
  whether_scratch_watches_are_allowed: boolean;
  which_view_depth_on_whiteboard: string;
  whether_whiteboard_shows_simulation_start_and_scale_controls: boolean;
  how_many_milliseconds_between_whiteboard_polls: number;
};

/**
 * Map a loaded profile config object to page flags.
 * Rejected: inventing flags that disagree with the profile file keys.
 */
export function whiteboard_profile_flags_from_config(
  config: WorkbenchProfileConfig,
): WhiteboardProfileFlagsForPage {
  const showControls =
    config.whether_whiteboard_shows_simulation_start_and_scale_controls;
  const scratch = config.whether_scratch_watches_are_allowed;
  return {
    which_simulation_profile_is_active: String(
      config.which_simulation_profile_is_active,
    ),
    whether_scratch_watches_are_allowed:
      scratch === true || scratch === "on" || scratch === "true",
    which_view_depth_on_whiteboard: String(
      config.which_view_depth_on_whiteboard,
    ),
    whether_whiteboard_shows_simulation_start_and_scale_controls:
      showControls === "shown" || showControls === true,
    how_many_milliseconds_between_whiteboard_polls: Number(
      config.how_many_milliseconds_between_whiteboard_polls ?? 500,
    ),
  };
}

function workbench_package_root_from_this_module(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
}

/**
 * Read a named profile under workbench/config/profiles/ (disk) and map to page flags.
 */
export function expose_workbench_profile_flags_by_profile_id_from_disk(
  profile_id: "laptop_quiet" | "full_simulation",
  workbenchPackageRoot?: string,
): WhiteboardProfileFlagsForPage {
  const root = workbenchPackageRoot ?? workbench_package_root_from_this_module();
  const config = readAndParseWorkbenchProfileFile(root, profile_id);
  return whiteboard_profile_flags_from_config(config);
}

/**
 * Read the active workbench profile from workbench/config/ (PR4) and return page flags.
 * Disk load when available (gate / laptop Node). Worker uses bundled configs that
 * sit beside the .jsonc files and must stay key-identical (CFG2-a checks).
 */
export function expose_active_workbench_profile_to_page(options?: {
  profile_config?: WorkbenchProfileConfig;
  active_profile_id?: "laptop_quiet" | "full_simulation";
  workbenchPackageRoot?: string;
  env?: NodeJS.ProcessEnv | { WORKBENCH_ACTIVE_PROFILE?: string };
  prefer_bundled_for_worker?: boolean;
}): WhiteboardProfileFlagsForPage {
  if (options?.profile_config) {
    return whiteboard_profile_flags_from_config(options.profile_config);
  }

  const profileId =
    options?.active_profile_id ??
    (options?.env?.WORKBENCH_ACTIVE_PROFILE as
      | "laptop_quiet"
      | "full_simulation"
      | undefined) ??
    "laptop_quiet";

  if (!options?.prefer_bundled_for_worker) {
    try {
      if (options?.active_profile_id) {
        return expose_workbench_profile_flags_by_profile_id_from_disk(
          options.active_profile_id,
          options.workbenchPackageRoot,
        );
      }
      const config = loadActiveWorkbenchProfile({
        workbenchPackageRoot: options?.workbenchPackageRoot,
        env: options?.env as NodeJS.ProcessEnv | undefined,
      });
      return whiteboard_profile_flags_from_config(config);
    } catch {
      // Worker isolate: fall through to bundled config from workbench/config/.
    }
  }

  return whiteboard_profile_flags_from_config(
    bundled_profile_config_for_id(profileId),
  );
}
