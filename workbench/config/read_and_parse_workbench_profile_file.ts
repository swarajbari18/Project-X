import fs from "node:fs";
import path from "node:path";

import {
  PROFILE_ID_TO_RELATIVE_FILE,
  type WorkbenchProfileConfig,
  type WorkbenchProfileId,
} from "./list_workbench_profile_config_keys";
import { parseJsoncTextToObject } from "./parse_jsonc_text_to_object";
import { assertValidWorkbenchProfile } from "./validate_workbench_profile_object";

export function workbenchConfigRootFromPackageRoot(
  workbenchPackageRoot: string,
): string {
  return path.join(workbenchPackageRoot, "config");
}

export function resolveWorkbenchProfileFilePath(
  workbenchPackageRoot: string,
  profileId: WorkbenchProfileId,
): string {
  const rel = PROFILE_ID_TO_RELATIVE_FILE[profileId];
  return path.join(workbenchConfigRootFromPackageRoot(workbenchPackageRoot), rel);
}

export function readAndParseWorkbenchProfileFile(
  workbenchPackageRoot: string,
  profileId: WorkbenchProfileId,
): WorkbenchProfileConfig {
  const filePath = resolveWorkbenchProfileFilePath(
    workbenchPackageRoot,
    profileId,
  );
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Workbench profile file missing for ${profileId}: ${filePath}. Set which_simulation_profile_is_active via WORKBENCH_ACTIVE_PROFILE and ensure the profile file exists under workbench/config/profiles/.`,
    );
  }
  const text = fs.readFileSync(filePath, "utf8");
  const parsed = parseJsoncTextToObject(text);
  return assertValidWorkbenchProfile(profileId, parsed);
}