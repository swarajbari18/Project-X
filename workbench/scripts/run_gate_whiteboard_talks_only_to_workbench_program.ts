/**
 * ST5-a: whiteboard client must not import run-store / log-service / scratch paths,
 * and must not fetch those services — only workbench program relative routes.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const whiteboardRoot = path.join(workbenchRoot, "whiteboard");

const FORBIDDEN_IMPORT = [
  /run_store/,
  /\/run_store\//,
  /dev_log_service/,
  /ephemeral_scratch_buffer/,
];

const FORBIDDEN_FETCH_URL = [
  /run-store/i,
  /dev-log-service/i,
  /DEV_LOG_SERVICE/,
  /RUN_STORE/,
];

const ALLOWED_PROGRAM_PATH = /\/workbench\/[a-z0-9_/]+/;

const IMPORT_LINE = /^\s*import\s+.+from\s+["']([^"']+)["']/gm;
const FETCH_CALL =
  /fetch(?:_impl)?\s*\(\s*([`'"])(\/[^`'"]+)\1|fetch(?:_impl)?\s*\(\s*([A-Z_][A-Z0-9_]*)/g;

function fail(message: string): never {
  console.error(
    `workbench-gate (whiteboard talks only to workbench program): ${message}`,
  );
  process.exit(1);
}

function collectTs(rootDir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(rootDir)) {
    fail(`Whiteboard folder missing at ${rootDir}`);
  }
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".ts")) {
      continue;
    }
    if (
      entry.name === "minimal_dom_for_whiteboard_tests.ts" ||
      entry.name === "whiteboard_client_boot_bundle_bytes.ts"
    ) {
      continue;
    }
    out.push(path.join(rootDir, entry.name));
  }
  return out;
}

const files = collectTs(whiteboardRoot);
if (files.length === 0) {
  fail("No whiteboard TypeScript client modules found.");
}

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const rel = path.relative(workbenchRoot, file);

  IMPORT_LINE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_LINE.exec(source)) !== null) {
    const specifier = match[1];
    for (const pattern of FORBIDDEN_IMPORT) {
      if (pattern.test(specifier)) {
        fail(
          `Whiteboard client ${rel} must not import run-store or log-service paths; found "${specifier}".`,
        );
      }
    }
  }

  FETCH_CALL.lastIndex = 0;
  while ((match = FETCH_CALL.exec(source)) !== null) {
    const literalPath = match[2];
    const constName = match[3];
    if (literalPath) {
      if (!literalPath.startsWith("/workbench/")) {
        fail(
          `Whiteboard client ${rel} fetch must use workbench program routes; found "${literalPath}".`,
        );
      }
      if (!ALLOWED_PROGRAM_PATH.test(literalPath)) {
        fail(`Whiteboard client ${rel} has a malformed program path "${literalPath}".`);
      }
      for (const pattern of FORBIDDEN_FETCH_URL) {
        if (pattern.test(literalPath)) {
          fail(
            `Whiteboard client ${rel} must not fetch run-store or log-service URLs; found "${literalPath}".`,
          );
        }
      }
    }
    if (constName) {
      // Constants must be defined as /workbench/... in the same module.
      const constDecl = new RegExp(
        `export const ${constName}\\s*=\\s*["'\`](\\/workbench\\/[^"'\`]+)["'\`]`,
      );
      const found = source.match(constDecl);
      if (!found) {
        fail(
          `Whiteboard client ${rel} fetch uses ${constName} but it is not a locked /workbench/… program path constant.`,
        );
      }
    }
  }
}

console.log(
  "workbench-gate (whiteboard talks only to workbench program): no forbidden imports; poll/profile/action fetches use /workbench/… only — ok",
);
