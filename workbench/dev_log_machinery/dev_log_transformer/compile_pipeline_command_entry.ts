#!/usr/bin/env -S npx --yes tsx
/**
 * PR18 / DL31 — Wrangler [build].command entry: instrument watched sources or skip.
 */
import fs from "node:fs";
import path from "node:path";

import { inject_went_in_and_came_out_calls } from "./inject_went_in_and_came_out_calls";
import { read_workbench_toml_for_watch_globs } from "./read_workbench_toml_for_watch_globs";
import { resolve_watched_source_paths_from_globs } from "./resolve_watched_source_paths_from_globs";
import { write_instrumented_source_tree } from "./write_instrumented_source_tree";

const SKIP_COMMANDS = new Set(["deploy", "versions upload", "types"]);

function skip(message: string): never {
  console.error(`workbench compile pipeline: ${message}`);
  process.exit(0);
}

function fail(message: string): never {
  console.error(`workbench compile pipeline: ${message}`);
  process.exit(1);
}

const wranglerCommand = process.env.WRANGLER_COMMAND;
const consumerRoot = process.cwd();

if (wranglerCommand && SKIP_COMMANDS.has(wranglerCommand)) {
  skip(`skipped (${wranglerCommand})`);
}

let toml;
try {
  toml = read_workbench_toml_for_watch_globs(consumerRoot);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

if (!toml.whether_instrumentation_runs) {
  skip("skipped (whether_instrumentation_runs is false)");
}

if (wranglerCommand && wranglerCommand !== "dev") {
  skip(`skipped (WRANGLER_COMMAND=${wranglerCommand})`);
}

const plan = resolve_watched_source_paths_from_globs(
  consumerRoot,
  toml.whether_instrumentation_runs,
  toml.ignore_folders,
);

const transformed = new Map<string, string>();
for (const rel of plan.relative_ts_paths_sorted) {
  const sourcePath = path.join(consumerRoot, rel);
  const text = fs.readFileSync(sourcePath, "utf8");
  if (text.includes("record_dev_log_moment")) {
    fail(`source already instrumented at ${rel}; read originals only`);
  }
  try {
    transformed.set(
      rel,
      inject_went_in_and_came_out_calls(rel, text, {
        consumer_root_absolute: consumerRoot,
      }),
    );
  } catch (error) {
    fail(
      `transform failed for ${rel}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

write_instrumented_source_tree(plan, transformed);
console.error(
  `workbench compile pipeline: wrote ${transformed.size} instrumented file(s) under .workbench-instrumented/`,
);