/**
 * DL8-a: production-shaped consumer bundle must not contain dev log runtime symbol names.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import * as esbuild from "esbuild";

import { LIST_OF_MOMENT_KINDS } from "../dev_log_machinery/moment_kinds/list_of_moment_kinds";

// T1: the locked names that must not appear in a beta or production bundle.
const FORBIDDEN_SUBSTRINGS = [
  "DEV_LOG_SERVICE",
  "workbench-dev-log-service",
  "x-workbench-recording-door",
  "recording_context_snapshot",
  "make_one_line",
  "watch_a_program_entry",
  "ReceiveDevLogLines",
  "$stored_value",
  ...LIST_OF_MOMENT_KINDS.map((entry) => entry.moment_kind),
] as const;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const harnessRoot = path.join(
  workbenchRoot,
  "tests/gate/harness/reference_consumer_for_production_shaped_bundle_scan",
);

function fail(message: string): never {
  console.error(
    `workbench-gate (production bundle dev log scan): ${message}`,
  );
  process.exit(1);
}

if (!fs.existsSync(harnessRoot)) {
  fail(`Missing reference consumer harness at ${harnessRoot}`);
}

const compileEntry = path.join(
  workbenchRoot,
  "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
);
const pipeline = spawnSync(
  process.execPath,
  ["--import", "tsx", compileEntry],
  {
    cwd: harnessRoot,
    env: { ...process.env, WRANGLER_COMMAND: "deploy" },
    encoding: "utf8",
  },
);
if (pipeline.status !== 0 && pipeline.status !== null) {
  fail(
    `Compile pipeline must exit 0 when production-shaped (instrumentation off): ${pipeline.stderr || pipeline.stdout}`,
  );
}

const outFile = path.join(harnessRoot, "dist-bundle", "worker.mjs");
fs.mkdirSync(path.dirname(outFile), { recursive: true });

const entry = path.join(harnessRoot, "worker_entry_for_bundle_scan_only.ts");
try {
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    platform: "browser",
    format: "esm",
    outfile: outFile,
    target: "es2022",
  });
} catch (error) {
  fail(
    `Production-shaped bundle build failed: ${error instanceof Error ? error.message : String(error)}`,
  );
}

const bundleText = fs.readFileSync(outFile, "utf8");
for (const substring of FORBIDDEN_SUBSTRINGS) {
  if (bundleText.includes(substring)) {
    fail(
      `Forbidden dev log runtime symbol "${substring}" appears in the production-shaped bundle.`,
    );
  }
}

console.log(
  "workbench-gate (production bundle dev log scan): reference consumer bundle has none of the locked dev log runtime symbol names — ok",
);