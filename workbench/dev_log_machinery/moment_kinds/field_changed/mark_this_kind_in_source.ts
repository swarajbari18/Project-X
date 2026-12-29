import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks every write to an object's own data field, from any code: an assignment to a property or
 * element, a compound assignment, `++` and `--`, `delete`, and a class field's initializer. The
 * write still happens exactly as written; the helper around it reads the field before and after
 * and writes the field_changed line inside the call that made the write (DL11).
 *
 * Whether the object is a watched object is decided here when the source says it plainly (a
 * `this` of a class written in this file, or a value whose class is written here), and otherwise
 * by the runtime, which knows the classes a run has made objects of. A write through a setter or
 * getter is no data-field write and is left to the setter_write and getter_read kinds.
 */
export function mark_a_field_that_changed(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;

  if (
    ts_.isBinaryExpression(node) &&
    is_assignment_operator(node.operatorToken.kind, ts_) &&
    (ts_.isPropertyAccessExpression(node.left) || ts_.isElementAccessExpression(node.left)) &&
    !(ts_.isPropertyAccessExpression(node.left) && node.left.expression.kind === ts_.SyntaxKind.SuperKeyword)
  ) {
    return wrap_the_write(node.left, context, (receiver, field) =>
      factory.createBinaryExpression(
        factory.createElementAccessExpression(receiver, field),
        node.operatorToken,
        node.right,
      ),
    false);
  }

  if (
    (ts_.isPrefixUnaryExpression(node) || ts_.isPostfixUnaryExpression(node)) &&
    (node.operator === ts_.SyntaxKind.PlusPlusToken || node.operator === ts_.SyntaxKind.MinusMinusToken) &&
    (ts_.isPropertyAccessExpression(node.operand) || ts_.isElementAccessExpression(node.operand)) &&
    !(ts_.isPropertyAccessExpression(node.operand) && node.operand.expression.kind === ts_.SyntaxKind.SuperKeyword)
  ) {
    const operand = node.operand;
    return wrap_the_write(operand, context, (receiver, field) =>
      ts_.isPrefixUnaryExpression(node)
        ? factory.createPrefixUnaryExpression(node.operator, factory.createElementAccessExpression(receiver, field))
        : factory.createPostfixUnaryExpression(factory.createElementAccessExpression(receiver, field), node.operator),
    false);
  }

  if (
    ts_.isDeleteExpression(node) &&
    (ts_.isPropertyAccessExpression(node.expression) || ts_.isElementAccessExpression(node.expression)) &&
    !(ts_.isPropertyAccessExpression(node.expression) && node.expression.expression.kind === ts_.SyntaxKind.SuperKeyword)
  ) {
    return wrap_the_write(node.expression, context, (receiver, field) =>
      factory.createDeleteExpression(factory.createElementAccessExpression(receiver, field)),
    true);
  }

  if (
    ts_.isPropertyDeclaration(node) &&
    node.initializer &&
    !modifier_kind_present(node, ts_.SyntaxKind.StaticKeyword, context) &&
    !modifier_kind_present(node, ts_.SyntaxKind.AccessorKeyword, context) &&
    !ts_.isPrivateIdentifier(node.name)
  ) {
    const field_text = written_name_of(node.name, context);
    const place_number = remember_a_field_place(field_text, node, context);
    context.helper_names_used.add("run_call_inside_its_frame");
    return factory.updatePropertyDeclaration(
      node,
      node.modifiers,
      node.name,
      node.questionToken ?? node.exclamationToken,
      node.type,
      the_helper_call(
        place_number,
        factory.createThis(),
        field_expression_for(node.name, context),
        true,
        false,
        factory.createArrowFunction(
          undefined,
          undefined,
          [a_parameter("receiver", factory), a_parameter("field", factory)],
          undefined,
          factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
          factory.createBinaryExpression(
            factory.createElementAccessExpression(
              factory.createIdentifier("receiver"),
              factory.createIdentifier("field"),
            ),
            factory.createToken(ts_.SyntaxKind.EqualsToken),
            node.initializer,
          ),
        ),
        context,
      ),
    );
  }
  return undefined;
}

/** Wraps one write `access` (a property or element access) with the field_changed helper. */
function wrap_the_write(
  access: ts.PropertyAccessExpression | ts.ElementAccessExpression,
  context: MarkingOneSourceFile,
  write_as_written: (receiver: ts.Expression, field: ts.Expression) => ts.Expression,
  whether_delete: boolean,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (access.expression.kind === ts_.SyntaxKind.SuperKeyword) {
    // `super` is no value: it can only stand in a property access, and a base field is the
    // base class's own write, marked where that class is written.
    return undefined;
  }
  if (ts_.isPropertyAccessExpression(access) && ts_.isPrivateIdentifier(access.name)) {
    // A #private field cannot be read or written by its name at run time; its writes are left
    // as written, and the object's copy still shows the field through the class's reader.
    return undefined;
  }
  const field_text = written_name_of_the_access(access, context);
  if (!field_text) {
    return undefined;
  }
  const receiver = access.expression;
  const place_number = remember_a_field_place(field_text, access, context);
  context.helper_names_used.add("run_call_inside_its_frame");
  return the_helper_call(
    place_number,
    receiver,
    ts_.isPropertyAccessExpression(access)
      ? factory.createStringLiteral(access.name.text)
      : access.argumentExpression,
    whether_the_receiver_is_watched_here(receiver, context),
    whether_delete,
    factory.createArrowFunction(
      undefined,
      undefined,
      [a_parameter("receiver", factory), a_parameter("field", factory)],
      undefined,
      factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
      write_as_written(factory.createIdentifier("receiver"), factory.createIdentifier("field")),
    ),
    context,
  );
}

function a_parameter(name: string, factory: typeof ts.factory): ts.ParameterDeclaration {
  return factory.createParameterDeclaration(undefined, undefined, name);
}

function the_helper_call(
  place_number: number,
  receiver: ts.Expression,
  field: ts.Expression,
  whether_watched: boolean,
  whether_delete: boolean,
  write_it: ts.ArrowFunction,
  context: MarkingOneSourceFile,
): ts.CallExpression {
  const ts_ = context.typescript;
  const factory = context.factory;
  void ts_;
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_field_write",
    ),
    undefined,
    [
      factory.createNumericLiteral(place_number),
      receiver,
      field,
      whether_watched ? factory.createTrue() : factory.createFalse(),
      whether_delete ? factory.createTrue() : factory.createFalse(),
      write_it,
    ],
  );
}

function remember_a_field_place(
  field_text: string,
  node: ts.Node,
  context: MarkingOneSourceFile,
): number {
  const class_name = enclosing_class_name(node, context);
  const function_name = enclosing_function_name(node, context);
  return context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name,
    class_name,
    name: field_text,
    kind_word: "field_changed",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
}

function written_name_of_the_access(
  access: ts.PropertyAccessExpression | ts.ElementAccessExpression,
  context: MarkingOneSourceFile,
): string {
  const ts_ = context.typescript;
  if (ts_.isPropertyAccessExpression(access)) {
    return ts_.isIdentifier(access.name) || ts_.isStringLiteral(access.name) || ts_.isNumericLiteral(access.name)
      ? access.name.text
      : access.name.getText(context.source_file);
  }
  return access.argumentExpression.getText(context.source_file);
}

function field_expression_for(name: ts.PropertyName, context: MarkingOneSourceFile): ts.Expression {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(name) || ts_.isStringLiteral(name) || ts_.isNumericLiteral(name)) {
    return context.factory.createStringLiteral(name.text);
  }
  return name as unknown as ts.Expression;
}

/* ---------- deciding whether the object is a watched object ---------- */

/**
 * True when this source says the receiver is an object of a class written in this file: `this`
 * inside a class, a name whose declaration is `new SomeClass(...)` or `: SomeClass`, or a `new`
 * of such a class. Otherwise the runtime decides from the classes the run has seen objects of.
 */
function whether_the_receiver_is_watched_here(
  receiver: ts.Expression,
  context: MarkingOneSourceFile,
): boolean {
  const ts_ = context.typescript;
  if (receiver.kind === ts_.SyntaxKind.ThisKeyword) {
    // A class's instance is a watched object; the class itself, which `this` is in a static
    // member or a static block, is not an object the kinds watch.
    return enclosing_class_name(receiver, context) !== "" && !whether_this_is_the_class(receiver, context);
  }
  if (ts_.isParenthesizedExpression(receiver)) {
    return whether_the_receiver_is_watched_here(receiver.expression, context);
  }
  if (ts_.isNewExpression(receiver) && ts_.isIdentifier(receiver.expression)) {
    return class_is_written_in_this_file(receiver.expression.text, context);
  }
  if (ts_.isIdentifier(receiver)) {
    const class_name = class_name_held_by_a_local(receiver, context);
    return class_name !== undefined && class_is_written_in_this_file(class_name, context);
  }
  return false;
}

/** The class a local name holds, read from the declaration in scope: `new X(...)` or `: X`. */
function class_name_held_by_a_local(
  identifier: ts.Identifier,
  context: MarkingOneSourceFile,
): string | undefined {
  const ts_ = context.typescript;
  const declaration = declaration_of_a_name(identifier.text, identifier, context);
  if (!declaration) {
    return undefined;
  }
  if (declaration.type && ts_.isTypeReferenceNode(declaration.type) && ts_.isIdentifier(declaration.type.typeName)) {
    return declaration.type.typeName.text;
  }
  if (declaration.initializer && ts_.isNewExpression(declaration.initializer) && ts_.isIdentifier(declaration.initializer.expression)) {
    return declaration.initializer.expression.text;
  }
  return undefined;
}

/**
 * Whether `this` at this place is the class itself: inside a static member or a static block.
 * A class object is no object the change kinds watch; an instance is.
 */
function whether_this_is_the_class(node: ts.Node, context: MarkingOneSourceFile): boolean {
  const ts_ = context.typescript;
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    const parsed: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isClassStaticBlockDeclaration(parsed)) {
      return true;
    }
    if (ts_.isFunctionLike(parsed) || ts_.isPropertyDeclaration(parsed)) {
      return modifier_kind_present(parsed, ts_.SyntaxKind.StaticKeyword, context);
    }
    outer = parsed.parent;
  }
  return false;
}

function class_is_written_in_this_file(class_name: string, context: MarkingOneSourceFile): boolean {
  const ts_ = context.typescript;
  let found = false;
  const look = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if ((ts_.isClassDeclaration(node) || ts_.isClassExpression(node)) && node.name?.text === class_name) {
      found = true;
      return;
    }
    ts_.forEachChild(node, look);
  };
  look(context.source_file);
  return found;
}

/**
 * The variable declaration a name at this place refers to, by the language's scope order: the
 * nearest block that declares it, a function's parameters, a catch clause's binding, a loop's
 * binding, with `var` hoisted to its function. `undefined` when the name is a function, class,
 * import or nothing.
 */
function declaration_of_a_name(
  name: string,
  at: ts.Node,
  context: MarkingOneSourceFile,
): ts.VariableDeclaration | undefined {
  const ts_ = context.typescript;
  let found: ts.VariableDeclaration | undefined;
  let outer: ts.Node | undefined = at;
  const names_of = (binding: ts.BindingName): boolean => {
    let has = false;
    const look = (one: ts.Node): void => {
      if (ts_.isIdentifier(one) && one.text === name) {
        has = true;
      }
      ts_.forEachChild(one, look);
    };
    look(binding);
    return has;
  };
  const look_in_statements = (statements: readonly ts.Statement[]): ts.VariableDeclaration | undefined => {
    for (const statement of statements) {
      if (ts_.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (names_of(declaration.name)) {
            return declaration;
          }
        }
      }
      if ((ts_.isFunctionDeclaration(statement) || ts_.isClassDeclaration(statement)) && statement.name?.text === name) {
        return undefined;
      }
    }
    return undefined;
  };
  while (outer && !found) {
    if (ts_.isFunctionLike(outer)) {
      for (const parameter of outer.parameters) {
        if (names_of(parameter.name)) {
          found = parameter as unknown as ts.VariableDeclaration;
        }
      }
    }
    if (ts_.isCatchClause(outer) && outer.variableDeclaration && names_of(outer.variableDeclaration.name)) {
      found = outer.variableDeclaration;
    }
    if (
      (ts_.isForStatement(outer) || ts_.isForOfStatement(outer) || ts_.isForInStatement(outer)) &&
      outer.initializer &&
      ts_.isVariableDeclarationList(outer.initializer)
    ) {
      for (const declaration of outer.initializer.declarations) {
        if (names_of(declaration.name)) {
          found = declaration;
        }
      }
    }
    if (ts_.isBlock(outer) || ts_.isSourceFile(outer) || ts_.isModuleBlock(outer) || ts_.isCaseBlock(outer)) {
      const statements = ts_.isCaseBlock(outer)
        ? outer.clauses.flatMap((clause) => [...clause.statements])
        : outer.statements;
      found = look_in_statements(statements) ?? found;
    }
    outer = outer.parent;
  }
  return found;
}

/* ---------- small readings of the source ---------- */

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

function modifier_kind_present(node: ts.Node, kind: ts.SyntaxKind, context: MarkingOneSourceFile): boolean {
  return (context.typescript.canHaveModifiers(node) ? (context.typescript.getModifiers(node) ?? []) : []).some(
    (modifier) => modifier.kind === kind,
  );
}

function nearest_class_or_object(node: ts.Node, context: MarkingOneSourceFile): ts.Node | undefined {
  const ts_ = context.typescript;
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    if (ts_.isClassLike(outer) || ts_.isObjectLiteralExpression(outer)) {
      return outer;
    }
    outer = ts_.getOriginalNode(outer).parent;
  }
  return undefined;
}

function enclosing_class_name(node: ts.Node, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  const container = nearest_class_or_object(node, context);
  if (container && (ts_.isClassDeclaration(container) || ts_.isClassExpression(container))) {
    return container.name?.text ?? "";
  }
  return "";
}

function enclosing_function_name(node: ts.Node, context: MarkingOneSourceFile): string {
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
      return parsed.name?.text ?? "";
    }
    outer = parsed.parent;
  }
  return "";
}

function written_name_of(name: ts.PropertyName, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(name) || ts_.isPrivateIdentifier(name) || ts_.isStringLiteral(name) || ts_.isNumericLiteral(name)) {
    return name.text;
  }
  return name.getText(context.source_file);
}
