/**
 * The logged copy has every file once and every import reaches its file: every relative import
 * in the copy leads to the copy of the file, never to the original, and every original .ts file
 * is in the copy exactly once.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_logged_copy_has_every_file_once_and_every_import_reaches_its_file.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { make_fresh_uniquely_named_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import {
  list_every_typescript_file_under,
  list_problems_with_where_imports_lead_from_the_logged_copy,
} from "./find_where_every_relative_import_in_a_tree_leads";

const workbenchRoot = path.resolve(import.meta.dirname, "../..");
const repositoryRoot = path.resolve(workbenchRoot, "..");
const compileEntry = path.join(
  workbenchRoot,
  "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
);

function write_the_consumer(folder: string, options: { with_a_broken_import?: boolean } = {}): void {
  fs.writeFileSync(
    path.join(folder, "workbench.toml"),
    ['component_name = "Sample Consumer For Copy Checks"', 'whether_instrumentation_runs = true', ""].join("\n"),
    "utf8",
  );
  fs.writeFileSync(path.join(folder, "wrangler.toml"), 'main = "entry.ts"\n', "utf8");
  fs.writeFileSync(
    path.join(folder, "entry.ts"),
    [
      'import { a_helper } from "./helper";',
      options.with_a_broken_import ? 'import { gone } from "./missing";' : "",
      "export function the_entry(): string {",
      "  return a_helper();",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(folder, "helper.ts"),
    "export function a_helper(): string {\n  return \"helper\";\n}\n",
    "utf8",
  );
  fs.writeFileSync(path.join(folder, "data.json"), '{ "rose": 1 }\n', "utf8");
}

function compile(folder: string): { status: number | null; output: string } {
  const run = spawnSync(process.execPath, ["--import", "tsx", compileEntry], {
    cwd: folder,
    env: { ...process.env, WRANGLER_COMMAND: "dev", WORKBENCH_ACTIVE_PROFILE: "laptop_quiet" },
    encoding: "utf8",
  });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}

function main(): void {
  const folder = make_fresh_uniquely_named_folder_that_git_ignores_itself(repositoryRoot, "laptop_live_check_logged_copy_imports");
  write_the_consumer(folder);
  const compiled = compile(folder);
  expect_that(
    "The compile step succeeds on a small consumer",
    compiled.status === 0,
    compiled.output.slice(-400),
  );
  const problems = list_problems_with_where_imports_lead_from_the_logged_copy(folder, ".workbench-instrumented");
  expect_that(
    "Every relative import in the logged copy reaches a file of the copy",
    problems.length === 0,
    problems.join(" | "),
  );
  const inTheCopy = list_every_typescript_file_under(path.join(folder, ".workbench-instrumented"), []);
  const relativeInTheCopy = inTheCopy.map((file) => path.relative(path.join(folder, ".workbench-instrumented"), file));
  expect_that(
    "Every .ts file of the consumer is in the copy exactly once",
    ["entry.ts", "helper.ts"].every((name) => relativeInTheCopy.filter((file) => file === name).length === 1),
    relativeInTheCopy.join(", "),
  );

  // The broken version: a source import that reaches no file must be reported.
  const brokenFolder = make_fresh_uniquely_named_folder_that_git_ignores_itself(repositoryRoot, "laptop_live_check_logged_copy_broken_import");
  write_the_consumer(brokenFolder, { with_a_broken_import: true });
  compile(brokenFolder);
  const brokenProblems = list_problems_with_where_imports_lead_from_the_logged_copy(brokenFolder, ".workbench-instrumented");
  expect_that(
    "An import that reaches no file is reported",
    brokenProblems.some((problem) => problem.includes("./missing")),
    brokenProblems.join(" | "),
  );

  finish_the_check_and_set_the_exit_code();
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [folder, brokenFolder],
    whether_the_run_ended_well: (process.exitCode ?? 0) === 0,
  });
}

main();
