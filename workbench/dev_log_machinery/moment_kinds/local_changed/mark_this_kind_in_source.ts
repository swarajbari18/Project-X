import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks every write to a local variable: a `let` or `var` declaration, an assignment or a
 * compound assignment, `++` and `--`, a loop's update, a parameter reassignment, a `catch`
 * binding, a `for ... of` / `for ... in` binding, and a destructured name. One state is kept per
 * open call per variable; the line names the call the variable belongs to, the one that declared
 * it, not the nested call that happened to write it (table 1.4).
 *
 * A declaration's first write has no `old`; every later write has the value before it. A write
 * that holds no `await` or `yield` runs inside the helper (a postfix `++` must, to answer the old
 * value); a write that holds one stays written where the product wrote it, so the `await` or
 * `yield` keeps its own async or generator context, and the helper records the new value after
 * it.
 */
export function mark_a_local_that_changed(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;

  if (ts_.isVariableDeclarationList(node)) {
    const tracked = is_tracked_list(node, ts_);
    const in_a_for_of_or_in =
      node.parent !== undefined &&
      (ts_.isForOfStatement(node.parent) || ts_.isForInStatement(node.parent));
    const declarations: ts.VariableDeclaration[] = [];
    let changed = false;
    for (const declaration of node.declarations) {
      if (tracked && ts_.isIdentifier(declaration.name) && declaration.initializer) {
        const declared = make_declared_local(declaration.name, declaration, context);
        declarations.push(
          factory.updateVariableDeclaration(
            declaration,
            declaration.name,
            declaration.exclamationToken,
            declaration.type,
            note_a_write_with_its_new_value(declared, declaration, declaration.initializer, context),
          ),
        );
        changed = true;
        continue;
      }
      declarations.push(declaration);
      if (in_a_for_of_or_in) {
        continue;
      }
      if (ts_.isIdentifier(declaration.name) && !tracked) {
        // A `const` name is bound once and never changes: only `let` and `var` writes count.
        continue;
      }
      const names: ts.Identifier[] = [];
      names_bound_by(declaration.name, names, ts_);
      for (const name of names) {
        // The note is one more declarator of the same list, so the declared names keep exactly
        // the scope they had and the note runs right after the binding.
        declarations.push(
          factory.createVariableDeclaration(
            factory.createUniqueName("__wb_note"),
            undefined,
            undefined,
            note_a_write_with_its_new_value(
              make_declared_local(name, declaration, context),
              declaration,
              factory.createIdentifier(name.text),
              context,
            ),
          ),
        );
        changed = true;
      }
    }
    if (!changed) {
      return undefined;
    }
    return factory.updateVariableDeclarationList(node, declarations);
  }

  if (ts_.isBinaryExpression(node) && is_assignment_operator(node.operatorToken.kind, ts_) && ts_.isIdentifier(node.left)) {
    const declared = declared_local_of_an_identifier(node.left, context);
    if (declared) {
      if (is_logical_assignment(node.operatorToken.kind, ts_)) {
        // `x &&= e` writes only when x is truthy: x && <the write of e>. The value is x's when
        // it does not write, the written one when it does - exactly the operator's own answer.
        const write = factory.createBinaryExpression(
          factory.createIdentifier(declared.name),
          factory.createToken(ts_.SyntaxKind.EqualsToken),
          node.right,
        );
        return factory.createBinaryExpression(
          factory.createIdentifier(declared.name),
          factory.createToken(logical_without_assignment(node.operatorToken.kind, ts_)) as ts.BinaryOperatorToken,
          mark_one_write(declared, write, context),
        );
      }
      return mark_one_write(declared, node, context);
    }
  }

  if (
    (ts_.isPrefixUnaryExpression(node) || ts_.isPostfixUnaryExpression(node)) &&
    (node.operator === ts_.SyntaxKind.PlusPlusToken || node.operator === ts_.SyntaxKind.MinusMinusToken) &&
    ts_.isIdentifier(node.operand)
  ) {
    const declared = declared_local_of_an_identifier(node.operand, context);
    if (declared) {
      return mark_one_write(declared, node, context);
    }
  }

  if (ts_.isCatchClause(node) && node.variableDeclaration) {
    const names: ts.Identifier[] = [];
    names_bound_by(node.variableDeclaration.name, names, ts_);
    const notes = names.map((name) =>
      expression_statement(
        note_a_write_with_its_new_value(
          make_declared_local(name, node.variableDeclaration!, context),
          node.variableDeclaration!,
          factory.createIdentifier(name.text),
          context,
        ),
        factory,
      ),
    );
    if (notes.length === 0) {
      return undefined;
    }
    return factory.updateCatchClause(
      node,
      node.variableDeclaration,
      factory.updateBlock(node.block, [...notes, ...node.block.statements]),
    );
  }

  if (
    (ts_.isForOfStatement(node) || ts_.isForInStatement(node)) &&
    ts_.isVariableDeclarationList(node.initializer) &&
    is_tracked_list(node.initializer, ts_)
  ) {
    const notes: ts.Statement[] = [];
    for (const declaration of node.initializer.declarations) {
      const names: ts.Identifier[] = [];
      names_bound_by(declaration.name, names, ts_);
      for (const name of names) {
        notes.push(
          expression_statement(
            note_a_write_with_its_new_value(
              make_declared_local(name, declaration, context),
              declaration,
              factory.createIdentifier(name.text),
              context,
            ),
            factory,
          ),
        );
      }
    }
    if (notes.length === 0) {
      return undefined;
    }
    const body = ts_.isBlock(node.statement)
      ? factory.updateBlock(node.statement, [...notes, ...node.statement.statements])
      : factory.createBlock([...notes, node.statement], true);
    return ts_.isForOfStatement(node)
      ? factory.updateForOfStatement(node, node.awaitModifier, node.initializer, node.expression, body)
      : factory.updateForInStatement(node, node.initializer, node.expression, body);
  }

  if (ts_.isExpressionStatement(node) && ts_.isBinaryExpression(node.expression) && is_assignment_operator(node.expression.operatorToken.kind, ts_)) {
    const left = node.expression.left;
    if (ts_.isObjectLiteralExpression(left) || ts_.isArrayLiteralExpression(left)) {
      const names: ts.Identifier[] = [];
      const look = (pattern: ts.Node): void => {
        if (ts_.isIdentifier(pattern)) {
          names.push(pattern);
          return;
        }
        if (ts_.isPropertyAccessExpression(pattern) || ts_.isElementAccessExpression(pattern)) {
          return;
        }
        if (ts_.isBinaryExpression(pattern)) {
          // `a = 1` in a pattern: the left is the bound name, the right is only read.
          look(pattern.left);
          return;
        }
        if (ts_.isShorthandPropertyAssignment(pattern)) {
          look(pattern.name);
          return;
        }
        ts_.forEachChild(pattern, look);
      };
      look(left);
      const notes: ts.Statement[] = [];
      for (const name of names) {
        const declared = declared_local_of_an_identifier(name, context);
        if (declared) {
          notes.push(
            expression_statement(
              note_a_write_with_its_new_value(declared, node, factory.createIdentifier(name.text), context),
              factory,
            ),
          );
        }
      }
      if (notes.length > 0) {
        return factory.createBlock([node, ...notes], true);
      }
    }
  }

  return undefined;
}

/* ---------- one declared local, and the note of its write ---------- */

type DeclaredLocal = {
  name: string;
  declaration_key: string;
  declaring_function_name: string;
};

function make_declared_local(
  name: ts.Identifier,
  declaration: ts.Node,
  context: MarkingOneSourceFile,
): DeclaredLocal {
  return {
    name: name.text,
    declaration_key: `${context.relative_path}:${name.getStart(context.source_file)}`,
    declaring_function_name: written_name_of_the_function_around(declaration, context),
  };
}

function note_a_write_with_its_new_value(
  declared: DeclaredLocal,
  where: ts.Node,
  new_value: ts.Expression,
  context: MarkingOneSourceFile,
): ts.CallExpression {
  const factory = context.factory;
  context.helper_names_used.add("run_call_inside_its_frame");
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_declared_local",
    ),
    undefined,
    [
      factory.createNumericLiteral(remember_a_local_place(declared.name, where, context)),
      factory.createStringLiteral(declared.declaration_key),
      factory.createStringLiteral(declared.name),
      factory.createStringLiteral(declared.declaring_function_name),
      new_value,
    ],
  );
}

/**
 * Marks one write of a local. When the write is safe to move into a closure - it holds no
 * `await` or `yield` of the product - the helper runs it and answers what it answered, which is
 * the only way a postfix `++` can answer the old value. When it holds one, the write stays
 * written where the product wrote it, in its own async or generator context, and the helper
 * records the new value after it.
 */
function mark_one_write(
  declared: DeclaredLocal,
  write: ts.Expression,
  context: MarkingOneSourceFile,
): ts.Expression {
  const factory = context.factory;
  if (write_holds_await_or_yield(write, context.typescript)) {
    const note = note_a_write_with_its_new_value(declared, write, factory.createIdentifier(declared.name), context);
    return factory.createParenthesizedExpression(make_a_sequence([write, note], context));
  }
  return note_a_local_write_call(declared, write, context, () => write);
}

/**
 * Whether this write holds an `await` or a `yield` of the product. One inside a function or
 * class written in the write belongs to that function, not to the write, and is not counted.
 */
function write_holds_await_or_yield(node: ts.Node, ts_: typeof ts): boolean {
  let found = false;
  const look = (candidate: ts.Node): void => {
    if (found) {
      return;
    }
    if (ts_.isAwaitExpression(candidate) || ts_.isYieldExpression(candidate)) {
      found = true;
      return;
    }
    if (candidate !== node && (ts_.isFunctionLike(candidate) || ts_.isClassLike(candidate))) {
      return;
    }
    ts_.forEachChild(candidate, look);
  };
  look(node);
  return found;
}

function note_a_local_write_call(
  declared: DeclaredLocal,
  where: ts.Node,
  context: MarkingOneSourceFile,
  write_it: () => ts.Expression,
): ts.CallExpression {
  const ts_ = context.typescript;
  const factory = context.factory;
  context.helper_names_used.add("run_call_inside_its_frame");
  const one_thunk = (body: ts.Expression): ts.ArrowFunction =>
    factory.createArrowFunction(
      undefined,
      undefined,
      [],
      undefined,
      factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
      body,
    );
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_local_write",
    ),
    undefined,
    [
      factory.createNumericLiteral(remember_a_local_place(declared.name, where, context)),
      factory.createStringLiteral(declared.declaration_key),
      factory.createStringLiteral(declared.name),
      factory.createStringLiteral(declared.declaring_function_name),
      one_thunk(write_it()),
      one_thunk(factory.createIdentifier(declared.name)),
    ],
  );
}

/** Joins expressions with the comma operator, in order; the last one's value is the whole's. */
function make_a_sequence(expressions: ts.Expression[], context: MarkingOneSourceFile): ts.Expression {
  const ts_ = context.typescript;
  const factory = context.factory;
  return expressions.reduce((left, right) =>
    factory.createBinaryExpression(
      left,
      factory.createToken(ts_.SyntaxKind.CommaToken) as ts.BinaryOperatorToken,
      right,
    ),
  );
}

function remember_a_local_place(
  variable_name: string,
  node: ts.Node,
  context: MarkingOneSourceFile,
): number {
  return context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name: written_name_of_the_function_around(node, context),
    class_name: enclosing_class_name(node, context),
    name: variable_name,
    kind_word: "local_changed",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
}

/* ---------- finding the declaration a name at a place refers to ---------- */

function declared_local_of_an_identifier(
  identifier: ts.Identifier,
  context: MarkingOneSourceFile,
): DeclaredLocal | undefined {
  const ts_ = context.typescript;
  const parsed_identifier = ts_.getOriginalNode(identifier) as ts.Identifier;
  const name = parsed_identifier.text;
  let outer: ts.Node | undefined = parsed_identifier.parent;
  while (outer) {
    if (ts_.isFunctionLike(outer)) {
      for (const parameter of outer.parameters) {
        const name_node = name_node_bound_in(parameter.name, name, ts_);
        if (name_node) {
          return make_declared_local(name_node, parameter, context);
        }
      }
    }
    if (ts_.isCatchClause(outer) && outer.variableDeclaration) {
      const name_node = name_node_bound_in(outer.variableDeclaration.name, name, ts_);
      if (name_node) {
        return make_declared_local(name_node, outer.variableDeclaration, context);
      }
    }
    if (
      (ts_.isForStatement(outer) || ts_.isForOfStatement(outer) || ts_.isForInStatement(outer)) &&
      outer.initializer &&
      ts_.isVariableDeclarationList(outer.initializer)
    ) {
      for (const declaration of outer.initializer.declarations) {
        const name_node = name_node_bound_in(declaration.name, name, ts_);
        if (name_node) {
          return is_tracked_list(outer.initializer, ts_)
            ? make_declared_local(name_node, declaration, context)
            : undefined;
        }
      }
    }
    if (ts_.isBlock(outer) || ts_.isSourceFile(outer) || ts_.isModuleBlock(outer) || ts_.isCaseBlock(outer)) {
      const statements = ts_.isCaseBlock(outer)
        ? outer.clauses.flatMap((clause) => [...clause.statements])
        : outer.statements;
      for (const statement of statements) {
        const found = declared_local_in_one_statement(statement, name, context);
        if (found !== null) {
          return found;
        }
      }
    }
    outer = outer.parent;
  }
  return undefined;
}

/**
 * The declaration of this name made directly by this statement, or null when this statement
 * says nothing about the name. A name declared by a `const`, a function, a class or an import is
 * a shadow that is no tracked local: it answers `undefined` and hides every outer one.
 */
function declared_local_in_one_statement(
  statement: ts.Statement,
  name: string,
  context: MarkingOneSourceFile,
): DeclaredLocal | undefined | null {
  const ts_ = context.typescript;
  if (ts_.isVariableStatement(statement)) {
    for (const declaration of statement.declarationList.declarations) {
      const name_node = name_node_bound_in(declaration.name, name, ts_);
      if (name_node) {
        return is_tracked_list(statement.declarationList, ts_)
          ? make_declared_local(name_node, declaration, context)
          : undefined;
      }
    }
    return null;
  }
  if ((ts_.isFunctionDeclaration(statement) || ts_.isClassDeclaration(statement)) && statement.name?.text === name) {
    return undefined;
  }
  if (ts_.isImportDeclaration(statement) && statement.importClause) {
    const clause = statement.importClause;
    let imported = clause.name?.text === name;
    if (!imported && clause.namedBindings) {
      if (ts_.isNamespaceImport(clause.namedBindings)) {
        imported = clause.namedBindings.name.text === name;
      } else {
        imported = clause.namedBindings.elements.some((element) => element.name.text === name);
      }
    }
    if (imported) {
      return undefined;
    }
    return null;
  }
  if (ts_.isEnumDeclaration(statement) && ts_.isIdentifier(statement.name) && statement.name.text === name) {
    return undefined;
  }
  return null;
}

function name_node_bound_in(binding: ts.BindingName, name: string, ts_: typeof ts): ts.Identifier | undefined {
  if (ts_.isIdentifier(binding)) {
    return binding.text === name ? binding : undefined;
  }
  for (const element of binding.elements) {
    if (ts_.isBindingElement(element)) {
      const found = name_node_bound_in(element.name, name, ts_);
      if (found) {
        return found;
      }
    }
  }
  return undefined;
}

function names_bound_by(binding: ts.BindingName, into: ts.Identifier[], ts_: typeof ts): void {
  if (ts_.isIdentifier(binding)) {
    into.push(binding);
    return;
  }
  for (const element of binding.elements) {
    if (ts_.isBindingElement(element)) {
      names_bound_by(element.name, into, ts_);
    }
  }
}

/* ---------- small readings of the source ---------- */

function is_tracked_list(list: ts.VariableDeclarationList, ts_: typeof ts): boolean {
  // The law counts `let` and `var` writes; a `const` binding never changes after it is made,
  // and a `using` binding is not an assignment but a resource held until its scope ends.
  if ((list.flags & ts_.NodeFlags.Const) !== 0) {
    return false;
  }
  return (list.flags & ts_.NodeFlags.Using) === 0;
}

function is_assignment_operator(kind: ts.SyntaxKind, ts_: typeof ts): boolean {
  switch (kind) {
    case ts_.SyntaxKind.EqualsToken:
    case ts_.SyntaxKind.PlusEqualsToken:
    case ts_.SyntaxKind.MinusEqualsToken:
    case ts_.SyntaxKind.AsteriskEqualsToken:
    case ts_.SyntaxKind.AsteriskAsteriskEqualsToken:
    case ts_.SyntaxKind.SlashEqualsToken:
    case ts_.SyntaxKind.PercentEqualsToken:
    case ts_.SyntaxKind.LessThanLessThanEqualsToken:
    case ts_.SyntaxKind.GreaterThanGreaterThanEqualsToken:
    case ts_.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken:
    case ts_.SyntaxKind.AmpersandEqualsToken:
    case ts_.SyntaxKind.BarEqualsToken:
    case ts_.SyntaxKind.CaretEqualsToken:
    case ts_.SyntaxKind.BarBarEqualsToken:
    case ts_.SyntaxKind.AmpersandAmpersandEqualsToken:
    case ts_.SyntaxKind.QuestionQuestionEqualsToken:
      return true;
    default:
      return false;
  }
}

function is_logical_assignment(kind: ts.SyntaxKind, ts_: typeof ts): boolean {
  return (
    kind === ts_.SyntaxKind.BarBarEqualsToken ||
    kind === ts_.SyntaxKind.AmpersandAmpersandEqualsToken ||
    kind === ts_.SyntaxKind.QuestionQuestionEqualsToken
  );
}

function logical_without_assignment(
  kind: ts.SyntaxKind,
  ts_: typeof ts,
): ts.SyntaxKind.AmpersandAmpersandToken | ts.SyntaxKind.BarBarToken | ts.SyntaxKind.QuestionQuestionToken {
  if (kind === ts_.SyntaxKind.BarBarEqualsToken) {
    return ts_.SyntaxKind.BarBarToken;
  }
  if (kind === ts_.SyntaxKind.AmpersandAmpersandEqualsToken) {
    return ts_.SyntaxKind.AmpersandAmpersandToken;
  }
  return ts_.SyntaxKind.QuestionQuestionToken;
}

function expression_statement(
  expression: ts.Expression,
  factory: typeof ts.factory,
): ts.Statement {
  return factory.createExpressionStatement(expression);
}

function written_name_of_the_function_around(
  node: ts.Node,
  context: MarkingOneSourceFile,
): string {
  const ts_ = context.typescript;
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    const parsed: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isFunctionDeclaration(parsed)) {
      return parsed.name?.text ?? "";
    }
    if (ts_.isMethodDeclaration(parsed) || ts_.isGetAccessorDeclaration(parsed) || ts_.isSetAccessorDeclaration(parsed)) {
      return ts_.isIdentifier(parsed.name) ? parsed.name.text : parsed.name.getText(context.source_file);
    }
    if (ts_.isConstructorDeclaration(parsed)) {
      return "constructor";
    }
    if (ts_.isFunctionExpression(parsed)) {
      if (parsed.name) {
        return parsed.name.text;
      }
      // An anonymous function expression is named by what holds it (DL22): a variable or a
      // property. Anything else has no written name here.
      const holder: ts.Node | undefined = parsed.parent;
      if (holder && ts_.isVariableDeclaration(holder) && ts_.isIdentifier(holder.name)) {
        return holder.name.text;
      }
      if (holder && (ts_.isPropertyAssignment(holder) || ts_.isPropertyDeclaration(holder)) && ts_.isIdentifier(holder.name)) {
        return holder.name.text;
      }
      return "";
    }
    outer = parsed.parent;
  }
  return "";
}

function enclosing_class_name(node: ts.Node, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    if (ts_.isClassDeclaration(outer) || ts_.isClassExpression(outer)) {
      return outer.name?.text ?? "";
    }
    outer = ts_.getOriginalNode(outer).parent;
  }
  return "";
}
