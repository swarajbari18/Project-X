import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { LIST_OF_MOMENT_KINDS, type MarkingOneSourceFile } from "../moment_kinds/list_of_moment_kinds";
import type { DevLogPlaceRow } from "../dev_log_runtime/types_for_dev_log_line_and_envelope";

const WORKBENCH_PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export type MarkingOptionsForOneFile = {
  consumer_root_absolute: string;
  component_name: string;
  /** The place table of this build, shared by every file: a place number is its index plus one. */
  places: DevLogPlaceRow[];
  /** Every watched source file's text, by relative path: the checker resolves names against them. */
  watched_source_texts?: ReadonlyMap<string, string>;
};

/**
 * The fault a gate row switches on to prove its check: the checker is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type ThisCalleeFaultForOneGateRow = "none" | "treat_this_method_as_outside_code";

let this_callee_fault_for_the_gate_row: ThisCalleeFaultForOneGateRow = "none";

export function switch_the_this_callee_fault_for_one_gate_row(fault: ThisCalleeFaultForOneGateRow): void {
  this_callee_fault_for_the_gate_row = fault;
}

/** One checker per consumer root and file set; a marking run reuses it for every file. */
type CheckerWithItsWatchedSources = {
  checker: ts.TypeChecker;
  files: Map<string, ts.SourceFile>;
  watched_file_names: Set<string>;
};
const checker_by_consumer_root = new Map<string, CheckerWithItsWatchedSources>();

/** A digest of the file set, so two different programs under one root never share a checker. */
function digest_of_the_source_texts(source_texts: ReadonlyMap<string, string>): string {
  let hash = 0xcbf29ce484222325n;
  for (const [name, text] of source_texts) {
    for (const part of [name, text]) {
      for (let index = 0; index < part.length; index += 1) {
        hash ^= BigInt(part.charCodeAt(index));
        hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
      }
    }
  }
  return hash.toString(16);
}

function checker_for(consumer_root_absolute: string, source_texts: ReadonlyMap<string, string>): CheckerWithItsWatchedSources {
  const cache_key = `${consumer_root_absolute}\u0000${digest_of_the_source_texts(source_texts)}`;
  const known = checker_by_consumer_root.get(cache_key);
  if (known) {
    return known;
  }
  const files = new Map<string, ts.SourceFile>();
  // The program's own file objects, kept by the name the program knows them by.
  let the_program: ts.Program | undefined;
  const host: ts.CompilerHost = {
    getSourceFile: (file_name) => {
      if (the_program) {
        const known = the_program.getSourceFile(file_name);
        if (known) {
          files.set(file_name, known);
          return known;
        }
      }
      const text = source_texts.get(file_name);
      if (text !== undefined) {
        const file = ts.createSourceFile(file_name, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
        files.set(file_name, file);
        return file;
      }
      // The standard library and anything else the program needs comes from disk.
      const on_disk = ts.sys.readFile(file_name);
      return on_disk === undefined
        ? undefined
        : ts.createSourceFile(file_name, on_disk, ts.ScriptTarget.ES2022, true, file_name.endsWith(".json") ? ts.ScriptKind.JSON : ts.ScriptKind.TS);
    },
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    writeFile: () => undefined,
    getCurrentDirectory: () => consumer_root_absolute,
    getDirectories: () => [],
    fileExists: (file_name) => source_texts.has(file_name) || ts.sys.fileExists(file_name),
    readFile: (file_name) => source_texts.get(file_name) ?? ts.sys.readFile(file_name),
    getCanonicalFileName: (file_name) => file_name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
  };
  const program = ts.createProgram([...source_texts.keys()], { noEmit: true, skipLibCheck: true, allowJs: false }, host);
  the_program = program;
  for (const file of program.getSourceFiles()) {
    files.set(file.fileName, file);
  }
  const made = {
    checker: program.getTypeChecker(),
    files,
    watched_file_names: new Set([...source_texts.keys()].flatMap((name) => [name, path.resolve(consumer_root_absolute, name)])),
  };
  checker_by_consumer_root.set(cache_key, made);
  return made;
}

/**
 * Whether a declaration's file is one of the watched sources. The program also pulls in files
 * from disk (the standard library, an imported helper outside the root); those are not watched.
 */
function whether_the_file_is_a_watched_source(file: ts.SourceFile, checker: ts.TypeChecker): boolean {
  if (!file.fileName.endsWith(".ts") || file.fileName.endsWith(".d.ts")) {
    return false;
  }
  for (const made of checker_by_consumer_root.values()) {
    if (made.checker === checker) {
      return made.watched_file_names.has(file.fileName) || made.watched_file_names.has(path.resolve(file.fileName));
    }
  }
  return false;
}

/** The markers of the kinds, in the order of the list. Each kind marks its own syntax. */
const MARKERS_IN_LIST_ORDER = LIST_OF_MOMENT_KINDS.map((entry) => entry.mark_this_kind_in_source);

/**
 * The path the marked file reaches a runtime file by, written the way the original file would
 * reach it. The logged copy writer rewrites every relative import that leaves the consumer root,
 * these included; this function never decides the path the copy uses.
 */
function import_specifier_for_runtime_file(
  runtime_file_without_extension: string,
  relative_path: string,
  consumer_root_absolute: string,
): string {
  const from_dir = path.dirname(path.join(consumer_root_absolute, relative_path));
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

function line_of(source_file: ts.SourceFile, node: ts.Node): string {
  return String(source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1);
}

/**
 * One pass that asks each kind to mark its own syntax, in the order of `list_of_moment_kinds.ts`.
 * A kind marks only what its folder owns; the step owns the walk and the place table.
 *
 * A call whose target cannot be resolved counts as outside code. A function's body is marked
 * after the calls inside it, so the wrapper a kind writes is never marked again.
 */
export function mark_every_moment_in_one_source_file(
  relative_path: string,
  source_text: string,
  options: MarkingOptionsForOneFile,
): { marked_text: string; helper_names_used: Set<string> } {
  const source_file = ts.createSourceFile(
    relative_path,
    source_text,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  const helper_names_used = new Set<string>();
  const members_to_add_beside = new Map<string, ts.Node>();
  /** A member keeps its place in the source through every update, so its span names it. */
  const key_of_a_member = (member: ts.Node): string => `${member.pos}:${member.end}`;
  const resolution =
    options.watched_source_texts && options.watched_source_texts.size > 0
      ? checker_for(options.consumer_root_absolute, options.watched_source_texts)
      : undefined;
  /** The file's node in the checker's program: exactly this file, by name or by resolved path. */
  const file_in_the_checker = resolution
    ? [...resolution.files.values()].find(
        (file) =>
          file.fileName === relative_path ||
          path.resolve(file.fileName) === path.resolve(options.consumer_root_absolute, relative_path),
      )
    : undefined;

  const marking: MarkingOneSourceFile = {
    relative_path,
    component_name: options.component_name,
    source_file,
    factory: ts.factory,
    typescript: ts,
    where_line_of: (node) => line_of(source_file, node),
    remember_place: (row) => {
      const place_number = options.places.length + 1;
      options.places.push({ place_number, ...row });
      return place_number;
    },
    import_specifier_for_runtime_file: (file) =>
      import_specifier_for_runtime_file(file, relative_path, options.consumer_root_absolute),
    helper_names_used,
    remember_a_member_to_add_beside: (outer, inner) => {
      members_to_add_beside.set(key_of_a_member(outer), inner);
    },
    read_a_member_to_add_beside: (outer) => members_to_add_beside.get(key_of_a_member(outer)),
    whether_a_callee_is_watched_code: (callee) => {
      if (resolution && file_in_the_checker) {
        // The checker is the language's own resolution: it answers watched or outside, and a
        // name it cannot resolve is outside code (the mark step's rule). No second guess.
        return whether_the_callee_resolves_to_watched_code(callee, source_file, file_in_the_checker, resolution.checker, ts) ?? false;
      }
      // No checker at all: the hand walk answers.
      return whether_the_callee_is_watched_code(callee, collect_names_of_watched_functions_in_this_file(source_file), source_file, ts);
    },
  };

  const transformer: ts.TransformerFactory<ts.SourceFile> = (context) => {
    const visit: ts.Visitor = (node) => {
      const visited = ts.visitEachChild(node, visit, context);
      for (const marker of MARKERS_IN_LIST_ORDER) {
        const replacement = marker(visited, marking);
        if (replacement !== undefined) {
          return replacement;
        }
      }
      return visited;
    };
    return (file) => ts.visitNode(file, visit) as ts.SourceFile;
  };

  const result = ts.transform(source_file, [transformer]);
  const printer = ts.createPrinter();
  let marked_text = printer.printFile(result.transformed[0]);
  result.dispose();

  const import_lines: string[] = [];
  const frame_helpers = ["run_call_inside_its_frame", "run_generator_call_inside_its_frame", "run_an_outside_call_inside_its_frame"].filter(
    (name) => helper_names_used.has(name),
  );
  if (frame_helpers.length > 0) {
    import_lines.push(
      `import { ${frame_helpers.join(", ")} } from "${marking.import_specifier_for_runtime_file("run_call_inside_its_frame")}";\n`,
    );
  }
  const startup_value_names = top_level_names_declared_by(source_file);
  if (startup_value_names.length > 0) {
    // DL38: at the end of the file, after its own statements, the file has finished loading, so
    // its top-level names hold what they will hold. One call hands them to the runtime, which
    // copies and hides them as line values are (table 1.3, DL30).
    helper_names_used.add("remember_the_startup_values_of_one_loaded_file");
    import_lines.push(
      `import { remember_the_startup_values_of_one_loaded_file } from "${marking.import_specifier_for_runtime_file("keep_the_code_record_of_this_program")}";\n`,
    );
    marked_text = `${marked_text}\nremember_the_startup_values_of_one_loaded_file(${JSON.stringify(relative_path)}, { ${startup_value_names
      .map((name) => `${name}: ${name}`)
      .join(", ")} });\n`;
  }
  marked_text = import_lines.join("") + marked_text;
  return { marked_text, helper_names_used };
}

/**
 * The names a watched file declares at its top level: `var`, `let`, `const`, `function` and
 * `class` declarations, as DL38 names them. A `var` written inside a top-level block is hoisted
 * to the file and is included; a `let` or `const` of a block is not seen outside the block and is
 * not included. A `declare` declaration is a type only and has no value to read.
 */
function top_level_names_declared_by(source_file: ts.SourceFile): string[] {
  const names: string[] = [];
  const remember = (name: string): void => {
    if (!names.includes(name)) {
      names.push(name);
    }
  };
  const remember_bound_names = (name: ts.BindingName): void => {
    if (ts.isIdentifier(name)) {
      remember(name.text);
      return;
    }
    for (const element of name.elements) {
      if (ts.isBindingElement(element)) {
        remember_bound_names(element.name);
      }
    }
  };
  const has_declare_modifier = (node: ts.Node): boolean =>
    (ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword,
    );
  const look_for_a_hoisted_var = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) {
      return;
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.BlockScoped) === 0
    ) {
      remember_bound_names(node.name);
    }
    ts.forEachChild(node, look_for_a_hoisted_var);
  };
  for (const statement of source_file.statements) {
    if (ts.isVariableStatement(statement) && !has_declare_modifier(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        remember_bound_names(declaration.name);
      }
    }
    if (
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
      statement.name &&
      !has_declare_modifier(statement)
    ) {
      remember(statement.name.text);
    }
    look_for_a_hoisted_var(statement);
  }
  return names;
}

function collect_names_of_watched_functions_in_this_file(source_file: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  const look = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      names.add(node.name.text);
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      names.add(node.name.text);
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      if (specifier.startsWith(".")) {
        const bindings = node.importClause;
        if (bindings?.name) {
          names.add(bindings.name.text);
        }
        for (const element of bindings?.namedBindings && ts.isNamedImports(bindings.namedBindings) ? bindings.namedBindings.elements : []) {
          names.add(element.name.text);
        }
      }
    }
    ts.forEachChild(node, look);
  };
  look(source_file);
  return names;
}

/**
 * Whether this callee is watched code, decided by the TypeScript checker on the real source: the
 * declaration the name resolves to is a function-like node in a watched file. That is the
 * language's own answer for `this.method()`, a method on a local object, a parameter, a class or
 * function declaration that shadows, a namespace-qualified base, and every other scope rule,
 * because it is the same resolution the compiler uses.
 */
function whether_the_callee_resolves_to_watched_code(
  callee: ts.Expression,
  marker_source_file: ts.SourceFile,
  checker_source_file: ts.SourceFile,
  checker: ts.TypeChecker,
  ts_: typeof ts,
): boolean | undefined {
  if (this_callee_fault_for_the_gate_row === "treat_this_method_as_outside_code" &&
      ((ts_.isPropertyAccessExpression(callee) && callee.expression.kind === ts_.SyntaxKind.ThisKeyword) ||
        (ts_.isElementAccessExpression(callee) && callee.expression.kind === ts_.SyntaxKind.ThisKeyword))) {
    // The fault: a method called on `this` (by name or by key) is counted as outside code.
    return false;
  }
  // The transformed node has no parent chain; the checker knows only the parsed nodes of its own
  // program. The callee keeps its place in the source, so the program's callee at that place is
  // the same call.
  const original = ts_.getOriginalNode(callee);
  const target =
    original.parent && original.getSourceFile() === checker_source_file
      ? original
      : find_the_callee_at_the_same_place(checker_source_file, original.pos, text_of_a_callee(original as ts.Expression, checker_source_file, ts_), ts_);
  if (!target) {
    return undefined;
  }
  void marker_source_file;
  let symbol = checker.getSymbolAtLocation(target);
  if (!symbol && ts_.isElementAccessExpression(target)) {
    // The symbol of `this["answer"]` sits on its key, not on the whole access.
    symbol = checker.getSymbolAtLocation(target.argumentExpression);
  }
  if (symbol) {
    if (symbol.flags & ts_.SymbolFlags.Alias) {
      symbol = checker.getAliasedSymbol(symbol);
    }
    const declarations = symbol.getDeclarations() ?? [];
    if (declarations.some((declaration) => whether_the_declaration_is_watched_code(declaration, checker, ts_))) {
      return true;
    }
    // A property that holds a function by reference (`{ m }`, `{ renamed: m }`, `f = m`) declares
    // no code itself: its type's call signature does, so what the property holds decides.
    const type_of_the_symbol = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? checker_source_file);
    if (whether_a_call_signature_of_is_watched_code(type_of_the_symbol, checker, ts_)) {
      return true;
    }
  }
  // No symbol at the callee, or one that names no code: it may be a wrapper around a function
  // ((this.answer), this.answer!, (0, this.answer), a conditional, this[key]). The type of the
  // callee still resolves to what it calls; a type with no watched signature is no resolvable
  // target and counts as outside code.
  return whether_a_call_signature_of_is_watched_code(checker.getTypeAtLocation(target), checker, ts_);
}

/** Whether any call signature of this type is declared by watched code. */
function whether_a_call_signature_of_is_watched_code(
  type: ts.Type,
  checker: ts.TypeChecker,
  ts_: typeof ts,
): boolean {
  return type.getCallSignatures().some((signature) =>
    (signature.getDeclaration() ? [signature.getDeclaration()!] : []).some((declaration) =>
      whether_the_declaration_is_watched_code(declaration, checker, ts_),
    ),
  );
}

/** Whether one declaration is real watched code in a watched source (see above). */
function whether_the_declaration_is_watched_code(
  declaration: ts.Declaration,
  checker: ts.TypeChecker,
  ts_: typeof ts,
): boolean {
  {
    const file = declaration.getSourceFile();
    // Watched code is in a watched source: a declaration pulled in from a file outside the set
    // (an imported helper outside the consumer root) is not watched code.
    if (!whether_the_file_is_a_watched_source(file, checker)) {
      return false;
    }
    // Watched code is code: a function with a body, a class, or a variable or field holding one.
    // A signature of a type (an interface's method) has no body and is no watched code.
    if (ts_.isFunctionLike(declaration)) {
      return (declaration as ts.FunctionLikeDeclaration).body !== undefined;
    }
    if (ts_.isClassLike(declaration)) {
      return true;
    }
    if (
      (ts_.isVariableDeclaration(declaration) ||
        ts_.isPropertyDeclaration(declaration) ||
        ts_.isPropertyAssignment(declaration)) &&
      declaration.initializer
    ) {
      return ts_.isFunctionLike(declaration.initializer) || ts_.isClassLike(declaration.initializer);
    }
    return false;
  }
}

/**
 * The callee in the parsed file that starts where the transformed one does. An inner callee and
 * the outer one built on it can start at the same place, so among them the one written the same
 * as the call being judged is taken.
 */
function find_the_callee_at_the_same_place(
  file: ts.SourceFile,
  place: number,
  written_text: string,
  ts_: typeof ts,
): ts.Node | undefined {
  const at_that_place: ts.Node[] = [];
  const look = (node: ts.Node): void => {
    if ((ts_.isCallExpression(node) || ts_.isNewExpression(node)) && node.expression.pos === place) {
      at_that_place.push(node.expression);
    }
    ts_.forEachChild(node, look);
  };
  look(file);
  return at_that_place.find((candidate) => candidate.getText(file) === written_text) ?? at_that_place[0];
}

/** The written text of a callee, printed when the node has no real position of its own. */
function text_of_a_callee(node: ts.Expression, file: ts.SourceFile, ts_: typeof ts): string {
  if (node.pos >= 0) {
    return node.getText(file);
  }
  return ts_.createPrinter().printNode(ts_.EmitHint.Unspecified, node, file);
}

/** The hand-written resolver, used only when no checker can be built for the watched files. */
function whether_the_callee_is_watched_code(
  callee: ts.Expression,
  watched_names: Set<string>,
  source_file: ts.SourceFile,
  ts_: typeof ts,
): boolean {
  if (ts_.isIdentifier(callee)) {
    return watched_names.has(callee.text);
  }
  if (ts_.isPropertyAccessExpression(callee) && callee.expression.kind === ts_.SyntaxKind.ThisKeyword) {
    if (this_callee_fault_for_the_gate_row === "treat_this_method_as_outside_code") {
      // The fault: a method called on `this` is left to the outside-call marker, which counts it
      // as outside code. The law says a call whose target cannot be resolved is outside code; a
      // method of the watched class can be resolved.
      return false;
    }
    const called_name = ts_.isIdentifier(callee.name) || ts_.isPrivateIdentifier(callee.name)
      ? callee.name.text
      : undefined;
    if (called_name === undefined) {
      return false;
    }
    // Only a member of the class `this` belongs to is resolved here: a top-level function with
    // the same name is not a method of `this`, so `this.<name>()` stays outside code.
    const container = container_that_this_belongs_to(callee, ts_);
    // In a static method `this` is the class itself: only its static members are there.
    const whether_this_is_the_class = is_static_member(callee, ts_);
    return container
      ? whether_the_container_has_a_member_named(container, called_name, source_file, ts_, new Set(), whether_this_is_the_class)
      : false;
  }
  // A method called on a local object whose class is written in this file is watched code too:
  // `const object = new SampleThing(); object.fetch()` is the class's own `fetch`.
  if (ts_.isPropertyAccessExpression(callee) && ts_.isIdentifier(callee.expression)) {
    const called_name = ts_.isIdentifier(callee.name) || ts_.isPrivateIdentifier(callee.name)
      ? callee.name.text
      : undefined;
    if (called_name === undefined) {
      return false;
    }
    const container = container_a_local_variable_holds(callee.expression.text, callee, source_file, ts_);
    return container
      ? whether_the_container_has_a_member_named(container, called_name, source_file, ts_, new Set())
      : false;
  }
  return false;
}

/**
 * The class or object literal a local variable holds, read from the declaration that is in
 * scope at this call: `const x = new SomeThing(...)`, `const x: SomeThing = ...`, or
 * `const x = { ... }`. The language's own lookup is followed: walking up from the call, the
 * first scope that declares the name decides it, so a declaration in a block that has ended,
 * a loop's header or a switch clause is never it, and a `var` is hoisted to its function.
 */
function container_a_local_variable_holds(
  variable_name: string,
  at: ts.Node,
  source_file: ts.SourceFile,
  ts_: typeof ts,
): ts.Node | undefined {
  let declaration: ts.VariableDeclaration | undefined;
  // A `var` belongs to the nearest function, not the block that writes it.
  let var_declaration: ts.VariableDeclaration | undefined;
  let outer: ts.Node | undefined = at;
  /** Every node on the call's own chain of ancestors, from the call up. */
  const the_calls_own_chain = new Set<ts.Node>();
  for (let chain: ts.Node | undefined = at; chain; chain = chain.parent) {
    the_calls_own_chain.add(chain);
  }
  /** The declaration of this name made directly by this scope (not by a nested scope). */
  const own_declaration_in = (
    scope: ts.Node,
  ): ts.VariableDeclaration | ts.ClassDeclaration | ts.FunctionDeclaration | undefined => {
    const statements: readonly ts.Node[] = ts_.isCaseBlock(scope)
      ? scope.clauses.flatMap((clause) => [...clause.statements])
      : ts_.isForStatement(scope)
        ? ([scope.initializer, scope.condition, scope.incrementor, scope.statement].filter((node) => node !== undefined) as ts.Node[])
        : ts_.isForOfStatement(scope) || ts_.isForInStatement(scope)
          ? [scope.initializer]
          : ts_.isFunctionLike(scope)
            ? [...((scope as ts.FunctionLikeDeclaration).parameters ?? [])]
            : (scope as ts.Block | ts.SourceFile | ts.ModuleBlock).statements;
    let found: ts.VariableDeclaration | ts.ClassDeclaration | ts.FunctionDeclaration | undefined;
    // A class or function declaration hoists to the top of its scope and shadows the name, an
    // outer const included, whatever its order in the block: it is looked for first, everywhere.
    const look_for_a_class_or_function_declaration = (node: ts.Node): void => {
      if (found) {
        return;
      }
      if (ts_.isClassDeclaration(node) && node.name?.text === variable_name) {
        found = node;
        return;
      }
      if (ts_.isFunctionDeclaration(node) && node.name?.text === variable_name) {
        found = node;
        return;
      }
      if (
        node !== scope &&
        (ts_.isFunctionLike(node) ||
          ts_.isBlock(node) ||
          ts_.isCatchClause(node) ||
          ts_.isForStatement(node) ||
          ts_.isForOfStatement(node) ||
          ts_.isForInStatement(node) ||
          ts_.isCaseBlock(node))
      ) {
        return;
      }
      ts_.forEachChild(node, look_for_a_class_or_function_declaration);
    };
    for (const statement of statements) {
      look_for_a_class_or_function_declaration(statement);
      if (found) {
        return found;
      }
    }
    const look = (node: ts.Node): void => {
      if (found) {
        return;
      }
      if (
        node !== scope &&
        (ts_.isFunctionLike(node) ||
          ts_.isBlock(node) ||
          ts_.isClassLike(node) ||
          ts_.isCatchClause(node) ||
          ts_.isForStatement(node) ||
          ts_.isForOfStatement(node) ||
          ts_.isForInStatement(node) ||
          ts_.isCaseBlock(node))
      ) {
        return;
      }
      if (ts_.isVariableDeclaration(node) && ts_.isIdentifier(node.name) && node.name.text === variable_name) {
        found = node;
        return;
      }
      ts_.forEachChild(node, look);
    };
    for (const statement of statements) {
      look(statement);
      if (found) {
        break;
      }
    }
    return found;
  };
  // A class or function declaration of the scope that declares the name shadows the outer one.
  let class_declaration: ts.ClassDeclaration | undefined;
  let function_declaration_found = false;
  while (outer) {
    // A catch clause's parameter is in scope only inside its catch block.
    if (the_calls_own_chain.has(outer) && ts_.isBlock(outer) && ts_.isCatchClause(outer.parent)) {
      const parameter = outer.parent.variableDeclaration;
      if (parameter && ts_.isIdentifier(parameter.name) && parameter.name.text === variable_name) {
        return undefined;
      }
    }
    // A class or function declaration hoists to the top of its block and shadows an outer name.
    if (ts_.isClassLike(outer) && outer.name?.text === variable_name) {
      return outer;
    }
    if (ts_.isFunctionDeclaration(outer) && outer.name?.text === variable_name) {
      return undefined;
    }
    // A `var` is hoisted to its function: from anywhere inside the function it is seen, even
    // when it is written in a block the call is not in.
    if (ts_.isFunctionLike(outer) || ts_.isSourceFile(outer)) {
      const hoisted = (node: ts.Node): ts.VariableDeclaration | undefined => {
        let found: ts.VariableDeclaration | undefined;
        const look = (candidate: ts.Node): void => {
          if (found) {
            return;
          }
          if (candidate !== node && ts_.isFunctionLike(candidate)) {
            return;
          }
          if (ts_.isVariableDeclaration(candidate) && ts_.isIdentifier(candidate.name) && candidate.name.text === variable_name) {
            const list = ts_.isVariableDeclarationList(candidate.parent) ? candidate.parent : undefined;
            if (list && (list.flags & ts_.NodeFlags.BlockScoped) === 0) {
              found = candidate;
              return;
            }
          }
          ts_.forEachChild(candidate, look);
        };
        look(node);
        return found;
      };
      var_declaration ??= hoisted(outer);
    }
    if (
      ts_.isBlock(outer) ||
      ts_.isSourceFile(outer) ||
      ts_.isModuleBlock(outer) ||
      ts_.isCaseBlock(outer) ||
      ts_.isForStatement(outer) ||
      ts_.isForOfStatement(outer) ||
      ts_.isForInStatement(outer) ||
      ts_.isFunctionLike(outer)
    ) {
      const own = own_declaration_in(outer);
      if (own) {
        // The first scope that declares the name decides what it is, as the language does.
        if (ts_.isClassDeclaration(own)) {
          class_declaration = own;
          break;
        }
        if (ts_.isFunctionDeclaration(own)) {
          function_declaration_found = true;
          break;
        }
        const list = ts_.isVariableDeclarationList(own.parent) ? own.parent : undefined;
        const variable = own as ts.VariableDeclaration;
        if (list && (list.flags & ts_.NodeFlags.BlockScoped) === 0) {
          var_declaration = variable;
        } else {
          declaration = variable;
          break;
        }
      }
    }
    outer = outer.parent;
  }
  if (function_declaration_found) {
    return undefined;
  }
  if (class_declaration) {
    return class_declaration;
  }
  const found = declaration ?? var_declaration;
  if (!found) {
    return undefined;
  }
  const initializer = found.initializer;
  if (initializer && ts_.isObjectLiteralExpression(initializer)) {
    return initializer;
  }
  const class_name =
    initializer && ts_.isNewExpression(initializer) && ts_.isIdentifier(initializer.expression)
      ? initializer.expression.text
      : found.type && ts_.isTypeReferenceNode(found.type) && ts_.isIdentifier(found.type.typeName)
        ? found.type.typeName.text
        : undefined;
  if (!class_name) {
    return undefined;
  }
  let container: ts.Node | undefined;
  const find = (candidate: ts.Node): void => {
    if (!container && ts_.isClassDeclaration(candidate) && candidate.name?.text === class_name) {
      container = candidate;
    }
    ts_.forEachChild(candidate, find);
  };
  find(source_file);
  return container;
}

/** The name of a class member or object property, as the call that uses it writes it. */
function member_name_text(name: ts.DeclarationName | undefined, ts_: typeof ts): string | undefined {
  if (!name) {
    return undefined;
  }
  if (
    ts_.isIdentifier(name) ||
    ts_.isPrivateIdentifier(name) ||
    ts_.isStringLiteral(name) ||
    ts_.isNumericLiteral(name)
  ) {
    return name.text;
  }
  return undefined;
}

/**
 * The class or object literal `this` belongs to at this place: the nearest one over the
 * function-like that owns `this` (arrows keep the `this` of what holds them).
 */
function container_that_this_belongs_to(node: ts.Node, ts_: typeof ts): ts.Node | undefined {
  let outer = node.parent;
  while (outer) {
    if (ts_.isArrowFunction(outer)) {
      outer = outer.parent;
      continue;
    }
    if (ts_.isFunctionLike(outer)) {
      if (
        ts_.isMethodDeclaration(outer) ||
        ts_.isConstructorDeclaration(outer) ||
        ts_.isGetAccessorDeclaration(outer) ||
        ts_.isSetAccessorDeclaration(outer)
      ) {
        return nearest_class_or_object_literal(outer, ts_);
      }
      // A plain function or a function held in a field: `this` is whatever its caller passes.
      return undefined;
    }
    if (ts_.isClassLike(outer) || ts_.isObjectLiteralExpression(outer)) {
      return outer;
    }
    outer = outer.parent;
  }
  return undefined;
}

function nearest_class_or_object_literal(node: ts.Node, ts_: typeof ts): ts.Node | undefined {
  let above: ts.Node | undefined = node.parent;
  while (above) {
    if (ts_.isClassLike(above)) {
      return above;
    }
    if (ts_.isObjectLiteralExpression(above)) {
      return above;
    }
    above = above.parent;
  }
  return undefined;
}

function whether_the_container_has_a_member_named(
  container: ts.Node,
  name: string,
  source_file: ts.SourceFile,
  ts_: typeof ts,
  classes_already_asked: Set<ts.ClassLikeDeclaration>,
  whether_only_static_members_are_there = false,
): boolean {
  if (ts_.isObjectLiteralExpression(container)) {
    return container.properties.some((property) => {
      if (
        ts_.isPropertyAssignment(property) ||
        ts_.isMethodDeclaration(property) ||
        ts_.isShorthandPropertyAssignment(property) ||
        ts_.isGetAccessorDeclaration(property) ||
        ts_.isSetAccessorDeclaration(property)
      ) {
        return member_name_text(property.name, ts_) === name;
      }
      return false;
    });
  }
  if (!ts_.isClassLike(container) || classes_already_asked.has(container)) {
    return false;
  }
  classes_already_asked.add(container);
  const own = container.members.some((member) => {
    if (whether_only_static_members_are_there && !has_static_modifier(member, ts_)) {
      return false;
    }
    return member_name_text("name" in member ? member.name : undefined, ts_) === name;
  });
  if (own) {
    return true;
  }
  // A method inherited from a base class written in this same file is watched code as well.
  for (const clause of container.heritageClauses ?? []) {
    if (clause.token !== ts_.SyntaxKind.ExtendsKeyword) {
      continue;
    }
    for (const type of clause.types) {
      // A base written as `Base` or as `ns.Base`: the class is the one the written name leads
      // to, inside `ns` when it is qualified.
      let base: ts.ClassLikeDeclaration | undefined;
      if (ts_.isIdentifier(type.expression)) {
        const base_name = type.expression.text;
        const look = (candidate: ts.Node): void => {
          if (!base && ts_.isClassDeclaration(candidate) && candidate.name?.text === base_name) {
            base = candidate;
          }
          ts_.forEachChild(candidate, look);
        };
        look(source_file);
      } else if (ts_.isPropertyAccessExpression(type.expression) && ts_.isIdentifier(type.expression.name)) {
        const wanted = type.expression.name.text;
        const left = type.expression.expression.getText(source_file);
        const look = (candidate: ts.Node): void => {
          if (!base && ts_.isModuleDeclaration(candidate) && ts_.isIdentifier(candidate.name) && candidate.name.text === left) {
            const insideTheNamespace = (node: ts.Node): void => {
              if (!base && ts_.isClassDeclaration(node) && node.name?.text === wanted) {
                base = node;
              }
              ts_.forEachChild(node, insideTheNamespace);
            };
            insideTheNamespace(candidate);
          }
          ts_.forEachChild(candidate, look);
        };
        look(source_file);
      }
      if (base && whether_the_container_has_a_member_named(base, name, source_file, ts_, classes_already_asked, whether_only_static_members_are_there)) {
        return true;
      }
    }
  }
  return false;
}

function has_static_modifier(member: ts.ClassElement, ts_: typeof ts): boolean {
  return (ts_.canHaveModifiers(member) ? (ts_.getModifiers(member) ?? []) : []).some(
    (modifier) => modifier.kind === ts_.SyntaxKind.StaticKeyword,
  );
}

/** Whether the `this` at this call is the class itself, as in a static method. */
function is_static_member(node: ts.Node, ts_: typeof ts): boolean {
  let outer: ts.Node | undefined = node.parent;
  while (outer) {
    if (ts_.isArrowFunction(outer)) {
      outer = outer.parent;
      continue;
    }
    if (ts_.isFunctionLike(outer)) {
      return (
        (ts_.isMethodDeclaration(outer) ||
          ts_.isPropertyDeclaration(outer) ||
          ts_.isGetAccessorDeclaration(outer) ||
          ts_.isSetAccessorDeclaration(outer)) &&
        has_static_modifier(outer as ts.ClassElement, ts_)
      );
    }
    outer = outer.parent;
  }
  return false;
}
