/**
 * GT5 forbidden-import scan from the plan who-may-call-whom matrix (paths on disk).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { gate_forbidden_scan_manifest_row } from "../tests/gate/locked_gate_manifest_correlation";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workbenchRoot, "..");

type ForbiddenRule = {
  description: string;
  filesUnder: string;
  importMustNotMatch: RegExp[];
};

const RULES: ForbiddenRule[] = [
  {
    description:
      "Bloom shop code must not import Bob's storage or context directly.",
    filesUnder: path.join(repoRoot, "simulated_businesses/bloom"),
    importMustNotMatch: [
      /simulated_businesses\/bob/,
      /\/bob\/bob_test_business/,
    ],
  },
  {
    description:
      "Bob shop code must not import Bloom's storage or context directly.",
    filesUnder: path.join(repoRoot, "simulated_businesses/bob"),
    importMustNotMatch: [
      /simulated_businesses\/bloom/,
      /\/bloom\/bloom_test_business/,
    ],
  },
  {
    description:
      "RS3: Tend-shaped product sample must not import the run store.",
    filesUnder: path.join(workbenchRoot, "future_workbench_product"),
    importMustNotMatch: [/run_store/, /\/run_store\//],
  },
  {
    description:
      "Workbench compile pipeline must not import run store or dev log service doors.",
    filesUnder: path.join(workbenchRoot, "dev_log_machinery"),
    importMustNotMatch: [
      /\/run_store\//,
      /^\.\.\/dev_log_service/,
      /^dev_log_service\//,
    ],
  },
];

const IMPORT_LINE = /^\s*import\s+.+from\s+["']([^"']+)["']/gm;

function collectTypeScriptFiles(rootDir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(rootDir)) {
    return results;
  }
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".workbench-instrumented") {
          continue;
        }
        walk(abs);
      } else if (entry.isFile() && entry.name.endsWith(".ts")) {
        results.push(abs);
      }
    }
  };
  walk(rootDir);
  return results;
}

function fail(message: string): never {
  console.error(`workbench-gate (forbidden import scan): ${message}`);
  process.exit(1);
}

const rs3Sample = path.join(
  workbenchRoot,
  gate_forbidden_scan_manifest_row.sample_product_path_relative_to_workbench,
);
if (!fs.existsSync(rs3Sample)) {
  fail(`RS3-a sample path missing: ${rs3Sample}`);
}

for (const rule of RULES) {
  for (const file of collectTypeScriptFiles(rule.filesUnder)) {
    const source = fs.readFileSync(file, "utf8");
    let match: RegExpExecArray | null;
    IMPORT_LINE.lastIndex = 0;
    while ((match = IMPORT_LINE.exec(source)) !== null) {
      const specifier = match[1];
      for (const pattern of rule.importMustNotMatch) {
        if (pattern.test(specifier)) {
          fail(
            `${rule.description} Violation in ${path.relative(repoRoot, file)}: import "${specifier}".`,
          );
        }
      }
    }
  }
}

console.log(
  "workbench-gate (forbidden import scan): Bloom/Bob isolation, RS3-a sample, dev_log_machinery boundaries — ok",
);