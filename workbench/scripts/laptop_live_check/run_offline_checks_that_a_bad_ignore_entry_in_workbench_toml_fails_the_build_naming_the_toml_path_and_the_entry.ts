/**
 * Offline checks on the entries of `ignore_folders` and `ignore_files` in workbench.toml.
 *
 *  - An `ignore_folders` entry is the name of one folder. An entry that is empty or holds a `/`
 *    or a `\` fails the build: the compile step exits non-zero, writes nothing under
 *    .workbench-instrumented/, and its message names the workbench.toml path and the entry.
 *  - An `ignore_files` entry is a file name or a path from the consumer root. An entry that is
 *    absolute (a `/` start, a drive letter, a `\\` start) or holds a `..` step fails the build the
 *    same way.
 *  - The reader still returns the lists exactly as written, bad entries included: the rule lives
 *    in the resolve step, so the reader never throws for an entry.
 *  - Good entries (a folder name; a file name; a path from the root; a file name that holds two
 *    dots inside the name) still build, and still ignore what they name.
 *
 * What is observed: the real compile step run as a program in a made-up consumer folder (its exit
 * status, what it printed, and the files that exist afterwards), and the real reader and resolver
 * called on the same folder.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_bad_ignore_entry_in_workbench_toml_fails_the_build_naming_the_toml_path_and_the_entry.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { read_workbench_toml_for_watch_globs } from "../../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import { resolve_watched_source_paths_from_globs } from "../../dev_log_machinery/dev_log_transformer/resolve_watched_source_paths_from_globs";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_fresh_folder_for_one_check,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const COMPILE_ENTRY = path.join(REPOSITORY_ROOT, "workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts");
const TSX = path.join(REPOSITORY_ROOT, "node_modules/.bin/tsx");
const LOGGED_FOLDER = ".workbench-instrumented";

function a_consumer_with(toml_lines: string): string {
  const folder = make_a_fresh_folder_for_one_check("bad_ignore_entry");
  fs.mkdirSync(path.join(folder, "src"), { recursive: true });
  fs.writeFileSync(path.join(folder, "main.ts"), "export function main_work(): number {\n  return 1;\n}\n", "utf8");
  fs.writeFileSync(path.join(folder, "wrangler.toml"), 'main = "main.ts"\n', "utf8");
  fs.writeFileSync(path.join(folder, "src", "kept.ts"), "export function kept_work(): number {\n  return 2;\n}\n", "utf8");
  fs.writeFileSync(path.join(folder, "src", "skipped.ts"), "export function skipped_work(): number {\n  return 3;\n}\n", "utf8");
  fs.writeFileSync(path.join(folder, "a..b.ts"), "export function dotted_work(): number {\n  return 4;\n}\n", "utf8");
  fs.writeFileSync(
    path.join(folder, "workbench.toml"),
    `component_name = "Sample Consumer For Ignore Entries"\nwhether_instrumentation_runs = true\n${toml_lines}\n`,
    "utf8",
  );
  return folder;
}

function run_the_compile_step_in(consumer: string): { status: number | null; printed: string } {
  const run = spawnSync(TSX, [COMPILE_ENTRY], {
    cwd: consumer,
    env: { ...process.env, WRANGLER_COMMAND: "dev", NO_COLOR: "1" },
    encoding: "utf8",
  });
  const printed = `${run.stdout ?? ""}${run.stderr ?? ""}`
    .split("\n")
    .filter((line) => !line.includes("NO_COLOR") && !line.includes("--trace-warnings"))
    .join("\n")
    .trim();
  return { status: run.status, printed };
}

const nothing_was_written = (consumer: string) => !fs.existsSync(path.join(consumer, LOGGED_FOLDER));

const BAD_ENTRIES: Array<{ key: "ignore_folders" | "ignore_files"; entry: string; toml_text: string; why: string }> = [
  { key: "ignore_folders", entry: "", toml_text: 'ignore_folders = [""]', why: "is empty" },
  { key: "ignore_folders", entry: "   ", toml_text: 'ignore_folders = ["   "]', why: "is blank" },
  { key: "ignore_folders", entry: "src/deep", toml_text: 'ignore_folders = ["src/deep"]', why: "holds a /" },
  { key: "ignore_folders", entry: "src\\deep", toml_text: "ignore_folders = ['src\\deep']", why: "holds a \\" },
  { key: "ignore_folders", entry: "/src", toml_text: 'ignore_folders = ["/src"]', why: "starts with a /" },
  { key: "ignore_files", entry: "/etc/passwd.ts", toml_text: 'ignore_files = ["/etc/passwd.ts"]', why: "is absolute (a / start)" },
  { key: "ignore_files", entry: "C:\\x\\y.ts", toml_text: "ignore_files = ['C:\\x\\y.ts']", why: "is absolute (a drive letter)" },
  { key: "ignore_files", entry: "\\\\server\\share\\y.ts", toml_text: "ignore_files = ['\\\\server\\share\\y.ts']", why: "is absolute (a \\\\ start)" },
  { key: "ignore_files", entry: "../outside.ts", toml_text: 'ignore_files = ["../outside.ts"]', why: "holds a .. step at the start" },
  { key: "ignore_files", entry: "src/../outside.ts", toml_text: 'ignore_files = ["src/../outside.ts"]', why: "holds a .. step in the middle" },
  { key: "ignore_files", entry: "src\\..\\outside.ts", toml_text: "ignore_files = ['src\\..\\outside.ts']", why: "holds a .. step between backslashes" },
];

for (const bad of BAD_ENTRIES) {
  const consumer = a_consumer_with(bad.toml_text);
  const toml_path = path.join(consumer, "workbench.toml");
  const read = read_workbench_toml_for_watch_globs(consumer);
  const lists_as_written = JSON.stringify(read[bad.key]) === JSON.stringify([bad.entry]);
  let resolver_message = "";
  try {
    resolve_watched_source_paths_from_globs(consumer, read);
  } catch (error) {
    resolver_message = error instanceof Error ? error.message : String(error);
  }
  const compile = run_the_compile_step_in(consumer);
  expect_that(
    `${bad.key} entry ${JSON.stringify(bad.entry)} (${bad.why}): the reader returns the list exactly as written, the resolver fails naming the toml path and the entry, and the compile step exits non-zero with the same naming and writes nothing`,
    lists_as_written &&
      resolver_message.includes(toml_path) &&
      resolver_message.includes(bad.key) &&
      resolver_message.includes(JSON.stringify(bad.entry)) &&
      compile.status !== 0 &&
      compile.printed.includes(toml_path) &&
      compile.printed.includes(JSON.stringify(bad.entry)) &&
      nothing_was_written(consumer),
    `reader as written: ${lists_as_written}; resolver said: ${resolver_message || "(it did not fail)"}; compile exit ${compile.status}: ${compile.printed.slice(0, 300)}; logged folder written: ${!nothing_was_written(consumer)}`,
  );
}

{
  const consumer = a_consumer_with('ignore_folders = ["no_such_folder"]\nignore_files = ["src/skipped.ts", "a..b.ts", "gone.ts"]');
  const compile = run_the_compile_step_in(consumer);
  const logged = (relative: string) => fs.existsSync(path.join(consumer, LOGGED_FOLDER, relative));
  const resolved = resolve_watched_source_paths_from_globs(consumer, read_workbench_toml_for_watch_globs(consumer));
  expect_that(
    "Good entries (a folder name that matches no folder, a path from the root, a file name that holds two dots inside the name, a name that matches no file) build: the compile step exits 0, and the files they name are left out of the plan while the others stay",
    compile.status === 0 &&
      logged("main.ts") &&
      logged("src/kept.ts") &&
      JSON.stringify(resolved.relative_ts_paths_sorted) === JSON.stringify(["main.ts", "src/kept.ts"]),
    `compile exit ${compile.status}: ${compile.printed.slice(0, 300)}; plan: ${JSON.stringify(resolved.relative_ts_paths_sorted)}`,
  );
}

console.log(`(node ${process.version})`);
finish_the_check_and_set_the_exit_code();
