import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import type { RecordingSettingsInTheCopy } from "../dev_log_runtime/watch_a_program_entry";

const WORKBENCH_PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export type WrappingTheEntryOptions = {
  consumer_root_absolute: string;
  entry_relative_path: string;
  component_name: string;
  settings: RecordingSettingsInTheCopy;
  build_id: string;
  place_count: number;
  /**
   * The story door file named by the consumer's workbench.toml, relative to the
   * consumer root; empty text means the program has no story door.
   */
  story_door_file: string;
};

/**
 * The product fault one gate row switches on, and then off again: the story
 * door adapter is passed through the product-export wrap (`watch_an_exported_value`)
 * instead of being exported as the adapter itself. Only a gate row calls this.
 */
export type StoryDoorFaultForOneGateRow = "none" | "wrap_the_story_door_as_a_product_export";

let story_door_fault_for_one_gate_row: StoryDoorFaultForOneGateRow = "none";

export function switch_the_story_door_fault_for_one_gate_row(
  fault: StoryDoorFaultForOneGateRow,
): void {
  story_door_fault_for_one_gate_row = fault;
}

function import_specifier_for_runtime_file(
  runtime_file_without_extension: string,
  from_relative_path: string,
  consumer_root_absolute: string,
): string {
  const from_dir = path.dirname(path.join(consumer_root_absolute, from_relative_path));
  const target = path.join(
    WORKBENCH_PACKAGE_ROOT,
    "dev_log_machinery/dev_log_runtime",
    runtime_file_without_extension,
  );
  let rel = path.relative(from_dir, target).split(path.sep).join("/");
  if (!rel.startsWith(".")) {
    rel = `./${rel}`;
  }
  return rel;
}

function import_specifier_for_the_place_table(from_relative_path: string): string {
  const from_dir = path.dirname(from_relative_path);
  let rel = path.posix.relative(from_dir.split(path.sep).join("/") || ".", "workbench_generated_place_table");
  if (!rel.startsWith(".")) {
    rel = `./${rel}`;
  }
  return rel;
}

function import_specifier_for_the_code_record(from_relative_path: string): string {
  const from_dir = path.dirname(from_relative_path);
  let rel = path.posix.relative(from_dir.split(path.sep).join("/") || ".", "workbench_generated_code_record");
  if (!rel.startsWith(".")) {
    rel = `./${rel}`;
  }
  return rel;
}

/**
 * The relative specifier from the entry file's folder to the story door file in the
 * consumer, without the `.ts` extension, so the copy's entry imports the copy's door.
 */
function import_specifier_for_the_story_door(options: WrappingTheEntryOptions): string {
  const door_absolute = path.resolve(options.consumer_root_absolute, options.story_door_file);
  const entry_dir = path.dirname(
    path.join(options.consumer_root_absolute, options.entry_relative_path),
  );
  let rel = path.relative(entry_dir, door_absolute).split(path.sep).join("/").replace(/\.ts$/, "");
  if (!rel.startsWith(".")) {
    rel = `./${rel}`;
  }
  return rel;
}

function settings_literal(settings: RecordingSettingsInTheCopy): string {
  const fields: Array<[string, unknown]> = [
    ["whether_all_moment_kinds_are_recorded", settings.whether_all_moment_kinds_are_recorded],
    ["maximum_moment_lines_per_watched_call", settings.maximum_moment_lines_per_watched_call],
    ["maximum_loop_iterations_logged_per_loop", settings.maximum_loop_iterations_logged_per_loop],
    ["maximum_unsent_bytes_held_by_one_program", settings.maximum_unsent_bytes_held_by_one_program],
    ["known_secret_field_names_for_redaction", settings.known_secret_field_names_for_redaction],
    ["names_that_are_not_secrets", settings.names_that_are_not_secrets],
    ["paths_never_watched", settings.paths_never_watched],
    ["alarm_trigger_words", settings.alarm_trigger_words ?? ""],
  ];
  return `{ ${fields.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(", ")} }`;
}

function import_clause_for_a_named_export(name: string, specifier: string): string {
  return `import { ${name} as ${name}_before_watching } from ${JSON.stringify(specifier)};\n`;
}

/**
 * Wraps what the entry file exports, in the copy only.
 *
 * - The default export goes through `watch_a_program_entry`: a fetch handler (or an object with
 *   one) opens the recording for each request; a class is wrapped for the recording door.
 * - Every named export goes through `watch_an_exported_value`: a class is wrapped for the door,
 *   and anything else is returned unchanged.
 * - It reads `main` from `wrangler.toml` (the caller hands the entry path), and when
 *   `workbench.toml` names a story door file, it adds to the entry copy an adapter export
 *   named `RegistrarStoryEntrypoint` that extends the door's class and restores the recording
 *   from the wire the workbench sends; the door is never passed through the product-export wrap.
 * - It writes the settings of the active profile as one literal object, hands the copy its
 *   place table and build id, and hands the two limits (`maximum_loop_iterations_logged_per_loop`
 *   and `maximum_moment_lines_per_watched_call`) down to `keep_within_the_limits`.
 */
export function wrap_what_the_entry_file_exports(
  marked_entry_text: string,
  options: WrappingTheEntryOptions,
): string {
  const source_file = ts.createSourceFile(
    options.entry_relative_path,
    marked_entry_text,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  const settings_text = settings_literal(options.settings);
  const statements: string[] = [];
  const extra_imports: string[] = [];
  let needs_watch_a_program_entry = false;
  let needs_watch_an_exported_value = false;

  for (const statement of source_file.statements) {
    const printed = statement.getText(source_file);

    if (ts.isExportAssignment(statement)) {
      needs_watch_a_program_entry = true;
      statements.push(
        `export default watch_a_program_entry(${statement.expression.getText(source_file)}, ${settings_text});`,
      );
      continue;
    }

    if (
      ts.isFunctionDeclaration(statement) &&
      statement.body !== undefined &&
      (statement.modifiers ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)
    ) {
      needs_watch_a_program_entry = true;
      const asAnExpression = ts.factory.createFunctionExpression(
        (statement.modifiers ?? []).filter(
          (modifier) =>
            modifier.kind !== ts.SyntaxKind.ExportKeyword &&
            modifier.kind !== ts.SyntaxKind.DefaultKeyword,
        ) as ts.Modifier[],
        statement.asteriskToken,
        statement.name,
        statement.typeParameters,
        statement.parameters,
        statement.type,
        statement.body,
      );
      const printed = ts.createPrinter().printNode(ts.EmitHint.Expression, asAnExpression, source_file);
      statements.push(`export default watch_a_program_entry(${printed}, ${settings_text});`);
      continue;
    }

    if (ts.isClassDeclaration(statement) && statement.name) {
      const is_default = (statement.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
      const is_exported = (statement.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!is_exported && !is_default) {
        statements.push(printed);
        continue;
      }
      needs_watch_an_exported_value = true;
      const name = statement.name.text;
      const without_export = ts.factory.updateClassDeclaration(
        statement,
        (statement.modifiers ?? []).filter(
          (m) => m.kind !== ts.SyntaxKind.ExportKeyword && m.kind !== ts.SyntaxKind.DefaultKeyword,
        ),
        ts.factory.createIdentifier(`${name}_before_watching`),
        statement.typeParameters,
        statement.heritageClauses,
        statement.members,
      );
      const printer = ts.createPrinter();
      statements.push(printer.printNode(ts.EmitHint.Unspecified, without_export, source_file));
      if (is_default) {
        statements.push(
          `export default watch_an_exported_value(${name}_before_watching, ${settings_text});`,
        );
      } else {
        statements.push(
          `export const ${name} = watch_an_exported_value(${name}_before_watching, ${settings_text});`,
        );
      }
      continue;
    }

    if (ts.isVariableStatement(statement)) {
      const is_exported = (statement.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!is_exported) {
        statements.push(printed);
        continue;
      }
      needs_watch_an_exported_value = true;
      const declarations = statement.declarationList.declarations.map((declaration) => {
        if (!declaration.initializer || !ts.isIdentifier(declaration.name)) {
          return declaration.getText(source_file);
        }
        return `${declaration.name.text} = watch_an_exported_value(${declaration.initializer.getText(source_file)}, ${settings_text})`;
      });
      statements.push(
        `export ${(statement.declarationList.flags & ts.NodeFlags.Const) !== 0 ? "const" : "let"} ${declarations.join(", ")};`,
      );
      continue;
    }

    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause) && !statement.isTypeOnly) {
      const module_specifier =
        statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : undefined;
      needs_watch_an_exported_value = true;
      for (const element of statement.exportClause.elements) {
        const exported_name = element.name.text;
        const local_name = element.propertyName?.text ?? exported_name;
        if (module_specifier) {
          extra_imports.push(import_clause_for_a_named_export(local_name, module_specifier));
        }
        const source = module_specifier ? `${local_name}_before_watching` : local_name;
        if (!module_specifier) {
          extra_imports.push(`const ${local_name}_before_watching = ${local_name};\n`);
        }
        statements.push(
          `export const ${exported_name} = watch_an_exported_value(${source}, ${settings_text});`,
        );
      }
      continue;
    }

    statements.push(printed);
  }

  /*
   * The story door (low_level_spec.md line 623): when workbench.toml names one, the entry
   * copy gets an export of the adapter that extends the door's RegistrarStoryEntrypoint. The
   * adapter restores the recording from the wire the workbench sends, runs the story inside
   * it, and drains. The door is never passed through the product-export wrap; a missing door
   * file fails the build naming it.
   */
  if (options.story_door_file !== "") {
    const door_absolute = path.resolve(options.consumer_root_absolute, options.story_door_file);
    if (!fs.existsSync(door_absolute)) {
      throw new Error(
        `The story door file "${options.story_door_file}" named in workbench.toml does not exist under ${options.consumer_root_absolute}.`,
      );
    }
    extra_imports.push(
      `import { RegistrarStoryEntrypoint as RegistrarStoryEntrypoint_from_the_story_door } from ${JSON.stringify(import_specifier_for_the_story_door(options))};\n`,
    );
    extra_imports.push(
      `import { run_entered_program_with_the_recording_from_the_door } from "${import_specifier_for_runtime_file("recording_door", options.entry_relative_path, options.consumer_root_absolute)}";\n`,
    );
    const adapter_body = [
      "  async run_story(args: { story_id: string; recording_door_wire?: string }): Promise<unknown> {",
      "    return run_entered_program_with_the_recording_from_the_door(",
      "      args.recording_door_wire,",
      "      {",
      "        env: this.env,",
      "        wait_until: this.ctx.waitUntil.bind(this.ctx),",
      `        known_secret_field_names_for_redaction: ${JSON.stringify(options.settings.known_secret_field_names_for_redaction)},`,
      `        names_that_are_not_secrets: ${JSON.stringify(options.settings.names_that_are_not_secrets)},`,
      `        maximum_unsent_bytes_held_by_one_program: ${JSON.stringify(options.settings.maximum_unsent_bytes_held_by_one_program)},`,
      "      },",
      "      () => super.run_story(args),",
      "    );",
      "  }",
    ].join("\n");
    if (story_door_fault_for_one_gate_row === "wrap_the_story_door_as_a_product_export") {
      needs_watch_an_exported_value = true;
      statements.push(
        `class RegistrarStoryEntrypoint_before_watching extends RegistrarStoryEntrypoint_from_the_story_door {\n${adapter_body}\n}`,
        `export const RegistrarStoryEntrypoint = watch_an_exported_value(RegistrarStoryEntrypoint_before_watching, ${settings_text});`,
      );
    } else {
      statements.push(
        `export class RegistrarStoryEntrypoint extends RegistrarStoryEntrypoint_from_the_story_door {\n${adapter_body}\n}`,
      );
    }
  }

  const runtime_import_lines: string[] = [];
  if (needs_watch_a_program_entry || needs_watch_an_exported_value) {
    const names = [
      ...(needs_watch_a_program_entry ? ["watch_a_program_entry"] : []),
      ...(needs_watch_an_exported_value ? ["watch_an_exported_value"] : []),
    ];
    runtime_import_lines.push(
      `import { ${names.join(", ")} } from "${import_specifier_for_runtime_file("watch_a_program_entry", options.entry_relative_path, options.consumer_root_absolute)}";\n`,
    );
  }
  runtime_import_lines.push(
    `import { remember_the_places_and_build_of_this_program } from "${import_specifier_for_runtime_file("make_one_line", options.entry_relative_path, options.consumer_root_absolute)}";\n`,
  );
  runtime_import_lines.push(
    `import { remember_the_limits_of_this_program } from "${import_specifier_for_runtime_file("keep_within_the_limits", options.entry_relative_path, options.consumer_root_absolute)}";\n`,
  );
  runtime_import_lines.push(
    `import { remember_the_code_record_of_this_program } from "${import_specifier_for_runtime_file("keep_the_code_record_of_this_program", options.entry_relative_path, options.consumer_root_absolute)}";\n`,
  );
  runtime_import_lines.push(
    `import { THE_BUILD_ID, THE_PART_OF_THIS_BUILD, THE_PLACES_OF_THIS_BUILD } from ${JSON.stringify(import_specifier_for_the_place_table(options.entry_relative_path))};\n`,
  );
  runtime_import_lines.push(
    `import { THE_CODE_RECORD_OF_THIS_BUILD } from ${JSON.stringify(import_specifier_for_the_code_record(options.entry_relative_path))};\n`,
  );
  runtime_import_lines.push(
    `remember_the_places_and_build_of_this_program(THE_PLACES_OF_THIS_BUILD, THE_BUILD_ID, THE_PART_OF_THIS_BUILD);\n` +
      `remember_the_code_record_of_this_program(THE_CODE_RECORD_OF_THIS_BUILD);\n` +
      `remember_the_limits_of_this_program({ maximum_loop_iterations_logged_per_loop: ${JSON.stringify(options.settings.maximum_loop_iterations_logged_per_loop)}, maximum_moment_lines_per_watched_call: ${JSON.stringify(options.settings.maximum_moment_lines_per_watched_call)}, maximum_unsent_bytes_held_by_one_program: ${JSON.stringify(options.settings.maximum_unsent_bytes_held_by_one_program)} });\n`,
  );

  return `${runtime_import_lines.join("")}${extra_imports.join("")}${statements.join("\n")}\n`;
}
