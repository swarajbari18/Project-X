import fs from "node:fs";
import path from "node:path";

import type { ResolvedWatchPlan } from "./resolve_watched_source_paths_from_globs";

export const DEFAULT_INSTRUMENTED_OUTPUT_DIR = ".workbench-instrumented";

export function write_instrumented_source_tree(
  plan: ResolvedWatchPlan,
  transformedByRelativePath: Map<string, string>,
  outputDirName = DEFAULT_INSTRUMENTED_OUTPUT_DIR,
): string {
  const outputRoot = path.join(plan.consumer_root_absolute, outputDirName);
  fs.mkdirSync(outputRoot, { recursive: true });
  const allTs = collectAllTs(plan.consumer_root_absolute);
  for (const rel of allTs) {
    const dest = path.join(outputRoot, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const content =
      transformedByRelativePath.get(rel) ??
      fs.readFileSync(path.join(plan.consumer_root_absolute, rel), "utf8");
    fs.writeFileSync(dest, content, "utf8");
  }
  return outputRoot;
}

function collectAllTs(root: string): string[] {
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".wrangler") {
          continue;
        }
        stack.push(full);
      } else if (entry.isFile() && entry.name.endsWith(".ts")) {
        out.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  }
  return out;
}