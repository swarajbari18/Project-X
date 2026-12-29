import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

import {
  list_every_typescript_file_under_the_consumer_root_without_following_links,
  NAME_OF_THE_LOGGED_COPY_FOLDER,
  type ResolvedWatchPlan,
} from "./resolve_watched_source_paths_from_globs";

export const DEFAULT_INSTRUMENTED_OUTPUT_DIR = NAME_OF_THE_LOGGED_COPY_FOLDER;

/**
 * Writes the logged copy of the consumer's sources.
 *
 * - Every `.ts` file under the consumer root is present once in the copy: transformed text for
 *   paths in the watch plan, the original text for the others. The walk skips `node_modules`,
 *   `.wrangler` and the output folder itself, so the copy never holds a copy of itself.
 * - The copy is one folder deeper than the originals, so every relative import that points
 *   outside the consumer root is rewritten to reach the same file from where the copy sits.
 *   That covers the logging-hook import the injector adds. The new path is worked out from the
 *   copy's own folder, never from the original file's folder.
 * - A file in the copy whose original no longer exists is removed (empty folders with it).
 * - Original sources are never written.
 */
export function write_instrumented_source_tree(
  plan: ResolvedWatchPlan,
  transformedByRelativePath: Map<string, string>,
  generatedFiles: Map<string, string> = new Map(),
  outputDirName = DEFAULT_INSTRUMENTED_OUTPUT_DIR,
): string {
  const consumerRoot = plan.consumer_root_absolute;
  const outputRoot = path.join(consumerRoot, outputDirName);
  fs.mkdirSync(outputRoot, { recursive: true });

  const originalRelativePaths = list_every_typescript_file_under_the_consumer_root_without_following_links(
    consumerRoot,
    outputDirName,
  );
  const walked = new Set(originalRelativePaths);
  for (const planned of plan.relative_ts_paths_sorted) {
    if (!walked.has(planned)) {
      throw new Error(
        `The watch plan lists ${planned}, but the walk of ${consumerRoot} did not find that file, so it would be missing from the logged copy.`,
      );
    }
  }
  const relativePathsKept = new Set<string>();
  for (const rel of originalRelativePaths) {
    const dest = path.join(outputRoot, rel);
    const textInOriginalFrame =
      transformedByRelativePath.get(rel) ??
      fs.readFileSync(path.join(consumerRoot, rel), "utf8");
    const textForCopy = rewrite_every_relative_import_that_reaches_outside_the_consumer_root(
      textInOriginalFrame,
      path.dirname(path.join(consumerRoot, rel)),
      path.dirname(dest),
      consumerRoot,
      outputRoot,
    );
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    // Writing identical text again would only wake the file watchers for nothing.
    if (!fs.existsSync(dest) || fs.readFileSync(dest, "utf8") !== textForCopy) {
      fs.writeFileSync(dest, textForCopy, "utf8");
    }
    relativePathsKept.add(rel);
  }
  remove_files_and_empty_folders_in_the_copy_that_have_no_original(
    outputRoot,
    relativePathsKept,
  );
  // Generated modules (the place table) have no original to be walked; they are written after
  // the cleanup, which would otherwise remove them as files with no original.
  for (const [relative_path, text] of generatedFiles) {
    const destination = path.join(outputRoot, relative_path);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (!fs.existsSync(destination) || fs.readFileSync(destination, "utf8") !== text) {
      fs.writeFileSync(destination, text, "utf8");
    }
  }
  return outputRoot;
}

function remove_files_and_empty_folders_in_the_copy_that_have_no_original(
  outputRoot: string,
  relativePathsKept: Set<string>,
): void {
  const walk = (dir: string): boolean => {
    let whetherFolderStillHoldsSomething = false;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (walk(full)) {
          whetherFolderStillHoldsSomething = true;
        } else {
          fs.rmdirSync(full);
        }
      } else {
        const rel = path.relative(outputRoot, full).split(path.sep).join("/");
        if (relativePathsKept.has(rel)) {
          whetherFolderStillHoldsSomething = true;
        } else {
          fs.unlinkSync(full);
        }
      }
    }
    return whetherFolderStillHoldsSomething;
  };
  walk(outputRoot);
}

function whether_path_is_inside_folder(folder: string, target: string): boolean {
  const relative = path.relative(folder, target);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function whether_written_path_is_relative(written: string): boolean {
  return written === "." || written === ".." || written.startsWith("./") || written.startsWith("../");
}

/** The path a relative import must be written as, when the file that holds it sits in the copy. */
function written_path_that_reaches_the_same_file_from_the_copy(
  written: string,
  folderOfOriginalFile: string,
  folderOfCopiedFile: string,
  consumerRoot: string,
  outputRoot: string,
): string {
  const targetSeenFromOriginal = path.resolve(folderOfOriginalFile, written);
  const targetSeenFromCopy = whether_path_is_inside_folder(consumerRoot, targetSeenFromOriginal)
    ? path.join(outputRoot, path.relative(consumerRoot, targetSeenFromOriginal))
    : targetSeenFromOriginal;
  if (path.resolve(folderOfCopiedFile, written) === targetSeenFromCopy) {
    return written;
  }
  let rewritten = path.relative(folderOfCopiedFile, targetSeenFromCopy).split(path.sep).join("/");
  if (!rewritten.startsWith(".")) {
    rewritten = `./${rewritten}`;
  }
  return written.endsWith("/") ? `${rewritten}/` : rewritten;
}

/**
 * Finds every module path written as a string in an import, an `export ... from`, a dynamic
 * `import("...")` with a string, `import x = require("...")`, a `require("...")` call, and an
 * `import("...")` type. Replaces only the text inside the quotes.
 */
function rewrite_every_relative_import_that_reaches_outside_the_consumer_root(
  text: string,
  folderOfOriginalFile: string,
  folderOfCopiedFile: string,
  consumerRoot: string,
  outputRoot: string,
): string {
  const sourceFile = ts.createSourceFile(
    "file_being_copied.ts",
    text,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  const literalsToCheck: ts.StringLiteralLike[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      literalsToCheck.push(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      literalsToCheck.push(node.moduleReference.expression);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length >= 1 &&
      ts.isStringLiteralLike(node.arguments[0]!) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      literalsToCheck.push(node.arguments[0] as ts.StringLiteralLike);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      literalsToCheck.push(node.argument.literal);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  let rewritten = text;
  const inReverseOrder = [...literalsToCheck].sort(
    (a, b) => b.getStart(sourceFile) - a.getStart(sourceFile),
  );
  for (const literal of inReverseOrder) {
    const written = literal.text;
    if (!whether_written_path_is_relative(written)) {
      continue;
    }
    const replacement = written_path_that_reaches_the_same_file_from_the_copy(
      written,
      folderOfOriginalFile,
      folderOfCopiedFile,
      consumerRoot,
      outputRoot,
    );
    if (replacement === written) {
      continue;
    }
    const insideQuotesStart = literal.getStart(sourceFile) + 1;
    const insideQuotesEnd = literal.getEnd() - 1;
    rewritten =
      rewritten.slice(0, insideQuotesStart) + replacement + rewritten.slice(insideQuotesEnd);
  }
  return rewritten;
}
