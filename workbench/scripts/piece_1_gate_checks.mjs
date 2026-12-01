/**
 * Piece 1 gate (before piece 5 Vitest manifest). Checks ST1 and the locked folder table
 * in low_level_spec.md — Structure inside workbench/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workbenchRoot, "..");

const FORBIDDEN_AT_WORKBENCH_ROOT = new Set([
  "backend",
  "frontend",
  "src",
  "lib",
]);

const REQUIRED_TOP_LEVEL_FOLDERS = [
  "config",
  "clocks",
  "dev_log_machinery",
  "dev_log_service",
  "run_store",
  "workbench_program",
  "starters",
  "story_runner",
  "whiteboard",
  "tests/gate",
  "tests/stories",
  "future_workbench_product",
];

function fail(message) {
  console.error(`workbench-gate (piece 1): ${message}`);
  process.exit(1);
}

const rootEntries = fs.readdirSync(workbenchRoot, { withFileTypes: true });
for (const entry of rootEntries) {
  if (
    entry.isDirectory() &&
    FORBIDDEN_AT_WORKBENCH_ROOT.has(entry.name)
  ) {
    fail(`ST1: forbidden folder at workbench root: ${entry.name}`);
  }
}

for (const rel of REQUIRED_TOP_LEVEL_FOLDERS) {
  const abs = path.join(workbenchRoot, rel);
  if (!fs.existsSync(abs)) {
    fail(`missing required folder: workbench/${rel}`);
  }
}

const rootPkgPath = path.join(repoRoot, "package.json");
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
for (const scriptName of [
  "workbench-on-laptop",
  "workbench-gate",
  "workbench-story",
]) {
  if (typeof rootPkg.scripts?.[scriptName] !== "string") {
    fail(`PR5: root package.json missing script ${scriptName}`);
  }
}

if (!Array.isArray(rootPkg.workspaces) || !rootPkg.workspaces.includes("workbench")) {
  fail("PR3: root workspaces must include workbench");
}

const wbPkgPath = path.join(workbenchRoot, "package.json");
const wbPkg = JSON.parse(fs.readFileSync(wbPkgPath, "utf8"));
const binName = "run_workbench_compile_pipeline_before_wrangler";
if (!wbPkg.bin?.[binName]) {
  fail(`PR18: workbench package.json missing bin ${binName}`);
}

console.log("workbench-gate (piece 1): ST1, folder table, PR3, PR5, PR18 — ok");