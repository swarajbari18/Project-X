/**
 * Offline check on a watched program's `[build].watch_dir` in its wrangler.toml:
 *
 *  - It names every `.ts` file and every folder directly under the consumer root, except
 *    `node_modules`, `.wrangler`, `dist` and the logged folder `.workbench-instrumented`.
 *  - It never names the consumer root ("." or "./") and never names the logged folder, because
 *    the build writes that folder and listing it (or the root that holds it) would start
 *    another build.
 *
 * It runs on the real `situation_registrar/` and on small made-up consumers that break each
 * part of the rule (so the check is seen to fail when it should).
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_watch_dir_names_every_source_file_and_folder_and_never_the_root_or_the_logged_folder.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_fresh_folder_for_one_check,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const NEVER_NEEDS_NAMING = new Set(["node_modules", ".wrangler", "dist", ".workbench-instrumented"]);

/** The names inside `watch_dir = [ ... ]` (or the one string of `watch_dir = "..."`) under `[build]`. */
function read_watch_dir_names(wrangler_toml_text: string): string[] | undefined {
  const without_comments = wrangler_toml_text
    .split("\n")
    .map((line) => line.replace(/\s#.*$/, "").replace(/^\s*#.*$/, ""))
    .join("\n");
  const build_section = without_comments.match(/^\[build\]\s*\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m);
  if (!build_section) return undefined;
  const list = build_section[1]!.match(/^\s*watch_dir\s*=\s*\[([\s\S]*?)\]/m);
  if (list) {
    return [...list[1]!.matchAll(/"([^"]*)"|'([^']*)'/g)].map((match) => match[1] ?? match[2] ?? "");
  }
  const single = build_section[1]!.match(/^\s*watch_dir\s*=\s*"([^"]*)"/m);
  return single ? [single[1]!] : undefined;
}

function the_problems_with_watch_dir(consumer_root: string): string[] {
  const problems: string[] = [];
  const names = read_watch_dir_names(fs.readFileSync(path.join(consumer_root, "wrangler.toml"), "utf8"));
  if (names === undefined) {
    return ["wrangler.toml has no [build] watch_dir"];
  }
  const normalised = names.map((name) => name.replace(/^\.\//, "").replace(/\/$/, ""));
  for (const name of normalised) {
    if (name === "" || name === ".") problems.push(`watch_dir names the consumer root ("${name}")`);
    if (name === ".workbench-instrumented") problems.push("watch_dir names the logged folder .workbench-instrumented");
  }
  for (const entry of fs.readdirSync(consumer_root, { withFileTypes: true })) {
    if (NEVER_NEEDS_NAMING.has(entry.name)) continue;
    const needs_naming = entry.isDirectory() ? !entry.name.startsWith(".") : entry.name.endsWith(".ts");
    if (needs_naming && !normalised.includes(entry.name)) {
      problems.push(`${entry.isDirectory() ? "folder" : ".ts file"} ${entry.name} is not named in watch_dir`);
    }
  }
  return problems;
}

function make_a_consumer(name: string, watch_dir_lines: string): string {
  const folder = make_a_fresh_folder_for_one_check(name);
  fs.writeFileSync(path.join(folder, "entry.ts"), "export const a = 1;\n");
  fs.mkdirSync(path.join(folder, "logic"));
  fs.writeFileSync(path.join(folder, "logic/one.ts"), "export const b = 2;\n");
  fs.mkdirSync(path.join(folder, "node_modules"));
  fs.writeFileSync(path.join(folder, "wrangler.toml"), `name = "made-up"\n\n[build]\ncommand = "echo"\ncwd = "."\n${watch_dir_lines}\n\n[vars]\nx = "1"\n`);
  return folder;
}

async function main() {
  const real_problems = the_problems_with_watch_dir(path.join(REPOSITORY_ROOT, "situation_registrar"));
  expect_that(
    "situation_registrar/wrangler.toml watch_dir names every .ts file and folder directly under situation_registrar/ and never the root or the logged folder",
    real_problems.length === 0,
    real_problems.join("; "),
  );
  expect_that(
    "A made-up consumer that names everything passes",
    the_problems_with_watch_dir(make_a_consumer("watch_dir_complete", 'watch_dir = ["entry.ts", "logic"]')).length === 0,
    "reported a problem for a complete list",
  );
  expect_that(
    "A made-up consumer that forgets a folder fails and names it",
    the_problems_with_watch_dir(make_a_consumer("watch_dir_forgot_folder", 'watch_dir = ["entry.ts"]')).join(";").includes("folder logic"),
    "did not report the forgotten folder",
  );
  expect_that(
    "A made-up consumer that forgets a .ts file fails and names it",
    the_problems_with_watch_dir(make_a_consumer("watch_dir_forgot_file", 'watch_dir = ["logic"]')).join(";").includes(".ts file entry.ts"),
    "did not report the forgotten file",
  );
  expect_that(
    "A made-up consumer that names the root fails",
    the_problems_with_watch_dir(make_a_consumer("watch_dir_names_root", 'watch_dir = "."')).join(";").includes("consumer root"),
    "did not report the root",
  );
  expect_that(
    "A made-up consumer that names the logged folder fails",
    the_problems_with_watch_dir(make_a_consumer("watch_dir_names_logged_folder", 'watch_dir = ["entry.ts", "logic", ".workbench-instrumented"]')).join(";").includes("logged folder"),
    "did not report the logged folder",
  );
  finish_the_check_and_set_the_exit_code();
}

await main();
