/**
 * Runs every `run_offline_checks_that_*.ts` file in this folder, one after another, with the Node
 * that started this runner, and prints one line for each: its name, its exit code and how long it
 * took, then the failing lines of any file that did not pass. Exits 1 when any file failed.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_every_offline_check_one_after_another_and_print_each_result.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FOLDER_OF_THE_CHECKS = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(FOLDER_OF_THE_CHECKS, "../../..");
const TSX = path.join(REPOSITORY_ROOT, "node_modules/.bin/tsx");

const check_files = fs
  .readdirSync(FOLDER_OF_THE_CHECKS)
  .filter((name) => name.startsWith("run_offline_checks_that_") && name.endsWith(".ts"))
  .sort();

console.log(`node ${process.version}: running ${check_files.length} offline check files`);
let files_that_failed = 0;
for (const name of check_files) {
  const started = Date.now();
  const run = spawnSync(TSX, [path.join(FOLDER_OF_THE_CHECKS, name)], {
    cwd: REPOSITORY_ROOT,
    env: { ...process.env, NO_COLOR: "1" },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const printed = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const passed_lines = printed.split("\n").filter((line) => line.startsWith("PASS:")).length;
  const failed_lines = printed.split("\n").filter((line) => line.startsWith("FAIL:"));
  console.log(`${run.status === 0 ? "ok  " : "FAIL"} exit ${run.status} ${seconds}s ${passed_lines} passed ${failed_lines.length} failed  ${name}`);
  if (run.status !== 0) {
    files_that_failed += 1;
    for (const line of printed.split("\n")) {
      if (line.startsWith("FAIL:") || line.startsWith("      seen:")) {
        console.log(`      ${line.trim().slice(0, 400)}`);
      }
    }
    if (failed_lines.length === 0) {
      console.log(`      (no FAIL line; last output) ${printed.trim().split("\n").slice(-6).join(" | ").slice(0, 600)}`);
    }
  }
}
console.log(files_that_failed === 0 ? "\nEvery offline check file passed." : `\n${files_that_failed} offline check file(s) failed.`);
process.exitCode = files_that_failed === 0 ? 0 : 1;
