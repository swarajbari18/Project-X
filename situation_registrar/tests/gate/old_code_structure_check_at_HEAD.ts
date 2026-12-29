/**
 * The structure and import check before the internal-import refusal was added,
 * kept as a test fixture: it checks the top folders, the named door files, the
 * stitcher rule and the law tables, but it does not refuse a module outside a
 * folder importing another folder's internal file. It is the old checker the
 * law names as a broken version for EX-R31 and EX-R32. It is test code; no
 * product file imports it.
 */
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import {
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";

const STRUCTURE_DOOR_BY_FOLDER: Record<string, string | null> = {
  write_checks: "run_write_checks.ts",
  situation_save: "run_situation_save.ts",
  save_path_freshness: "run_save_path_freshness.ts",
  notice_delivery: "run_deliver_pending_notices.ts",
  situation_store: "situation_store_sqlite.ts",
  person_file_store: "person_file_store_sqlite.ts",
  address_entry_store: "address_entry_store_sqlite.ts",
  business_register_store: "business_register_store_sqlite.ts",
  shapes: "shapes_door.ts",
  review_evidence: "product_review_recorder.ts",
  stop_switches: "the_two_stop_switches.ts",
  neighbour_stand_ins: null,
};

const PRODUCT_TOP_FOLDERS = Object.keys(STRUCTURE_DOOR_BY_FOLDER).sort();

const NON_PRODUCT_TOP_FOLDERS = new Set([
  "tests",
  "scripts",
  "packaging",
  "node_modules",
]);

const SAVE_CHAIN_DOORS = new Set([
  "write_checks/run_write_checks.ts",
  "situation_save/run_situation_save.ts",
  "save_path_freshness/run_save_path_freshness.ts",
  "notice_delivery/run_deliver_pending_notices.ts",
]);

function fail(message: string): never {
  throw new Error(message);
}

function strip_comments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

type ProductModuleSource = {
  relative_path: string;
  source: string;
};

function collect_ts_files_recursively(
  root: string,
  relative_directory: string,
  into: ProductModuleSource[],
): void {
  for (const entry of readdirSync(join(root, relative_directory), {
    withFileTypes: true,
  })) {
    const relative_path = `${relative_directory}/${entry.name}`;
    if (entry.isDirectory()) {
      collect_ts_files_recursively(root, relative_path, into);
      continue;
    }
    if (entry.name.endsWith(".ts")) {
      into.push({
        relative_path,
        source: readFileSync(join(root, relative_path), "utf8"),
      });
    }
  }
}

function product_modules_for_import_check(
  root: string,
): ProductModuleSource[] {
  const modules: ProductModuleSource[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile()) {
      if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
        modules.push({
          relative_path: entry.name,
          source: readFileSync(join(root, entry.name), "utf8"),
        });
      }
      continue;
    }
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".")) continue;
    if (entry.name === "packaging") {
      for (const file of readdirSync(join(root, entry.name))) {
        if (file.endsWith(".ts")) {
          modules.push({
            relative_path: `${entry.name}/${file}`,
            source: readFileSync(join(root, entry.name, file), "utf8"),
          });
        }
      }
      continue;
    }
    if (NON_PRODUCT_TOP_FOLDERS.has(entry.name)) continue;
    if (PRODUCT_TOP_FOLDERS.includes(entry.name)) {
      collect_ts_files_recursively(root, entry.name, modules);
    }
  }
  return modules;
}

function import_specifiers_of(source: string): string[] {
  const cleaned = strip_comments(source);
  const specifiers = new Set<string>();
  const patterns = [
    /(?:import|export)\s+(?:type\s+)?[^'"]*?\sfrom\s+["']([^"']+)["']/g,
    /(?:^|\n)\s*import\s+["']([^"']+)["']/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of cleaned.matchAll(pattern)) {
      specifiers.add(match[1]!);
    }
  }
  return [...specifiers];
}

function resolve_an_import(
  root: string,
  importer_relative_path: string,
  specifier: string,
): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(
    dirname(join(root, importer_relative_path)),
    specifier,
  );
  if (existsSync(base) && statSync(base).isFile()) return base;
  if (existsSync(`${base}.ts`)) return `${base}.ts`;
  if (existsSync(join(base, "index.ts"))) return join(base, "index.ts");
  return `${base}.ts`;
}

function relative_inside_root(
  root: string,
  target: string,
): string | null {
  const rel = relative(resolve(root), resolve(target));
  if (rel.length === 0 || rel.startsWith("..") || isAbsolute(rel)) {
    return null;
  }
  return rel.split("\\").join("/");
}

export function run_the_structure_and_import_check_without_the_internal_import_refusal(
  root: string,
): void {
  const directories = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter(
      (name) =>
        !name.startsWith(".") && !NON_PRODUCT_TOP_FOLDERS.has(name),
    )
    .sort();
  const expected = [...PRODUCT_TOP_FOLDERS].sort();
  for (const folder of directories) {
    if (!expected.includes(folder)) {
      fail(
        `The top folders must be exactly the law's list; found an extra top folder: ${folder}.`,
      );
    }
  }
  for (const folder of expected) {
    if (!directories.includes(folder)) {
      fail(
        `The top folders must include ${folder}; it is missing from the component.`,
      );
    }
  }

  for (const [folder, door] of Object.entries(STRUCTURE_DOOR_BY_FOLDER)) {
    if (door === null) continue;
    const door_path = join(root, folder, door);
    if (!existsSync(door_path) || !statSync(door_path).isFile()) {
      fail(
        `The ${folder} folder must have its named door ${door} (R102); ${folder}/${door} is missing.`,
      );
    }
  }

  for (const module of product_modules_for_import_check(root)) {
    const importer_parts = module.relative_path.split("/");
    const importer_folder =
      importer_parts.length > 1 ? importer_parts[0]! : null;
    let save_chain_doors_imported = 0;
    for (const specifier of import_specifiers_of(module.source)) {
      const resolved = resolve_an_import(
        root,
        module.relative_path,
        specifier,
      );
      if (resolved === null) continue;
      const target_relative = relative_inside_root(root, resolved);
      if (target_relative === null) continue;
      const target_parts = target_relative.split("/");
      if (target_parts.length < 2) continue;
      const target_folder = target_parts[0]!;
      const target_file = target_parts.slice(1).join("/");
      if (!(target_folder in STRUCTURE_DOOR_BY_FOLDER)) continue;
      if (target_folder === importer_folder) continue;
      const door = STRUCTURE_DOOR_BY_FOLDER[target_folder] ?? null;
      if (door === null) {
        fail(
          `The ${target_folder} folder has no named door; its programs are bound, never imported: ${module.relative_path} imports ${specifier}.`,
        );
      }
      // The old checker lacked the refusal of an internal-file import here;
      // it let target_file differ from the named door through.
      if (SAVE_CHAIN_DOORS.has(`${target_folder}/${target_file}`)) {
        save_chain_doors_imported += 1;
      }
    }
    const is_the_outer_write_door =
      module.relative_path === "accept_situation_write.ts";
    const is_the_composition_root =
      module.relative_path ===
      "packaging/wire_situation_doors_for_running_consumer.ts";
    if (
      save_chain_doors_imported >= 2 &&
      !is_the_outer_write_door &&
      !is_the_composition_root
    ) {
      if (
        importer_folder === null ||
        ![
          "write_checks",
          "situation_save",
          "save_path_freshness",
          "notice_delivery",
        ].includes(importer_folder)
      ) {
        fail(
          `Callers must not stitch two folder doors themselves: ${module.relative_path} imports ${save_chain_doors_imported} save-chain folder doors (R32); only accept_situation_write chains them and only the composition root wires them.`,
        );
      }
    }
  }
}
