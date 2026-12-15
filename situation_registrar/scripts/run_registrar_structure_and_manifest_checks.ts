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
  // Piece 1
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
  // Piece 2
  "EX-R2",
  "EX-R4",
  "EX-R5",
  "EX-R16",
  "EX-R20",
  "EX-R21",
  "EX-R22",
  "EX-R23",
  "EX-R24",
  "EX-R25",
  "EX-R26",
  "EX-R27",
  "EX-R28",
  "EX-R29",
  "EX-R30",
  "EX-R51",
  "EX-R52",
  "EX-R53",
  "EX-R54",
  "EX-R55",
  "EX-R56",
  // Piece 3
  "EX-R7",
  "EX-R8",
  "EX-R9",
  "EX-R10",
  "EX-R11",
  "EX-R17",
  "EX-R19",
  "EX-R33",
  "EX-R57",
  "EX-R58",
  "EX-R59",
  "EX-R60",
  "EX-R61",
  "EX-R62",
  "EX-R63",
  // Piece 4
  "EX-R1",
  "EX-R3",
  "EX-R18",
  "EX-R31",
  "EX-R32",
  "EX-R37",
  "EX-R64",
  "EX-R65",
  "EX-R66",
  "EX-R67",
  "EX-R68",
  "EX-R69",
  "EX-R70",
  "EX-R78",
  "EX-R79",
  "EX-R81",
  "EX-R82",
  "EX-R83",
  "EX-R84",
  "EX-R85",
  "EX-R86",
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

const REQUIRED_SITUATION_SAVE_FILES = [
  "run_situation_save.ts",
  "append_version_row.ts",
  "write_wait_rows_for_this_save.ts",
  "build_and_write_pending_notice_rows.ts",
  "change_kind_hearer_map.ts",
];

const REQUIRED_SAVE_PATH_FRESHNESS_FILES = [
  "run_save_path_freshness.ts",
  "write_version_into_person_file.ts",
  "write_new_number_into_register.ts",
];

const REQUIRED_NOTICE_DELIVERY_FILES = [
  "run_deliver_pending_notices.ts",
  "deliver_one_pending_notice.ts",
  "mark_notice_delivered.ts",
  "arm_retry_alarm.ts",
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

function assert_situation_save_layout(): void {
  const folder = join(COMPONENT_ROOT, "situation_save");
  if (!existsSync(folder)) {
    fail("situation_save folder is missing under situation_registrar.");
  }
  for (const file of REQUIRED_SITUATION_SAVE_FILES) {
    if (!existsSync(join(folder, file))) {
      fail(`situation_save is missing required file ${file}.`);
    }
  }
}

function assert_save_path_freshness_layout(): void {
  const folder = join(COMPONENT_ROOT, "save_path_freshness");
  if (!existsSync(folder)) {
    fail("save_path_freshness folder is missing under situation_registrar.");
  }
  for (const file of REQUIRED_SAVE_PATH_FRESHNESS_FILES) {
    if (!existsSync(join(folder, file))) {
      fail(`save_path_freshness is missing required file ${file}.`);
    }
  }
}

function assert_notice_delivery_layout(): void {
  const folder = join(COMPONENT_ROOT, "notice_delivery");
  if (!existsSync(folder)) {
    fail("notice_delivery folder is missing under situation_registrar.");
  }
  for (const file of REQUIRED_NOTICE_DELIVERY_FILES) {
    if (!existsSync(join(folder, file))) {
      fail(`notice_delivery is missing required file ${file}.`);
    }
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
        `Manifest contains ${id} which is not a piece-1–4 ready Exact id.`,
      );
    }
  }
  const deferral_text = readFileSync(DEFERRALS_PATH, "utf8");
  for (const must of ["EX-R71", "OI2", "OI3", "OI4", "OI5"]) {
    if (!deferral_text.includes(must)) {
      fail(`gate_test_deferrals.tsv must mention ${must}.`);
    }
  }
  if (/^EX-R1\t/m.test(deferral_text)) {
    fail(
      "EX-R1 is ready in piece 4 and must not remain deferred in gate_test_deferrals.tsv.",
    );
  }
  if (/^EX-R37\t/m.test(deferral_text)) {
    fail(
      "EX-R37 is ready in piece 4 and must not remain deferred in gate_test_deferrals.tsv.",
    );
  }
}

function assert_no_zod_in_product(): void {
  const roots = [
    "write_checks",
    "shapes",
    "situation_store",
    "situation_save",
    "save_path_freshness",
    "notice_delivery",
    "review_evidence",
  ];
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
assert_situation_save_layout();
assert_save_path_freshness_layout();
assert_notice_delivery_layout();
assert_manifest();
assert_no_zod_in_product();
console.log(
  "Registrar structure and manifest checks passed for write_checks, situation_save, save_path_freshness, notice_delivery, and piece-1–4 Exact ids.",
);
