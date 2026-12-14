/**
 * GT11 development half: development-shaped consumer bundle has instrumentation
 * for every watched function under the consumer workbench.toml plan.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import * as esbuild from "esbuild";

import { resolve_watched_source_paths_from_globs } from "../dev_log_machinery/dev_log_transformer/resolve_watched_source_paths_from_globs";
import { read_workbench_toml_for_watch_globs } from "../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import {
  assert_development_bundle_has_instrumentation_for_watched_functions,
  assert_resolved_watch_plan_matches_expected_paths,
  empty_watch_plan_paths_that_must_fail,
} from "../tests/gate/development_shaped_bundle_has_instrumentation_for_watched_functions";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const harnessRoot = path.join(
  workbenchRoot,
  "tests/gate/harness/reference_consumer_for_development_shaped_glob_instrumentation",
);

function fail(message: string): never {
  console.error(
    `workbench-gate (development-shaped watched instrumentation): ${message}`,
  );
  process.exit(1);
}

if (!fs.existsSync(harnessRoot)) {
  fail(`Missing development-shaped reference consumer at ${harnessRoot}`);
}

const toml = read_workbench_toml_for_watch_globs(harnessRoot);
if (!toml.whether_instrumentation_runs) {
  fail(
    "Development-shaped reference consumer workbench.toml must set whether_instrumentation_runs true.",
  );
}

const plan = resolve_watched_source_paths_from_globs(
  harnessRoot,
  toml.whether_instrumentation_runs,
  toml.ignore_folders,
);
try {
  assert_resolved_watch_plan_matches_expected_paths(
    plan.relative_ts_paths_sorted,
  );
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

try {
  assert_resolved_watch_plan_matches_expected_paths(
    empty_watch_plan_paths_that_must_fail(),
  );
  fail(
    "Anti-cheat flip: empty watch plan must not satisfy the expected watched path assertion.",
  );
} catch {
  // expected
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
    env: { ...process.env, WRANGLER_COMMAND: "dev" },
    encoding: "utf8",
  },
);
if (pipeline.status !== 0 && pipeline.status !== null) {
  fail(
    `Compile pipeline must exit 0 for development-shaped instrumentation: ${pipeline.stderr || pipeline.stdout}`,
  );
}

const instrumentedEntry = path.join(
  harnessRoot,
  ".workbench-instrumented",
  "worker_entry_for_development_glob_scan.ts",
);
if (!fs.existsSync(instrumentedEntry)) {
  fail(
    `Instrumented worker entry missing at ${instrumentedEntry} after development-shaped compile.`,
  );
}

const outFile = path.join(harnessRoot, "dist-bundle", "worker.mjs");
fs.mkdirSync(path.dirname(outFile), { recursive: true });

const record_dev_log_moment_path = path.join(
  workbenchRoot,
  "dev_log_machinery/dev_log_runtime/record_dev_log_moment.ts",
);

const instrumentedFunctionsPath = path.join(
  harnessRoot,
  ".workbench-instrumented",
  "known_watched_shop_functions.ts",
);
if (!fs.existsSync(instrumentedFunctionsPath)) {
  fail(
    `Instrumented watched functions file missing at ${instrumentedFunctionsPath}.`,
  );
}
const instrumentedFunctionsText = fs.readFileSync(
  instrumentedFunctionsPath,
  "utf8",
);
try {
  assert_development_bundle_has_instrumentation_for_watched_functions(
    instrumentedFunctionsText,
  );
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

try {
  await esbuild.build({
    entryPoints: [instrumentedEntry],
    bundle: true,
    minify: false,
    platform: "node",
    format: "esm",
    outfile: outFile,
    target: "es2022",
    absWorkingDir: harnessRoot,
    external: ["async_hooks", "node:async_hooks"],
    plugins: [
      {
        name: "resolve_injected_record_dev_log_moment",
        setup(build) {
          build.onResolve({ filter: /record_dev_log_moment$/ }, () => ({
            path: record_dev_log_moment_path,
          }));
        },
      },
    ],
  });
} catch (error) {
  fail(
    `Development-shaped bundle build failed: ${error instanceof Error ? error.message : String(error)}`,
  );
}

const bundleText = fs.readFileSync(outFile, "utf8");
try {
  assert_development_bundle_has_instrumentation_for_watched_functions(
    bundleText,
  );
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

console.log(
  "workbench-gate (development-shaped watched instrumentation): watched functions instrumented — ok",
);
