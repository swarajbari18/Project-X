/**
 * Independent import reader for the live check. It finds relative import paths by
 * plain text patterns (not by the TypeScript compiler the writer uses), so a mistake
 * in the writer's reader cannot hide itself from this check.
 */
import fs from "node:fs";
import path from "node:path";

export type RelativeImportFound = {
  file_that_holds_the_import_absolute: string;
  written_path: string;
  file_it_reaches_absolute: string | null;
};

const PATTERNS_THAT_NAME_A_RELATIVE_PATH: RegExp[] = [
  /\bfrom\s*["'](\.{1,2}(?:\/[^"']*)?)["']/g,
  /\bimport\s*["'](\.{1,2}(?:\/[^"']*)?)["']/g,
  /\bimport\s*\(\s*["'](\.{1,2}(?:\/[^"']*)?)["']\s*\)/g,
  /\brequire\s*\(\s*["'](\.{1,2}(?:\/[^"']*)?)["']\s*\)/g,
];

export function list_every_typescript_file_under(
  root: string,
  folder_names_to_skip: string[],
): string[] {
  const found: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!folder_names_to_skip.includes(entry.name)) {
          stack.push(full);
        }
      } else if (entry.isFile() && entry.name.endsWith(".ts")) {
        found.push(full);
      }
    }
  }
  return found.sort();
}

export function find_the_typescript_file_a_written_path_reaches(
  folder_of_the_importing_file: string,
  written_path: string,
): string | null {
  const base = path.resolve(folder_of_the_importing_file, written_path);
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.d.ts`,
    path.join(base, "index.ts"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

export function find_every_relative_import_in_one_file(
  file_absolute: string,
): RelativeImportFound[] {
  const text = fs.readFileSync(file_absolute, "utf8");
  const found: RelativeImportFound[] = [];
  const folder = path.dirname(file_absolute);
  for (const pattern of PATTERNS_THAT_NAME_A_RELATIVE_PATH) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const written_path = match[1]!;
      found.push({
        file_that_holds_the_import_absolute: file_absolute,
        written_path,
        file_it_reaches_absolute: find_the_typescript_file_a_written_path_reaches(
          folder,
          written_path,
        ),
      });
    }
  }
  return found;
}

export function whether_a_path_is_inside_a_folder(
  folder_absolute: string,
  path_absolute: string,
): boolean {
  const relative = path.relative(folder_absolute, path_absolute);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

/**
 * Every relative import in every file of the logged copy must reach a real file.
 * A file inside the consumer must be reached as its copy, never as the original.
 * Returns plain-words problems; an empty list means every import leads where it should.
 */
export function list_problems_with_where_imports_lead_from_the_logged_copy(
  consumer_root_absolute: string,
  output_folder_name: string,
): string[] {
  const output_root = path.join(consumer_root_absolute, output_folder_name);
  const problems: string[] = [];
  let imports_checked = 0;
  for (const file of list_every_typescript_file_under(output_root, [])) {
    for (const found of find_every_relative_import_in_one_file(file)) {
      imports_checked += 1;
      const where_it_is = path.relative(consumer_root_absolute, file);
      if (!found.file_it_reaches_absolute) {
        problems.push(
          `${where_it_is} imports "${found.written_path}" but no file exists there.`,
        );
        continue;
      }
      const reached = found.file_it_reaches_absolute;
      if (
        whether_a_path_is_inside_a_folder(consumer_root_absolute, reached) &&
        !whether_a_path_is_inside_a_folder(output_root, reached)
      ) {
        problems.push(
          `${where_it_is} imports "${found.written_path}" and reaches the original ${path.relative(consumer_root_absolute, reached)} instead of its logged copy.`,
        );
      }
    }
  }
  if (imports_checked === 0) {
    problems.push(
      `No relative import was found anywhere in ${output_root}; the check had nothing to look at.`,
    );
  }
  return problems;
}
