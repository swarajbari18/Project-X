/**
 * R96 / EX-R96: no test switch in product code.
 *
 * Searches every product module (top-level .ts files and the product folders,
 * never tests/, scripts/, node_modules, dot folders or the workbench) for the
 * test switches the old in-memory situation store carried:
 *   - seed helpers (`seed_version_row`, `seed_wait_row`, `seed_*`);
 *   - `set_tip`;
 *   - `fail_next_*` (`fail_next_pending_notice_insert`, ...);
 *   - fixed counters (`person_file_write_count`, `notice_deliver_count`,
 *     `ai_invoke_count`, `situation_save_call_count`, `saved_version_count`,
 *     `record_notice_deliver_attempt`, arrow counters returning a fixed 0);
 *   - the other old test-only hooks (`mark_unavailable`, staged-row reads,
 *     `abandon_without_commit`, save-step recording, hearer fail-next/wait
 *     controls and counters, the in-memory hearer/alarm doubles).
 *
 * Run: `npx tsx situation_registrar/scripts/run_the_no_test_switch_search.ts`
 * Exits 0 with the count of searched product files when clean; exits 1 and
 * lists file, line, category and text for every finding otherwise.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Product top folders from the Spec's Structure table (plus packaging). */
const PRODUCT_FOLDERS = [
  "write_checks",
  "situation_save",
  "save_path_freshness",
  "notice_delivery",
  "situation_store",
  "person_file_store",
  "address_entry_store",
  "business_register_store",
  "shapes",
  "review_evidence",
  "stop_switches",
  "neighbour_stand_ins",
  "packaging",
];

const NOT_PRODUCT = new Set(["tests", "scripts", "node_modules"]);

export type TestSwitchFinding = {
  file: string;
  line: number;
  category: string;
  match: string;
  text: string;
};

export const TEST_SWITCH_PATTERNS: readonly {
  category: string;
  pattern: RegExp;
}[] = [
  { category: "seed", pattern: /\bseed_[A-Za-z0-9_]+\b/g },
  { category: "tip set", pattern: /\bset_tip\b/g },
  { category: "fail next", pattern: /\bfail_next[A-Za-z0-9_]*\b/g },
  {
    category: "fixed counter",
    pattern:
      /\b(?:situation_save_call_count|saved_version_count|person_file_write_count|register_write_count|notice_deliver_count|record_notice_deliver_attempt|ai_invoke_count|writer_hearer_invoke_count|write_attempt_count|hearer_invoke_count)\b/g,
  },
  {
    category: "fixed counter",
    pattern: /\b[A-Za-z0-9_]*_count\s*:\s*\(\)\s*=>\s*0\b/g,
  },
  {
    category: "test hook",
    pattern:
      /\b(?:save_steps_recorded|clear_save_steps_recorded|mark_unavailable|mark_available|read_staged_pending_count|read_staged_version_numbers|abandon_without_commit|fail_next_pending_notice_insert|fail_hearer_next|fail_hearer_always|clear_hearer_failures|next_apply_fails|wait_due_times_set_count|armed_situation_ids|invoke_count_for|apply_count_for|effect_count_for|total_invoke_count|payloads_for|conversation_manager_invoke_count_for|conversation_manager_payloads_for|direct_intake_to_worker_call_count|record_direct_intake_to_worker_call|create_in_memory_hearer_door_registry|create_in_memory_delivery_retry_alarm_door)\b/g,
  },
];

/** Every product source file under root (never tests, scripts or dot folders). */
export function product_source_files(root: string): string[] {
  const files: string[] = [];
  const collect = (relative_directory: string): void => {
    const full = join(root, relative_directory);
    if (!existsSync(full)) return;
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const relative_path = join(relative_directory, entry.name).split("\\").join("/");
      if (entry.isDirectory()) {
        if (NOT_PRODUCT.has(entry.name)) continue;
        collect(relative_path);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith(".ts")) {
        files.push(relative_path);
      }
    }
  };
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(entry.name);
    }
  }
  for (const folder of PRODUCT_FOLDERS) collect(folder);
  return files.sort();
}

/** Every test-switch finding in the product files under root. */
export function find_test_switches_in_product_sources(
  root: string,
): TestSwitchFinding[] {
  const findings: TestSwitchFinding[] = [];
  for (const file of product_source_files(root)) {
    const source = readFileSync(join(root, file), "utf8");
    const lines = source.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const text = lines[index]!;
      for (const { category, pattern } of TEST_SWITCH_PATTERNS) {
        pattern.lastIndex = 0;
        for (const match of text.matchAll(pattern)) {
          findings.push({
            file,
            line: index + 1,
            category,
            match: match[0],
            text: text.trim(),
          });
        }
      }
    }
  }
  return findings;
}

/** Run the search on root and throw the findings when any test switch exists. */
export function run_the_no_test_switch_search(root = COMPONENT_ROOT): number {
  const findings = find_test_switches_in_product_sources(root);
  const searched = product_source_files(root).length;
  if (findings.length > 0) {
    throw new Error(
      `Product code holds ${findings.length} test switch(es):\n${findings
        .map(
          (finding) =>
            `  ${finding.file}:${finding.line} [${finding.category}] ${finding.match} — ${finding.text}`,
        )
        .join("\n")}`,
    );
  }
  return searched;
}

function is_the_main_module(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return statSync(entry).isFile() && entry.endsWith("run_the_no_test_switch_search.ts");
  } catch {
    return false;
  }
}

if (is_the_main_module()) {
  try {
    const searched = run_the_no_test_switch_search(COMPONENT_ROOT);
    console.log(
      `No test switch in product code: ${searched} product files searched (R96).`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
