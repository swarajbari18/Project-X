import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = join(
  COMPONENT_ROOT,
  "tests/gate/gate_test_manifest.tsv",
);
const DEFERRALS_PATH = join(
  COMPONENT_ROOT,
  "tests/gate/gate_test_deferrals.tsv",
);

const READY_EXACT_IDS = [
  "EX-R6",
  "EX-R12",
  "EX-R13",
  "EX-R14",
  "EX-R15",
  "EX-R34",
  "EX-R35",
  "EX-R36",
  "EX-R38",
  "EX-R39",
  "EX-R40",
  "EX-R41",
  "EX-R42",
  "EX-R43",
  "EX-R44",
  "EX-R45",
  "EX-R46",
  "EX-R47",
  "EX-R48",
  "EX-R49",
  "EX-R50",
  "EX-R72",
  "EX-R73",
  "EX-R74",
  "EX-R75",
  "EX-R76",
  "EX-R77",
] as const;

const REQUIRED_WRITE_CHECK_FILES = [
  "run_write_checks.ts",
  "check_write_shape.ts",
  "check_writer_allowed.ts",
  "check_parts_saved_together.ts",
  "check_idempotency_replay.ts",
  "check_state_move_allowed.ts",
  "check_base_version.ts",
];

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function assert_write_checks_layout(): void {
  const folder = join(COMPONENT_ROOT, "write_checks");
  if (!existsSync(folder)) {
    fail("write_checks folder is missing under situation_registrar.");
  }
  for (const file of REQUIRED_WRITE_CHECK_FILES) {
    if (!existsSync(join(folder, file))) {
      fail(`write_checks is missing required file ${file}.`);
    }
  }
  if (!existsSync(join(COMPONENT_ROOT, "situation_store"))) {
    fail(
      "situation_store Repository door folder is missing (outside the four-folder map).",
    );
  }
  if (!existsSync(join(COMPONENT_ROOT, "accept_situation_write.ts"))) {
    fail("accept_situation_write outer-door stub is missing.");
  }
  if (!existsSync(join(COMPONENT_ROOT, "shapes"))) {
    fail("shapes folder with create doors is missing.");
  }
}

function assert_manifest(): void {
  if (!existsSync(MANIFEST_PATH)) {
    fail("gate_test_manifest.tsv is missing.");
  }
  if (!existsSync(DEFERRALS_PATH)) {
    fail("gate_test_deferrals.tsv is missing.");
  }
  const lines = readFileSync(MANIFEST_PATH, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  const seen = new Set<string>();
  for (const line of lines) {
    const parts = line.split("\t");
    if (parts.length !== 3) {
      fail(
        `Manifest row must have exactly three tab columns (test_id, input, expected): ${line}`,
      );
    }
    const test_id = parts[0]!;
    if (seen.has(test_id)) {
      fail(`Manifest lists ${test_id} more than once.`);
    }
    seen.add(test_id);
  }
  for (const id of READY_EXACT_IDS) {
    if (!seen.has(id)) {
      fail(`Ready Exact id ${id} is missing from gate_test_manifest.tsv.`);
    }
  }
  for (const id of seen) {
    if (!(READY_EXACT_IDS as readonly string[]).includes(id)) {
      fail(
        `Manifest contains ${id} which is not a piece-1 ready Exact id.`,
      );
    }
  }
  const deferral_text = readFileSync(DEFERRALS_PATH, "utf8");
  for (const must of ["EX-R37", "EX-R71", "OI2", "OI3", "OI4", "OI5"]) {
    if (!deferral_text.includes(must)) {
      fail(`gate_test_deferrals.tsv must mention ${must}.`);
    }
  }
}

function assert_no_zod_in_product(): void {
  const roots = ["write_checks", "shapes", "situation_store"];
  for (const root of roots) {
    const dir = join(COMPONENT_ROOT, root);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".ts")) continue;
      const source = readFileSync(join(dir, file), "utf8");
      if (/from ['\"]zod['\"]/.test(source)) {
        fail(`${root}/${file} must not import Zod.`);
      }
    }
  }
}

assert_write_checks_layout();
assert_manifest();
assert_no_zod_in_product();
console.log(
  "Registrar structure and manifest checks passed for write_checks and piece-1 Exact ids.",
);
