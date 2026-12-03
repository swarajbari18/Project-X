/**
 * Piece 2 gate: both bench profile .jsonc files load with every required key,
 * human comments, logging-stage keys, scratch-watch rules per profile, and
 * WORKBENCH_ACTIVE_PROFILE documentation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS } from "../config/list_workbench_profile_config_keys";
import {
  loadActiveWorkbenchProfile,
  WORKBENCH_ACTIVE_PROFILE_ENV_VAR,
} from "../config/load_active_workbench_profile";
import { readAndParseWorkbenchProfileFile } from "../config/read_and_parse_workbench_profile_file";
import { validateWorkbenchProfileObject } from "../config/validate_workbench_profile_object";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");

function fail(message: string): never {
  console.error(`workbench-gate (piece 2): ${message}`);
  process.exit(1);
}

const docPath = path.join(workbenchRoot, "config", "WORKBENCH_ACTIVE_PROFILE.md");
if (!fs.existsSync(docPath)) {
  fail(
    "Missing WORKBENCH_ACTIVE_PROFILE documentation at config/WORKBENCH_ACTIVE_PROFILE.md.",
  );
}
const docText = fs.readFileSync(docPath, "utf8");
if (!docText.includes("WORKBENCH_ACTIVE_PROFILE")) {
  fail(
    "WORKBENCH_ACTIVE_PROFILE.md must explain how to set WORKBENCH_ACTIVE_PROFILE when starting the bench.",
  );
}

for (const profileId of ["laptop_quiet", "full_simulation"] as const) {
  const profile = readAndParseWorkbenchProfileFile(workbenchRoot, profileId);
  for (const key of REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS) {
    if (!(key in profile)) {
      fail(
        `After load, profile "${profileId}" is missing config key "${key}" required by the bench profile table.`,
      );
    }
  }
  const filePath = path.join(
    workbenchRoot,
    "config",
    profileId === "laptop_quiet"
      ? "profiles/profile_for_laptop_with_quiet_simulation.jsonc"
      : "profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc",
  );
  const raw = fs.readFileSync(filePath, "utf8");
  if (!raw.includes("//")) {
    fail(
      `Profile file for "${profileId}" must include plain-English // comments in the .jsonc source, not only machine keys. (spec rule CFG3)`,
    );
  }
}

const flipBad = {
  which_simulation_profile_is_active: "laptop_quiet",
  whether_scratch_watches_are_allowed: "off",
};
const flipErrors = validateWorkbenchProfileObject("laptop_quiet", flipBad);
if (!flipErrors.some((e) => e.code === "CFG6")) {
  fail(
    "Anti-cheat flip check: laptop_quiet with tier-2 scratch watches turned off must be rejected by profile validation; validation did not report that refusal.",
  );
}

const activeQuiet = loadActiveWorkbenchProfile({
  workbenchPackageRoot: workbenchRoot,
  env: { [WORKBENCH_ACTIVE_PROFILE_ENV_VAR]: "laptop_quiet" },
});
if (activeQuiet.whether_scratch_watches_are_allowed !== "on") {
  fail(
    'Active profile "laptop_quiet" must allow tier-2 scratch watches (whether_scratch_watches_are_allowed is on).',
  );
}

const activeFull = loadActiveWorkbenchProfile({
  workbenchPackageRoot: workbenchRoot,
  env: { [WORKBENCH_ACTIVE_PROFILE_ENV_VAR]: "full_simulation" },
});
if (activeFull.whether_scratch_watches_are_allowed !== "off") {
  fail(
    'Active profile "full_simulation" must forbid tier-2 scratch watches (whether_scratch_watches_are_allowed is off).',
  );
}

console.log(
  "workbench-gate (piece 2): laptop_quiet and full_simulation profiles load with required keys and commented .jsonc; logging-stage keys validate; scratch-watch rules match each profile; WORKBENCH_ACTIVE_PROFILE doc present — ok",
);