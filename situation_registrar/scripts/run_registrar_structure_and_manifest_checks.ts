import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Structure and manifest audit for the Situation Registrar.
 *
 * READY_EXACT_IDS is exactly the manifest’s id set. Every other Spec Exact id
 * is in gate_test_deferrals.tsv with its piece. Deferral is not a pass.
 */

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = join(COMPONENT_ROOT, "..");
const SPEC_PATH = join(
  REPOSITORY_ROOT,
  "knowledge_base/implementation_specs/situation_registrar/low_level_spec.md",
);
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
  "EX-R41",
  "EX-R42",
  "EX-R45",
  "EX-R46",
  "EX-R47",
  "EX-R48",
  "EX-R49",
  "EX-R81",
  "EX-R82",
  "EX-R83",
  "EX-R84",
  "EX-R85",
  "EX-R86",
  // Piece 2
  "EX-R22",
  "EX-R53",
  "EX-R54",
  "EX-R55",
  "EX-R58",
  "EX-R59",
  // Piece 3
  "EX-R21",
  "EX-R61",
  "EX-R62",
  "EX-R66",
  "EX-R67",
  "EX-R68",
  "EX-R69",
  // Piece 4
  "EX-R33",
  "EX-R87",
  // Piece 6.1
  "EX-R1",
  "EX-R6",
  "EX-R7",
  "EX-R28",
  "EX-R29",
  "EX-R30",
  "EX-R35",
  "EX-R37",
  "EX-R38",
  "EX-R39",
  "EX-R63",
  "EX-R84b",
  "EX-R97",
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

const REQUIRED_STORE_DOOR_FILES: Record<string, string> = {
  situation_store: "situation_store_sqlite.ts",
  person_file_store: "person_file_store_sqlite.ts",
  address_entry_store: "address_entry_store_sqlite.ts",
  business_register_store: "business_register_store_sqlite.ts",
};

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
  if (!existsSync(join(COMPONENT_ROOT, "accept_situation_write.ts"))) {
    fail("accept_situation_write outer door is missing.");
  }
  if (!existsSync(join(COMPONENT_ROOT, "shapes"))) {
    fail("shapes folder with create doors is missing.");
  }
  if (!existsSync(join(COMPONENT_ROOT, "the_private_doors_settings.ts"))) {
    fail("the_private_doors_settings.ts is missing.");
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

function assert_four_store_door_files(): void {
  for (const [folder, doorFile] of Object.entries(REQUIRED_STORE_DOOR_FILES)) {
    const path = join(COMPONENT_ROOT, folder, doorFile);
    if (!existsSync(path)) {
      fail(`Store ${folder} is missing its named door ${doorFile}.`);
    }
  }
}

function read_manifest_ids(): Set<string> {
  if (!existsSync(MANIFEST_PATH)) {
    fail("gate_test_manifest.tsv is missing.");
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
  return seen;
}

function read_deferral_ids(): Set<string> {
  if (!existsSync(DEFERRALS_PATH)) {
    fail("gate_test_deferrals.tsv is missing.");
  }
  const seen = new Set<string>();
  for (const line of readFileSync(DEFERRALS_PATH, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue;
    const parts = trimmed.split("\t");
    if (parts.length !== 3) {
      fail(`Deferral row must have three tab columns: ${trimmed}`);
    }
    seen.add(parts[0]!);
  }
  return seen;
}

/** Every Spec Exact id, read from the law file itself. */
function read_spec_exact_ids(): Set<string> {
  const text = readFileSync(SPEC_PATH, "utf8");
  const ids = new Set<string>();
  for (const match of text.matchAll(/\bEX-R\d+b?\b/g)) {
    ids.add(match[0]);
  }
  return ids;
}

function assert_manifest_matches_ready_and_deferrals(): void {
  const manifest = read_manifest_ids();
  const deferrals = read_deferral_ids();
  const spec = read_spec_exact_ids();

  for (const id of READY_EXACT_IDS) {
    if (!manifest.has(id)) {
      fail(`Ready Exact id ${id} is missing from gate_test_manifest.tsv.`);
    }
  }
  for (const id of manifest) {
    if (!(READY_EXACT_IDS as readonly string[]).includes(id)) {
      fail(
        `Manifest contains ${id}, which is not in READY_EXACT_IDS; renumber it or defer it with the law line.`,
      );
    }
    if (!spec.has(id)) {
      fail(`Manifest contains ${id}, which is not a Spec Exact id; ids are never invented.`);
    }
  }
  for (const id of manifest) {
    if (deferrals.has(id)) {
      fail(`${id} is both in the manifest and deferred; never both.`);
    }
  }
  for (const id of spec) {
    if (!manifest.has(id) && !deferrals.has(id)) {
      fail(
        `${id} is a Spec Exact id in neither the manifest nor the deferrals; account for it.`,
      );
    }
  }
  for (const id of deferrals) {
    if (/^EX-R/.test(id) && !spec.has(id) && id !== "EX-R80_full_enum") {
      fail(`Deferral names ${id}, which is not a Spec Exact id.`);
    }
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
    "person_file_store",
    "address_entry_store",
    "business_register_store",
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
assert_four_store_door_files();
assert_manifest_matches_ready_and_deferrals();
assert_no_zod_in_product();
console.log(
  `Registrar structure and manifest checks passed: ${READY_EXACT_IDS.length} ready Exact ids, every other Spec id deferred with its piece, four store doors present.`,
);
