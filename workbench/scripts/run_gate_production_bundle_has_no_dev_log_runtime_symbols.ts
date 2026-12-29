/**
 * DL8-a, T1 and T2 (low_level_spec.md:251,1398-1399): a beta or production build is made from
 * the originals, and no file under `workbench/` is among its sources.
 *
 * DL8-a: a reference consumer is built production-shaped and its bundle is read for the locked
 * dev log runtime names.
 *
 * T1 and T2 build the real Situation Registrar with the real `wrangler deploy --dry-run
 * --minify`, run in the registrar folder with its own `wrangler.toml` and build hook,
 * `WRANGLER_COMMAND=deploy` and no `WORKBENCH_STAGE`:
 *  - T1 reads the dry-run's esbuild metafile (every source of the built file) and the built file
 *    itself: 0 workbench files among its sources, and none of the locked texts in it;
 *  - T2 runs that built file in the Workers runtime (Miniflare) and sends it one request,
 *    counting every request the dev log service receives: 0.
 *
 * Each row is run once as it is, then under its broken version "Today's entry file" (T1) /
 * "A product file imports a workbench module" (T2): a temporary copy of the registrar whose
 * entry imports the workbench and wraps its fetch, built by the same real dry-run. The real
 * registrar folder is never edited; only the copy is.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import * as esbuild from "esbuild";

import { LIST_OF_MOMENT_KINDS } from "../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import {
  assert_the_log_service_row,
  assert_the_production_bundle_row,
  copy_the_registrar_into,
  count_the_requests_to_the_log_service_for_one_request,
  put_todays_entry_file_into_the_copy,
  run_one_production_dry_run,
  TheProductionBundleRowsOwnCheckFailure,
  type OneProductionDryRun,
} from "../tests/gate/production_bundle_has_no_dev_log_code";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself } from "./laptop_live_check/make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./laptop_live_check/remove_or_keep_the_run_folders_when_the_run_ends";

// DL8-a: the locked names that must not appear in a beta or production bundle.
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
const repositoryRoot = path.resolve(workbenchRoot, "..");
const registrarRoot = path.join(repositoryRoot, "situation_registrar");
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

// ---------------------------------------------------------------------------------------------
// DL8-a: the reference consumer, built production-shaped, read for the locked names.
// ---------------------------------------------------------------------------------------------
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

const referenceBundleFile = path.join(harnessRoot, "dist-bundle", "worker.mjs");
fs.mkdirSync(path.dirname(referenceBundleFile), { recursive: true });

const referenceEntry = path.join(harnessRoot, "worker_entry_for_bundle_scan_only.ts");
try {
  await esbuild.build({
    entryPoints: [referenceEntry],
    bundle: true,
    minify: true,
    platform: "browser",
    format: "esm",
    outfile: referenceBundleFile,
    target: "es2022",
  });
} catch (error) {
  fail(
    `Production-shaped bundle build failed: ${error instanceof Error ? error.message : String(error)}`,
  );
}

const referenceBundleText = fs.readFileSync(referenceBundleFile, "utf8");
for (const substring of FORBIDDEN_SUBSTRINGS) {
  if (referenceBundleText.includes(substring)) {
    fail(
      `Forbidden dev log runtime symbol "${substring}" appears in the production-shaped bundle.`,
    );
  }
}

console.log(
  "workbench-gate (production bundle dev log scan): reference consumer bundle has none of the locked dev log runtime symbol names — ok",
);

// ---------------------------------------------------------------------------------------------
// T1 and T2: the real registrar, built by the real production dry-run.
// ---------------------------------------------------------------------------------------------
const temporaryRoot = make_fresh_uniquely_named_folder_that_git_ignores_itself(
  repositoryRoot,
  "registrar_production_dry_run",
);

const failures: string[] = [];
let proved = 0;
let waiting = 0;
let red = 0;

function words_of(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The failure of the row's own check at its first joint, or the raw failure that is not one. */
function first_joint_failed_by(error: unknown): string {
  if (error instanceof TheProductionBundleRowsOwnCheckFailure) {
    return error.message;
  }
  return `${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
}

const healthyDryRun: OneProductionDryRun = run_one_production_dry_run({
  registrar_root_absolute: registrarRoot,
  output_folder_absolute: path.join(temporaryRoot, "production_bundle"),
});

let t1RedToday = false;
let t1FailureToday = "";
try {
  assert_the_production_bundle_row({
    dry_run: healthyDryRun,
    registrar_root_absolute: registrarRoot,
    workbench_root_absolute: workbenchRoot,
  });
  console.log("PASS T1 · as it is");
} catch (error) {
  t1RedToday = true;
  t1FailureToday = first_joint_failed_by(error);
  red += 1;
  console.log(`RED T1 · as it is · ${t1FailureToday}`);
  if (!(error instanceof TheProductionBundleRowsOwnCheckFailure)) {
    failures.push(`T1 as it is: ${t1FailureToday}`);
  }
}

let t2RedToday = false;
let t2FailureToday = "";
if (healthyDryRun.built_file_absolute !== "") {
  try {
    await assert_the_log_service_row({ built_file_absolute: healthyDryRun.built_file_absolute });
    console.log("PASS T2 · as it is");
  } catch (error) {
    t2RedToday = true;
    t2FailureToday = first_joint_failed_by(error);
    red += 1;
    console.log(`RED T2 · as it is · ${t2FailureToday}`);
    if (!(error instanceof TheProductionBundleRowsOwnCheckFailure)) {
      failures.push(`T2 as it is: ${t2FailureToday}`);
    }
  }
} else {
  t2RedToday = true;
  t2FailureToday = "The dry-run wrote no built file to run.";
  red += 1;
  console.log(`RED T2 · as it is · ${t2FailureToday}`);
}

// The broken version, made only in a temporary copy of the registrar at the repository root,
// so its `../workbench` imports reach the same workbench as the real folder's.
const brokenCopyRoot = make_fresh_uniquely_named_folder_that_git_ignores_itself(
  repositoryRoot,
  "today_entry_registrar_copy",
);
copy_the_registrar_into(brokenCopyRoot, registrarRoot);
put_todays_entry_file_into_the_copy(brokenCopyRoot);

const brokenDryRun = run_one_production_dry_run({
  registrar_root_absolute: brokenCopyRoot,
  output_folder_absolute: path.join(temporaryRoot, "broken_production_bundle"),
});

// T1's broken version: the row must fail at "0 workbench files among its sources".
if (t1RedToday) {
  waiting += 1;
  console.log(
    `WAITING T1 · Today's entry file · the row already fails today at ${t1FailureToday.split(":")[0]}:, so this broken version cannot be told apart from it`,
  );
} else {
  try {
    assert_the_production_bundle_row({
      dry_run: brokenDryRun,
      registrar_root_absolute: brokenCopyRoot,
      workbench_root_absolute: workbenchRoot,
    });
    failures.push("T1 · Today's entry file: the broken version passed, so it proves nothing");
  } catch (error) {
    const words = first_joint_failed_by(error);
    if (
      error instanceof TheProductionBundleRowsOwnCheckFailure &&
      words.startsWith("0 workbench files among its sources:")
    ) {
      proved += 1;
      console.log(`PASS T1 · Today's entry file · ${words}`);
    } else {
      failures.push(
        `T1 · Today's entry file: expected the row to fail with "0 workbench files among its sources:", got ${JSON.stringify(words)}`,
      );
    }
  }
}

// T2's broken version: the built file made from today's entry file must reach the log service.
if (t2RedToday || brokenDryRun.built_file_absolute === "") {
  waiting += 1;
  console.log(
    `WAITING T2 · A product file imports a workbench module · ${
      t2RedToday
        ? `the row already fails today at ${t2FailureToday.split(":")[0]}:`
        : "the broken dry-run wrote no built file"
    }, so this broken version cannot be told apart from it`,
  );
} else {
  try {
    const broken = await count_the_requests_to_the_log_service_for_one_request(
      brokenDryRun.built_file_absolute,
    );
    if (broken.requests_to_the_log_service > 0) {
      proved += 1;
      console.log(
        `PASS T2 · A product file imports a workbench module · The log service: the broken built file sent ${broken.requests_to_the_log_service} request(s) to the log service`,
      );
    } else {
      failures.push(
        "T2 · A product file imports a workbench module: the built file from today's entry file sent 0 requests to the log service, so the broken version proves nothing",
      );
    }
  } catch (error) {
    failures.push(`T2 · A product file imports a workbench module: ${words_of(error)}`);
  }
}

remove_or_keep_the_run_folders_when_the_run_ends({
  run_folders_absolute: [temporaryRoot, brokenCopyRoot],
  whether_the_run_ended_well: failures.length === 0 && waiting === 0 && red === 0,
});

console.log(
  `\nT1 and T2: ${proved} broken version(s) proved, ${waiting} waiting, ${red} red today, ${failures.length} failed.`,
);
for (const words of failures) {
  console.error(`  - ${words}`);
}
if (failures.length > 0 || waiting > 0 || red > 0) {
  process.exit(1);
}
console.log("T1 and T2 are green and every broken version they name is proved.");
