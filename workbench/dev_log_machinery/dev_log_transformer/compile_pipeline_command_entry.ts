#!/usr/bin/env -S npx --yes tsx
/**
 * PR18 / DL31 — Wrangler [build].command entry. Full transform ships in piece 6;
 * piece 1 implements skip paths only so the bin exists and type-checks.
 */
import fs from "node:fs";
import path from "node:path";

const SKIP_COMMANDS = new Set(["deploy", "versions upload", "types"]);

function readInstrumentationFlag(consumerRoot: string): boolean | null {
  const tomlPath = path.join(consumerRoot, "workbench.toml");
  if (!fs.existsSync(tomlPath)) {
    return null;
  }
  const text = fs.readFileSync(tomlPath, "utf8");
  const match = text.match(
    /whether_instrumentation_runs\s*=\s*(true|false)/,
  );
  if (!match) {
    return null;
  }
  return match[1] === "true";
}

function skip(message: string): void {
  console.error(`workbench compile pipeline: ${message}`);
  process.exit(0);
}

const wranglerCommand = process.env.WRANGLER_COMMAND;
const consumerRoot = process.cwd();

if (wranglerCommand && SKIP_COMMANDS.has(wranglerCommand)) {
  skip(`skipped (${wranglerCommand})`);
}

const instrumentation = readInstrumentationFlag(consumerRoot);
if (instrumentation === false) {
  skip("skipped (whether_instrumentation_runs is false)");
}
if (instrumentation === null) {
  skip("skipped (no workbench.toml or whether_instrumentation_runs)");
}

if (wranglerCommand && wranglerCommand !== "dev") {
  skip(`skipped (WRANGLER_COMMAND=${wranglerCommand})`);
}

skip(
  "skipped (instrumentation pipeline ships in piece 6; DL31 no-op until then)",
);