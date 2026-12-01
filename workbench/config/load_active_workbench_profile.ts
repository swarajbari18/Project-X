import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  WORKBENCH_PROFILE_IDS,
  type WorkbenchProfileConfig,
  type WorkbenchProfileId,
} from "./list_workbench_profile_config_keys";
import { readAndParseWorkbenchProfileFile } from "./read_and_parse_workbench_profile_file";

const ENV_ACTIVE_PROFILE = "WORKBENCH_ACTIVE_PROFILE";

export function parseWorkbenchProfileIdFromEnv(
  envValue: string | undefined,
): WorkbenchProfileId {
  if (envValue === undefined || envValue.trim() === "") {
    return "laptop_quiet";
  }
  const trimmed = envValue.trim();
  if ((WORKBENCH_PROFILE_IDS as readonly string[]).includes(trimmed)) {
    return trimmed as WorkbenchProfileId;
  }
  throw new Error(
    `${ENV_ACTIVE_PROFILE} must be laptop_quiet or full_simulation; got ${envValue}`,
  );
}

export function loadActiveWorkbenchProfile(options?: {
  workbenchPackageRoot?: string;
  env?: NodeJS.ProcessEnv;
}): WorkbenchProfileConfig {
  const env = options?.env ?? process.env;
  const profileId = parseWorkbenchProfileIdFromEnv(env[ENV_ACTIVE_PROFILE]);
  const packageRoot =
    options?.workbenchPackageRoot ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  return readAndParseWorkbenchProfileFile(packageRoot, profileId);
}

export { ENV_ACTIVE_PROFILE as WORKBENCH_ACTIVE_PROFILE_ENV_VAR };