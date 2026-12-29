/**
 * Runs every gate spec file in its own Vitest process.
 *
 * Why one process per file: the Workers Vitest pool resets the worker's module graph after
 * every test file (`onAfterRunFiles` calls `vi.resetModules()`), so the next file imports a
 * new class object for every Durable Object class exported by the gate worker entry. A
 * Durable Object instance that is still alive from the previous file keeps the old class
 * object, and the pool's wrapper refuses the next fetch with "gate_vitest_worker_entry.ts
 * changed, invalidating this Durable Object". With one file per process there is no next
 * file in the same process, so no Durable Object is ever fetched under two class objects.
 *
 * Each process is watched to its end. A file that fails, or that runs longer than the
 * per-file limit, is reported and the gate fails.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const GATE_TESTS_FOLDER = path.join("tests", "gate");
const PER_FILE_LIMIT_IN_MILLISECONDS = 5 * 60 * 1000;

function list_gate_spec_files_under(folder: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const entryPath = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...list_gate_spec_files_under(entryPath));
    } else if (entry.name.endsWith(".spec.ts")) {
      found.push(entryPath);
    }
  }
  return found;
}

const specFiles = list_gate_spec_files_under(GATE_TESTS_FOLDER).sort();
if (specFiles.length === 0) {
  console.error(`No gate spec files found under ${GATE_TESTS_FOLDER}.`);
  process.exit(1);
}

type FileResult = { file: string; result: string };

const results: FileResult[] = [];
for (const file of specFiles) {
  console.log(`\n===== ${file} in its own Vitest process =====`);
  const run = spawnSync(
    "npx",
    ["vitest", "run", "--config", "vitest.config.ts", file],
    {
      stdio: "inherit",
      timeout: PER_FILE_LIMIT_IN_MILLISECONDS,
      killSignal: "SIGKILL",
      env: process.env,
    },
  );
  if (run.error !== undefined) {
    const reason =
      (run.error as NodeJS.ErrnoException).code === "ETIMEDOUT"
        ? `timed out after ${PER_FILE_LIMIT_IN_MILLISECONDS} ms`
        : run.error.message;
    results.push({ file, result: `FAIL (${reason})` });
  } else if (run.signal !== null) {
    results.push({ file, result: `FAIL (killed by ${run.signal})` });
  } else if (run.status !== 0) {
    results.push({ file, result: `FAIL (exit ${run.status})` });
  } else {
    results.push({ file, result: "ok" });
  }
  console.log(`${results[results.length - 1]!.result} ${file}`);
}

console.log("\n===== every gate spec file, one process each =====");
for (const { file, result } of results) {
  console.log(`${result.padEnd(6)} ${file}`);
}
const failed = results.filter(({ result }) => result !== "ok");
if (failed.length > 0) {
  console.error(`\n${failed.length} gate spec file(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${results.length} gate spec files passed, each in its own process.`);
