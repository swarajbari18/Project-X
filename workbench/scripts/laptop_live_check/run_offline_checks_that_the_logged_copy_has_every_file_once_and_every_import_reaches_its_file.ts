/**
 * Step 1 offline checks, written before the writer was fixed.
 * Builds a small made-up consumer next to a made-up outside folder, runs the same
 * three pipeline functions the Wrangler build command runs, and judges the logged copy.
 * (Makes its folders under the operating system's temporary folder, deletes nothing of the project's.)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { inject_went_in_and_came_out_calls } from "../../dev_log_machinery/dev_log_transformer/inject_went_in_and_came_out_calls";
import { read_workbench_toml_for_watch_globs } from "../../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import { resolve_watched_source_paths_from_globs } from "../../dev_log_machinery/dev_log_transformer/resolve_watched_source_paths_from_globs";
import { write_instrumented_source_tree } from "../../dev_log_machinery/dev_log_transformer/write_instrumented_source_tree";
import {
  list_every_typescript_file_under,
  list_problems_with_where_imports_lead_from_the_logged_copy,
} from "./find_where_every_relative_import_in_a_tree_leads";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";

const LOGGED_COPY_FOLDER_NAME = ".workbench-instrumented";

function fail(message: string): never {
  console.error(`logged-copy writer check FAILED: ${message}`);
  process.exit(1);
}

function write_file(absolute: string, text: string): void {
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, text, "utf8");
}

export function build_made_up_consumer_beside_a_made_up_outside_folder(): {
  world_folder: string;
  consumer_root: string;
} {
  const world_folder = make_fresh_uniquely_named_folder_that_git_ignores_itself(
    os.tmpdir(),
    "logged_copy_writer_check",
  );
  const consumer_root = path.join(world_folder, "made_up_consumer");
  write_file(
    path.join(world_folder, "made_up_outside_folder/helper_that_lives_outside_the_consumer.ts"),
    "export const outside_value = 1;\n",
  );
  write_file(path.join(consumer_root, "workbench.toml"), "component_name = \"Sample Consumer For Copy Checks\"\nwhether_instrumentation_runs = true\n");
  write_file(
    path.join(consumer_root, "entry_file.ts"),
    [
      'import { outside_value } from "../made_up_outside_folder/helper_that_lives_outside_the_consumer";',
      'import { inner_value } from "./inner/deeper/inner_file";',
      "export function read_both_values(): number {",
      "  return outside_value + inner_value;",
      "}",
      "",
    ].join("\n"),
  );
  write_file(
    path.join(consumer_root, "inner/deeper/inner_file.ts"),
    [
      'import { outside_value } from "../../../made_up_outside_folder/helper_that_lives_outside_the_consumer";',
      'import type { read_both_values } from "../../entry_file";',
      "export const inner_value = outside_value + 1;",
      "export type ReadBoth = typeof read_both_values;",
      "",
    ].join("\n"),
  );
  write_file(
    path.join(consumer_root, "tests/gate/a_test_file_with_every_kind_of_import.ts"),
    [
      'import { read_both_values } from "../../entry_file";',
      'import "../../../made_up_outside_folder/helper_that_lives_outside_the_consumer";',
      'export { outside_value } from "../../../made_up_outside_folder/helper_that_lives_outside_the_consumer";',
      'export * from "../../inner/deeper/inner_file";',
      "export async function load_the_outside_helper_later(): Promise<unknown> {",
      '  return import("../../../made_up_outside_folder/helper_that_lives_outside_the_consumer");',
      "}",
      "export const both = read_both_values();",
      "",
    ].join("\n"),
  );
  write_file(path.join(consumer_root, "node_modules/never_copied.ts"), "export const a = 1;\n");
  write_file(path.join(consumer_root, ".wrangler/never_copied.ts"), "export const b = 1;\n");
  return { world_folder, consumer_root };
}

export function run_the_three_pipeline_functions_the_build_command_runs(consumer_root: string): void {
  const toml = read_workbench_toml_for_watch_globs(consumer_root);
  const plan = resolve_watched_source_paths_from_globs(consumer_root, toml);
  const transformed = new Map<string, string>();
  for (const relative_path of plan.relative_ts_paths_sorted) {
    transformed.set(
      relative_path,
      inject_went_in_and_came_out_calls(
        relative_path,
        fs.readFileSync(path.join(consumer_root, relative_path), "utf8"),
        { consumer_root_absolute: consumer_root, component_name: plan.component_name },
      ),
    );
  }
  write_instrumented_source_tree(plan, transformed);
}

function count_files_in_logged_copy(consumer_root: string): number {
  return list_every_typescript_file_under(path.join(consumer_root, LOGGED_COPY_FOLDER_NAME), []).length;
}

function find_folders_named(root: string, folder_name: string): string[] {
  const found: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const full = path.join(dir, entry.name);
        if (entry.name === folder_name) {
          found.push(full);
        }
        stack.push(full);
      }
    }
  }
  return found;
}

const { world_folder, consumer_root } = build_made_up_consumer_beside_a_made_up_outside_folder();
const logged_copy = path.join(consumer_root, LOGGED_COPY_FOLDER_NAME);

// Three runs: same file count each time, and the copy never holds a copy of itself.
const counts: number[] = [];
for (let run_number = 1; run_number <= 3; run_number += 1) {
  run_the_three_pipeline_functions_the_build_command_runs(consumer_root);
  counts.push(count_files_in_logged_copy(consumer_root));
}
if (new Set(counts).size !== 1) {
  fail(`The number of files in the logged copy changed between runs: ${counts.join(", ")}.`);
}
const nested_copies = find_folders_named(logged_copy, LOGGED_COPY_FOLDER_NAME);
if (nested_copies.length > 0) {
  fail(`The logged copy holds a copy of itself at ${nested_copies.map((p) => path.relative(consumer_root, p)).join(", ")}.`);
}

// Every consumer .ts file is present once; node_modules and .wrangler are not copied.
const expected_files = [
  "entry_file.ts",
  "inner/deeper/inner_file.ts",
  "tests/gate/a_test_file_with_every_kind_of_import.ts",
];
for (const relative of expected_files) {
  if (!fs.existsSync(path.join(logged_copy, relative))) {
    fail(`${relative} is missing from the logged copy.`);
  }
}
if (counts[0] !== expected_files.length) {
  fail(`The logged copy holds ${counts[0]} files; expected exactly ${expected_files.length} (node_modules and .wrangler are skipped).`);
}

// Every import in every copied file, test files included, reaches a real file, as the copy.
const import_problems = list_problems_with_where_imports_lead_from_the_logged_copy(
  consumer_root,
  LOGGED_COPY_FOLDER_NAME,
);
if (import_problems.length > 0) {
  fail(`Imports in the logged copy lead nowhere right:\n  - ${import_problems.join("\n  - ")}`);
}

// The import the injector adds reaches the real hook file from the copy.
const copied_entry = fs.readFileSync(path.join(logged_copy, "entry_file.ts"), "utf8");
const added_import = copied_entry.match(/import \{ record_dev_log_moment \} from "([^"]+)"/);
if (!added_import) {
  fail("The logged entry file has no import of the logging hook; the injector added nothing.");
}
const reached_hook_file = path.resolve(path.dirname(path.join(logged_copy, "entry_file.ts")), `${added_import![1]}.ts`);
if (!fs.existsSync(reached_hook_file) || !reached_hook_file.endsWith("record_dev_log_moment.ts")) {
  fail(`The logging-hook import in the logged entry file reaches ${reached_hook_file}, which is not the hook file.`);
}

// A file whose original no longer exists is removed from the copy.
const stale_copy_of_a_deleted_original = path.join(logged_copy, "deleted_original.ts");
write_file(stale_copy_of_a_deleted_original, "export const stale = 1;\n");
const stale_nested_leftover = path.join(logged_copy, LOGGED_COPY_FOLDER_NAME, "entry_file.ts");
write_file(stale_nested_leftover, "export const leftover_from_a_copy_inside_the_copy = 1;\n");
run_the_three_pipeline_functions_the_build_command_runs(consumer_root);
if (fs.existsSync(stale_copy_of_a_deleted_original)) {
  fail("A file in the logged copy whose original does not exist was not removed.");
}
if (fs.existsSync(path.join(logged_copy, LOGGED_COPY_FOLDER_NAME))) {
  fail("A leftover copy-inside-the-copy was not removed.");
}

// The originals are untouched.
const original_entry = fs.readFileSync(path.join(consumer_root, "entry_file.ts"), "utf8");
if (original_entry.includes("record_dev_log_moment")) {
  fail("An original source file was changed; only the logged copy may change.");
}

console.log(
  `Logged-copy writer checks passed in ${world_folder}: three runs gave ${counts[0]} files each, no copy inside the copy, every import (plain, side-effect, export-from, export-star, dynamic, type, and the added hook import, test files included) reaches its file as the copy, a stale file and a copy-inside-the-copy were removed, originals untouched.`,
);
