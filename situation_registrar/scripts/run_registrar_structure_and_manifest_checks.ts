import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { change_kinds_the_author_table_allows } from "../write_checks/author_change_kind_allow_table";
import {
  change_kinds_the_hearer_map_names,
  owed_notice_kinds_the_code_names,
} from "../situation_save/change_kind_hearer_map";
import { LOCKED_WRITE_REASON_KINDS } from "../shapes/refuse_and_fault_result";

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
const PIECES_PATH = join(
  REPOSITORY_ROOT,
  "knowledge_base/implementation_specs/situation_registrar/implementation_pieces.md",
);
const GATE_TESTS_FOLDER = join(COMPONENT_ROOT, "tests/gate");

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
  "EX-R6b",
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
  "EX-R101",
  "EX-R103",
  // Piece 6.2
  "EX-R2",
  "EX-R3",
  "EX-R3b",
  "EX-R4",
  "EX-R5",
  "EX-R8",
  "EX-R9",
  "EX-R10",
  "EX-R11",
  "EX-R12",
  "EX-R12b",
  "EX-R13",
  "EX-R14",
  "EX-R18",
  "EX-R19",
  "EX-R20",
  "EX-R21b",
  "EX-R24",
  "EX-R25",
  "EX-R26",
  "EX-R26b",
  "EX-R27",
  "EX-R34",
  "EX-R43",
  "EX-R46b",
  "EX-R46c",
  "EX-R46d",
  "EX-R50",
  "EX-R52",
  "EX-R56",
  "EX-R57",
  "EX-R60",
  "EX-R64",
  "EX-R65",
  "EX-R105",
  "EX-R79a",
  "EX-R12c",
  "EX-R12d",
  "EX-R15",
  "EX-R44",
  "EX-R51",
  // Piece 6.3
  "EX-R16",
  "EX-R17",
  "EX-R23",
  "EX-R40",
  "EX-R71",
  "EX-R71b",
  "EX-R72",
  "EX-R73",
  "EX-R74",
  "EX-R75",
  "EX-R76",
  "EX-R77",
  "EX-R78",
  "EX-R79",
  "EX-R80",
  "EX-R80b",
  "EX-R80c",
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

/** Every Spec Exact id, read from the law file itself: any one-letter suffix. */
function read_spec_exact_ids(): Set<string> {
  const text = readFileSync(SPEC_PATH, "utf8");
  const ids = new Set<string>();
  for (const match of text.matchAll(/\bEX-R\d+[a-z]?\b/g)) {
    ids.add(match[0]);
  }
  return ids;
}

/** The Exact row ids a registry row id text names, split on its commas. */
function exact_row_ids_named_by(row_id_text: string): string[] {
  return row_id_text
    .split(",")
    .map((part) => part.trim())
    .map((part) => /^EX-R\d+[a-z]?/.exec(part)?.[0] ?? "")
    .filter((id) => id.length > 0);
}

/** The function a registry entry runs on the real product, read from its code. */
function function_run_by_a_registry_entry(entry_text: string): string {
  const run = /run_on_the_real_product:\s*(?:async\s*)?\(\)\s*=>\s*([A-Za-z0-9_]+)/.exec(
    entry_text,
  );
  return run?.[1] ?? "";
}

/** Every name a gate test file declares as a function or a const, read from its code. */
function names_declared_in_a_file(source: string): Set<string> {
  const names = new Set<string>();
  for (const line of source.split("\n")) {
    const declared = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/.exec(line);
    if (declared !== null) {
      names.add(declared[1]!);
      continue;
    }
    const made = /^(?:export\s+)?const\s+([A-Za-z0-9_]+)/.exec(line);
    if (made !== null) names.add(made[1]!);
  }
  return names;
}

/**
 * The rows a gate test file registers beside their function, read from its
 * exported const map whose value type is
 * `Readonly<Record<string, () => Promise<void> | void>>`: the row id and the
 * function reference sit in one entry, so a wrong pairing is visible and a
 * renamed function is a compile error.
 */
function read_the_row_map_of_a_file(
  file: string,
  source: string,
): { row_id: string; function_name: string }[] {
  const entries: { row_id: string; function_name: string }[] = [];
  const lines = source.split("\n");
  let inside_the_map = false;
  for (const line of lines) {
    if (!inside_the_map) {
      if (
        /^\s*export\s+const\s+[A-Za-z0-9_]+\s*:\s*Readonly<\s*Record<\s*string\s*,\s*\(\)\s*=>\s*Promise<\s*void\s*>\s*\|\s*void\s*>\s*>\s*=\s*\{/.test(
          line,
        )
      ) {
        inside_the_map = true;
      }
      continue;
    }
    if (/^\s*\};?\s*$/.test(line)) {
      inside_the_map = false;
      continue;
    }
    const entry = /^\s*"?(EX-R\d+[a-z]?)"?\s*:\s*([A-Za-z0-9_]+)\s*,?\s*$/.exec(line);
    if (entry !== null) {
      entries.push({ row_id: entry[1]!, function_name: entry[2]! });
    }
  }
  for (const entry of entries) {
    if (!names_declared_in_a_file(source).has(entry.function_name)) {
      fail(
        `The row map of ${file} pairs ${entry.row_id} with ${entry.function_name}, and ${file} declares no such function: a row and its function live in one file.`,
      );
    }
  }
  return entries;
}

/**
 * The function that proves each Exact row, read from the code: a row map
 * pairs each id with its function in one entry, and a registry entry names
 * its rows with row_id and runs one function. Nothing here holds a list of
 * rows or of excused functions.
 */
function read_the_proving_function_of_each_row(): Map<string, Set<string>> {
  const proving = new Map<string, Set<string>>();
  const remember = (row_id: string, function_name: string): void => {
    const held = proving.get(row_id) ?? new Set<string>();
    held.add(function_name);
    proving.set(row_id, held);
  };
  for (const file of readdirSync(GATE_TESTS_FOLDER).filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(join(GATE_TESTS_FOLDER, file), "utf8");
    for (const entry of read_the_row_map_of_a_file(file, source)) {
      remember(entry.row_id, entry.function_name);
    }
    let latest_row_id_text = "";
    for (const line of source.split("\n")) {
      const row_id = /row_id:\s*"([^"]+)"/.exec(line);
      if (row_id !== null) {
        latest_row_id_text = row_id[1]!;
        continue;
      }
      const run = /run_on_the_real_product:/.exec(line);
      if (run !== null) {
        const function_name = function_run_by_a_registry_entry(line);
        if (function_name.length > 0) {
          for (const id of exact_row_ids_named_by(latest_row_id_text)) {
            remember(id, function_name);
          }
        }
        latest_row_id_text = "";
      }
    }
  }
  return proving;
}

/** Every function any spec file calls, read from the spec files' code. */
function read_the_functions_the_suite_calls(): Set<string> {
  const called = new Set<string>();
  for (const file of readdirSync(GATE_TESTS_FOLDER).filter((name) => name.endsWith(".spec.ts"))) {
    const code = code_without_comments(
      readFileSync(join(GATE_TESTS_FOLDER, file), "utf8"),
    );
    for (const match of code.matchAll(/(?<![A-Za-z0-9_])([a-z][a-z0-9_]*)\s*\(/g)) {
      called.add(match[1]!);
    }
  }
  return called;
}

/**
 * The source with its comments and string literals removed: a name inside a
 * comment or a string is not a call, and a check must read what the code does,
 * not what a comment or a title says.
 */
function code_without_comments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``");
}

/**
 * Every function the suite reaches, following the code's own calls: a
 * function is reached when a spec calls it, or when a reached function calls
 * it. This is read from the source of every gate test file, never from a list.
 */
function read_the_functions_the_suite_reaches(): Set<string> {
  const calls = new Map<string, Set<string>>();
  const declarations: { name: string; body: string }[] = [];
  for (const file of readdirSync(GATE_TESTS_FOLDER).filter((name) => name.endsWith(".ts"))) {
    const source = code_without_comments(
      readFileSync(join(GATE_TESTS_FOLDER, file), "utf8"),
    );
    const lines = source.split("\n");
    let current: { name: string; body: string[] } | undefined;
    for (const line of lines) {
      const declared = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/.exec(line);
      if (declared !== null) {
        if (current !== undefined) declarations.push({ name: current.name, body: current.body.join("\n") });
        current = { name: declared[1]!, body: [line] };
        continue;
      }
      if (current !== undefined) current.body.push(line);
    }
    if (current !== undefined) declarations.push({ name: current.name, body: current.body.join("\n") });
  }
  for (const declaration of declarations) {
    const called = calls.get(declaration.name) ?? new Set<string>();
    for (const match of declaration.body.matchAll(/(?<![A-Za-z0-9_])([a-z][a-z0-9_]*)\s*\(/g)) {
      if (match[1] !== declaration.name) called.add(match[1]!);
    }
    calls.set(declaration.name, called);
  }
  const reached = read_the_functions_the_suite_calls();
  const to_follow = [...reached];
  while (to_follow.length > 0) {
    const name = to_follow.pop()!;
    for (const called of calls.get(name) ?? []) {
      if (!reached.has(called)) {
        reached.add(called);
        to_follow.push(called);
      }
    }
  }
  return reached;
}

/**
 * A ready row whose proving function no spec file calls is refused: the row
 * would be "ready" while nothing in the suite runs it. This covers every
 * manifest row of every piece.
 */
function assert_every_ready_row_is_called_by_the_suite(): void {
  const proving = read_the_proving_function_of_each_row();
  const called = read_the_functions_the_suite_reaches();
  const uncalled: string[] = [];
  const with_no_named_function: string[] = [];
  for (const id of read_manifest_ids()) {
    const functions = proving.get(id);
    if (functions === undefined || functions.size === 0) {
      // A row whose proving function cannot be read from the code is not
      // excused: name it in the code (a registry entry, or a comment above
      // its assert function) so this check can prove the suite runs it.
      with_no_named_function.push(id);
      continue;
    }
    const one_is_called = [...functions].some((name) => called.has(name));
    if (!one_is_called) {
      uncalled.push(`${id} (${[...functions].join(", ")})`);
    }
  }
  if (with_no_named_function.length > 0) {
    fail(
      `These ready rows name no proving function in the gate tests' code, so nothing can prove the suite runs them:\n  ${with_no_named_function.join("\n  ")}`,
    );
  }
  if (uncalled.length > 0) {
    fail(
      `These ready rows are called by no spec file, so their proving functions never run in the suite:\n  ${uncalled.join("\n  ")}`,
    );
  }
}

/**
 * The names inside one backticked table cell, read from the law: either
 * `name` quoted entries or plain names separated by `/` or `or`.
 */
function names_in_a_law_table_cell(cell: string): string[] {
  const quoted = [...cell.matchAll(/`([^`]+)`/g)]
    .map((match) => match[1]!)
    .filter((name) => /^[a-z][a-z0-9_]*$/.test(name));
  if (quoted.length > 0) return quoted;
  return cell
    .split(/\s*(?:\/|or)\s*/)
    .map((name) => name.trim())
    .filter((name) => /^[a-z][a-z0-9_]*$/.test(name));
}

/** One markdown table's data rows, each row's cells trimmed. */
function markdown_table_rows(text: string): string[][] {
  return text
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim()),
    )
    .filter((cells) => !cells.every((cell) => /^-+$/.test(cell) || cell.length === 0));
}

/** The text between two headings of the law, the first heading included. */
function law_section_after(text: string, heading: string, ends_at: string): string {
  const start = text.indexOf(heading);
  if (start < 0) return "";
  const end = text.indexOf(ends_at, start + heading.length);
  return text.slice(start, end < 0 ? undefined : end);
}

/**
 * The names check: the law's tables and the code must name the same change
 * kinds, reason kinds and owed notice kinds, in both directions. A name the
 * law has and the code lacks fails, and a name the code has and the law lacks
 * fails too.
 */
function assert_the_codes_names_equal_the_laws(input: {
  author_table_kinds: string[];
  hearer_map_kinds: string[];
  reason_kinds: string[];
  owed_notice_kinds: string[];
}): void {
  const spec_text = readFileSync(SPEC_PATH, "utf8");
  const author_section = law_section_after(
    spec_text,
    "### Author × change_kind (allow)",
    "### Partners required",
  );
  const law_author_kinds = new Set<string>();
  for (const cells of markdown_table_rows(author_section).slice(1)) {
    for (const name of names_in_a_law_table_cell(cells[0] ?? "")) law_author_kinds.add(name);
  }
  const law_hearer_kinds = new Set<string>();
  const hearer_section = law_section_after(
    spec_text,
    "### Change kind → hearer rows",
    "## Author, partner, and state tables",
  );
  for (const cells of markdown_table_rows(hearer_section).slice(1)) {
    for (const name of names_in_a_law_table_cell(cells[0] ?? "")) law_hearer_kinds.add(name);
  }
  const reason_section = law_section_after(
    spec_text,
    "| `reason_kind` | Meaning |",
    "**Which rule id each refusal carries.**",
  );
  const law_reason_kinds = new Set(
    markdown_table_rows(reason_section)
      .slice(1)
      .map((cells) => (cells[0] ?? "").replace(/`/g, "")),
  );
  const owed_section = law_section_after(
    spec_text,
    "**Owed-write notice kinds.**",
    "The delivery decides by the row’s hearer",
  );
  const law_owed_notice_kinds = new Set<string>();
  for (const cells of markdown_table_rows(owed_section).slice(1)) {
    law_owed_notice_kinds.add((cells[0] ?? "").replace(/`/g, ""));
  }

  const compare = (what: string, law: Set<string>, code: string[]): void => {
    const in_code = new Set(code);
    for (const name of law) {
      if (!in_code.has(name)) fail(`The law names ${what} ${name}, and the code does not.`);
    }
    for (const name of in_code) {
      if (!law.has(name)) fail(`The code names ${what} ${name}, and the law does not.`);
    }
  };
  compare("change kind in the author table", law_author_kinds, input.author_table_kinds);
  compare("change kind in the hearer map", law_hearer_kinds, input.hearer_map_kinds);
  compare("reason kind", law_reason_kinds, input.reason_kinds);
  // The two owed notice kinds 6.3 builds may be absent until 6.3; no other
  // name may differ.
  const owed_built_later = new Set(["withdrawn_arrival", "return_arrival"]);
  const owed_in_code = new Set(input.owed_notice_kinds);
  for (const name of law_owed_notice_kinds) {
    if (!owed_in_code.has(name) && !owed_built_later.has(name)) {
      fail(`The law names owed notice kind ${name}, and the code does not.`);
    }
  }
  for (const name of owed_in_code) {
    if (!law_owed_notice_kinds.has(name)) {
      fail(`The code names owed notice kind ${name}, and the law does not.`);
    }
  }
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
  const piece_text = readFileSync(PIECES_PATH, "utf8");
  for (const id of deferrals) {
    if (!/^EX-R/.test(id) || spec.has(id)) continue;
    // A deferral that is not a Spec Exact id passes only when the piece names
    // it word for word and its base row is a Spec Exact id. No id is named here.
    const base_row = /^EX-R\d+[a-z]?/.exec(id)?.[0] ?? "";
    // Word for word means the whole id: a longer id that only starts with it
    // (EX-R3_pass_on inside EX-R3_pass_on_half) is a different name.
    const named_word_for_word_in_the_piece = new RegExp(
      `(?<![A-Za-z0-9_])${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`,
    ).test(piece_text);
    if (!spec.has(base_row) || !named_word_for_word_in_the_piece) {
      fail(
        `Deferral names ${id}, which is not a Spec Exact id, nor a half named word for word in implementation_pieces.md whose base row is a Spec Exact id.`,
      );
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
assert_every_ready_row_is_called_by_the_suite();
assert_the_codes_names_equal_the_laws({
  author_table_kinds: change_kinds_the_author_table_allows(),
  hearer_map_kinds: change_kinds_the_hearer_map_names(),
  reason_kinds: [...LOCKED_WRITE_REASON_KINDS],
  owed_notice_kinds: owed_notice_kinds_the_code_names(),
});
assert_no_zod_in_product();
console.log(
  `Registrar structure and manifest checks passed: ${READY_EXACT_IDS.length} ready Exact ids, every other Spec id deferred with its piece, four store doors present.`,
);
