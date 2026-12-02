/**
 * Piece 2 gate: CFG profiles load and validate (CFG3, CFG5, CFG6).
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
  fail("missing WORKBENCH_ACTIVE_PROFILE documentation at config/WORKBENCH_ACTIVE_PROFILE.md");
}
const docText = fs.readFileSync(docPath, "utf8");
if (!docText.includes("WORKBENCH_ACTIVE_PROFILE")) {
  fail("WORKBENCH_ACTIVE_PROFILE.md must document WORKBENCH_ACTIVE_PROFILE");
}

for (const profileId of ["laptop_quiet", "full_simulation"] as const) {
  const profile = readAndParseWorkbenchProfileFile(workbenchRoot, profileId);
  for (const key of REQUIRED_WORKBENCH_PROFILE_CONFIG_KEYS) {
    if (!(key in profile)) {
      fail(`profile ${profileId} missing key ${key} after load`);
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
    fail(`CFG3: profile ${profileId} must include plain-English comments in .jsonc`);
  }
}

const flipBad = {
  which_simulation_profile_is_active: "laptop_quiet",
  whether_scratch_watches_are_allowed: "off",
};
const flipErrors = validateWorkbenchProfileObject("laptop_quiet", flipBad);
if (!flipErrors.some((e) => e.code === "CFG6")) {
  fail("flip check: expected CFG6 failure when laptop_quiet has scratch off");
}

const activeQuiet = loadActiveWorkbenchProfile({
  workbenchPackageRoot: workbenchRoot,
  env: { [WORKBENCH_ACTIVE_PROFILE_ENV_VAR]: "laptop_quiet" },
});
if (activeQuiet.whether_scratch_watches_are_allowed !== "on") {
  fail("active profile laptop_quiet must allow scratch watches (CFG6)");
}

const activeFull = loadActiveWorkbenchProfile({
  workbenchPackageRoot: workbenchRoot,
  env: { [WORKBENCH_ACTIVE_PROFILE_ENV_VAR]: "full_simulation" },
});
if (activeFull.whether_scratch_watches_are_allowed !== "off") {
  fail("active profile full_simulation must forbid scratch watches (CFG6)");
}

console.log(
  "workbench-gate (piece 2): profiles load, CFG3 comments, CFG5 DL10 keys, CFG6 scratch rules, WORKBENCH_ACTIVE_PROFILE doc — ok",
);