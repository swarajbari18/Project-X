#!/usr/bin/env -S npx --yes tsx
/**
 * PR18 / DL31 — Wrangler [build].command entry: instrument watched sources or skip.
 */
import fs from "node:fs";
import path from "node:path";

import ts from "typescript";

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

let plan;
try {
  plan = resolve_watched_source_paths_from_globs(consumerRoot, toml);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

function imports_the_runtime_helper_that_instrumenting_adds(rel: string, text: string): boolean {
  const source_file = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, false);
  return source_file.statements.some(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text.includes("record_dev_log_moment"),
  );
}

const transformed = new Map<string, string>();
for (const rel of plan.relative_ts_paths_sorted) {
  const sourcePath = path.join(consumerRoot, rel);
  const text = fs.readFileSync(sourcePath, "utf8");
  // An instrumented file imports the runtime helper; a comment or a string that only mentions it does not count.
  if (imports_the_runtime_helper_that_instrumenting_adds(rel, text)) {
    fail(`source already instrumented at ${rel}; read originals only`);
  }
  try {
    const instrumented_text = inject_went_in_and_came_out_calls(rel, text, {
      consumer_root_absolute: consumerRoot,
      component_name: plan.component_name,
    });
    // A file with nothing to watch is copied as written, not as the printer would write it.
    if (instrumented_text.includes("import { record_dev_log_moment }")) {
      transformed.set(rel, instrumented_text);
    }
  } catch (error) {
    fail(
      `transform failed for ${rel}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const outputRoot = write_instrumented_source_tree(plan, transformed);

function count_typescript_files_under(folder: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      count += count_typescript_files_under(full);
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      count += 1;
    }
  }
  return count;
}

const files_held = count_typescript_files_under(outputRoot);
console.error(
  `workbench compile pipeline: ${path.basename(outputRoot)}/ holds ${files_held} file(s), ${transformed.size} instrumented, ${files_held - transformed.size} copied as written`,
);
