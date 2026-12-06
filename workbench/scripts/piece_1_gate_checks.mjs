/**
 * Piece 1 gate (layout; piece 5 adds manifest + Vitest Workers pool): workbench root layout, required
 * bench folders, root npm scripts that delegate to @project-x/workbench, and
 * the compile-pipeline bin name Wrangler invokes.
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
    fail(
      `The workbench package root must not contain a top-level "${entry.name}" folder; bench code lives in the locked folder table under workbench/. (spec rule ST1)`,
    );
  }
}

for (const rel of REQUIRED_TOP_LEVEL_FOLDERS) {
  const abs = path.join(workbenchRoot, rel);
  if (!fs.existsSync(abs)) {
    fail(
      `The workbench package is missing required folder workbench/${rel} from the locked bench folder table.`,
    );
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
    fail(
      `Repository root package.json must define npm script "${scriptName}" so one command delegates to the workbench package. (spec rule PR5)`,
    );
  }
}

if (!Array.isArray(rootPkg.workspaces) || !rootPkg.workspaces.includes("workbench")) {
  fail(
    "Repository root npm workspaces must list the workbench package so @project-x/workbench installs with the repo. (spec rule PR3)",
  );
}

const wbPkgPath = path.join(workbenchRoot, "package.json");
const wbPkg = JSON.parse(fs.readFileSync(wbPkgPath, "utf8"));
const binName = "run_workbench_compile_pipeline_before_wrangler";
if (!wbPkg.bin?.[binName]) {
  fail(
    `Workbench package.json must declare bin "${binName}" for the Wrangler pre-bundle compile pipeline command. (spec rule PR18)`,
  );
}

console.log(
  "workbench-gate (piece 1): no forbidden backend/frontend/src/lib at workbench root; required bench folders present; root workbench-on-laptop, workbench-gate, and workbench-story scripts; workbench workspace and compile-pipeline bin — ok",
);