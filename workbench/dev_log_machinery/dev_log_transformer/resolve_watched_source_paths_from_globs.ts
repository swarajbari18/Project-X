import fs from "node:fs";
import path from "node:path";

export type ResolvedWatchPlan = {
  consumer_root_absolute: string;
  relative_ts_paths_sorted: string[];
  whether_instrumentation_runs: boolean;
};

const DEFAULT_IGNORE_DIRS = new Set([
  "node_modules",
  ".wrangler",
  "dist",
  ".workbench-instrumented",
]);

function collectTsFiles(dir: string, root: string, ignore: Set<string>): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".") {
      continue;
    }
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (DEFAULT_IGNORE_DIRS.has(entry.name) || ignore.has(entry.name)) {
        continue;
      }
      out.push(...collectTsFiles(full, root, ignore));
    } else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      out.push(rel);
    }
  }
  return out;
}

export function resolve_watched_source_paths_from_globs(
  consumerRoot: string,
  whetherInstrumentationRuns: boolean,
  ignoreFolders: string[],
): ResolvedWatchPlan {
  if (!fs.existsSync(consumerRoot)) {
    throw new Error(`consumer root missing: ${consumerRoot}`);
  }
  const ignore = new Set(ignoreFolders);
  const paths = collectTsFiles(consumerRoot, consumerRoot, ignore).sort();
  if (whetherInstrumentationRuns && paths.length === 0) {
    throw new Error(`no TypeScript sources under ${consumerRoot}`);
  }
  return {
    consumer_root_absolute: path.resolve(consumerRoot),
    relative_ts_paths_sorted: paths,
    whether_instrumentation_runs: whetherInstrumentationRuns,
  };
}