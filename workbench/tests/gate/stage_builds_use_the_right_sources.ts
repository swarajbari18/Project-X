/**
 * T21 (low_level_spec.md:1418): a deploy with no stage uses no copy, a simulation deploy uses
 * the copy, and a beta deploy fails the build.
 *
 * Law:
 *  - DL31 (:275): "The build step runs for `wrangler dev`, and for a deploy with
 *    `WORKBENCH_STAGE=simulation`. Any other deploy is made from the originals and removes the
 *    copy's entry file, so the copy can never be deployed by mistake. Any other stage name
 *    fails the build."
 *  - The Skip row of the compile pipeline module spec (:637) repeats it for a deploy.
 *  - T21 (:1418): "Deploy with no stage; with `simulation`; with `beta` | Read which sources
 *    the build used | No copy used; copy used; build fails | Yes | The copy is deployed to
 *    beta".
 *
 * The build step is driven as Wrangler drives it: a child process standing at the consumer
 * root, with `WRANGLER_COMMAND=deploy` and `WORKBENCH_STAGE` unset, `simulation` or `beta`.
 * Which sources the build used is read from the consumer's own `.workbench-instrumented`
 * folder: whether it holds the entry file that `wrangler.toml` names as `main`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/** The one file the made-up consumer's wrangler.toml names as `main`. */
export const THE_ENTRY_FILE_OF_THE_MADE_UP_CONSUMER = "worker_entry.ts";

export type StageRowDeployResult = {
  exit_code: number | null;
  output: string;
};

/** The failure of a row's own check: a broken version is proved only by this, never by a crash. */
export class TheRowsOwnCheckFailure extends Error {}

function expect(condition: unknown, words: string): void {
  if (!condition) {
    throw new TheRowsOwnCheckFailure(words);
  }
}

/** The row's own checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_stage_row_in_order: readonly string[] = [
  "No stage deploy:",
  "Simulation deploy:",
  "Beta deploy: the copy's entry file",
  "Beta deploy: the build",
];

/**
 * The same fields as `BrokenVersionOfThisRow` in rows_that_have_a_broken_version.ts: the first
 * words of the joint the row fails with is `the_words_the_row_fails_with`.
 */
export type OneBrokenVersionOfTheStageRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/**
 * The beta/production condition narrowed to production only: beta then falls to the unknown
 * stage failure without the copy's entry file being removed. It is told apart from the row's
 * red today, because the row reads the copy before it reads the exit code.
 */
export const the_narrowed_beta_condition_broken_version: OneBrokenVersionOfTheStageRow = {
  name: "the beta/production condition narrowed to production only",
  broken_version: {
    file: "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
    text: 'stage === "beta" || stage === "production"',
    by: 'stage === "production"',
    piece: "expression",
  },
  the_words_the_row_fails_with: "Beta deploy: the copy's entry file",
};

/**
 * The law's own broken version of T21 (:1418): "The copy is deployed to beta". It waits until
 * the beta deploy fails, because today the row is already red where it would fail.
 */
export const the_copy_deployed_to_beta_broken_version: OneBrokenVersionOfTheStageRow = {
  name: "the copy is deployed to beta",
  broken_version: {
    file: "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
    text: `    if (stage === "beta" || stage === "production") {
      return false;
    }`,
    by: `    if (stage === "beta" || stage === "production") {
      return true;
    }`,
    piece: "statement",
  },
  the_words_the_row_fails_with: "Beta deploy: the build",
  waiting_because:
    "the beta deploy does not fail yet, so this fault cannot be told apart from the row's own red today",
};

export const broken_versions_of_the_stage_row: OneBrokenVersionOfTheStageRow[] = [
  the_narrowed_beta_condition_broken_version,
  the_copy_deployed_to_beta_broken_version,
];

/**
 * A made-up consumer for the build step, in a fresh folder under the machine's temporary
 * folder (never in the repository, and never in a `.wrangler` state folder): a wrangler.toml
 * naming `main`, a workbench.toml, and one small entry file. The caller removes it.
 */
export function make_the_made_up_consumer_folder(): string {
  const approved_temporary_folder = "/tmp/opencode";
  const base_folder = fs.existsSync(approved_temporary_folder)
    ? approved_temporary_folder
    : os.tmpdir();
  const consumer = fs.mkdtempSync(path.join(base_folder, "project_x_t21_stage_"));
  // The made-up consumer is an ES module project, as a real consumer project is.
  fs.writeFileSync(path.join(consumer, "package.json"), '{ "type": "module" }\n', "utf8");
  fs.writeFileSync(
    path.join(consumer, "wrangler.toml"),
    [
      'name = "t21-made-up-consumer"',
      `main = "${THE_ENTRY_FILE_OF_THE_MADE_UP_CONSUMER}"`,
      'compatibility_date = "2024-11-01"',
      "",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(consumer, "workbench.toml"),
    [
      'component_name = "T21 Made-Up Consumer"',
      "whether_instrumentation_runs = true",
      'ignore_folders = ["tests"]',
      "",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(consumer, THE_ENTRY_FILE_OF_THE_MADE_UP_CONSUMER),
    [
      "export default {",
      "  async fetch(): Promise<Response> {",
      '    return new Response("t21 made-up consumer ok", { status: 200 });',
      "  },",
      "};",
      "",
    ].join("\n"),
    "utf8",
  );
  return consumer;
}

/**
 * The row: three deploys of the made-up consumer, read by which sources the build used.
 * The callback runs the real build step for one stage and answers its exit code and output.
 */
export function assert_the_stage_row(options: {
  consumer_root_absolute: string;
  run_the_build_step: (stage: "unset" | "simulation" | "beta") => StageRowDeployResult;
}): void {
  const entry_file_in_the_copy = path.join(
    options.consumer_root_absolute,
    ".workbench-instrumented",
    THE_ENTRY_FILE_OF_THE_MADE_UP_CONSUMER,
  );

  const no_stage = options.run_the_build_step("unset");
  expect(
    !fs.existsSync(entry_file_in_the_copy),
    `No stage deploy: the copy's entry file must not exist, because a deploy with no stage is made from the originals; it exists at ${entry_file_in_the_copy}; exit ${no_stage.exit_code}: ${no_stage.output.slice(-500)}`,
  );

  const simulation = options.run_the_build_step("simulation");
  expect(
    fs.existsSync(entry_file_in_the_copy),
    `Simulation deploy: the copy's entry file must exist, because a simulation deploy is the one deploy built from the copy; exit ${simulation.exit_code}: ${simulation.output.slice(-500)}`,
  );
  expect(
    simulation.exit_code === 0,
    `Simulation deploy: the build step must succeed; exit ${simulation.exit_code}: ${simulation.output.slice(-500)}`,
  );

  const beta = options.run_the_build_step("beta");
  expect(
    !fs.existsSync(entry_file_in_the_copy),
    `Beta deploy: the copy's entry file must be removed, so the copy can never be deployed by mistake; it still exists at ${entry_file_in_the_copy}; exit ${beta.exit_code}: ${beta.output.slice(-500)}`,
  );
  expect(
    beta.exit_code !== 0,
    `Beta deploy: the build must fail; it exited ${beta.exit_code}: ${beta.output.slice(-500)}`,
  );
}
