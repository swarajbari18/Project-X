import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a constructor so its object is recorded once, when the outermost constructor is done.
 *
 * The body keeps running as written, inside one `try`, so `super(...)` keeps its place and
 * parameter properties are still assigned after it. Before it, `begin_a_constructor` records
 * this constructor's arguments and joins the object's chain: a constructor reached by
 * `super(...)` finds the record of the object it is building and adds its arguments to it, in
 * the order the constructors are called. After it, `finish_a_constructor` writes the one line
 * when the last constructor of the chain is done, with the object copied there. A constructor
 * that leaves by error writes no line: the object never reached its caller.
 *
 * A constructor opens no call of its own (table 1.4): the helpers make the line inside the call
 * that ran `new`.
 */
export function mark_a_constructor_that_was_born(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (ts_.isNewExpression(node)) {
    return mark_a_new_being_made(node, context);
  }
  if (!ts_.isConstructorDeclaration(node) || !node.body) {
    return undefined;
  }
  const class_node = nearest_class(node, context);
  const class_name = class_node?.name?.text ?? "";
  const where_line = context.where_line_of(node);
  const place_number = context.remember_place({
    file: context.relative_path,
    line: Number(where_line),
    function_name: "constructor",
    class_name,
    name: class_name ? `${class_name}.constructor` : "constructor",
    kind_word: "constructor_born",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
  context.helper_names_used.add("run_call_inside_its_frame");

  const given_names: string[] = [];
  for (const parameter of node.parameters) {
    names_bound_by(parameter.name, given_names, ts_);
  }
  const given_names_without_this = given_names.filter((name) => name !== "this");
  const given_pairs = factory.createArrayLiteralExpression(
    given_names_without_this.map((name) =>
      factory.createArrayLiteralExpression(
        [factory.createStringLiteral(name), factory.createIdentifier(name)],
        false,
      ),
    ),
    false,
  );
  const new_target = factory.createMetaProperty(
    ts_.SyntaxKind.NewKeyword,
    factory.createIdentifier("target"),
  );

  const born_name = "__wb_born";
  const left_by_error_name = "__wb_left_by_error";
  const error_name = "__wb_born_error";

  const begin = factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          born_name,
          undefined,
          undefined,
          factory.createCallExpression(
            factory.createPropertyAccessExpression(
              factory.createIdentifier("run_call_inside_its_frame"),
              "begin_a_constructor",
            ),
            undefined,
            [
              factory.createNumericLiteral(place_number),
              given_pairs,
              new_target,
              factory.createStringLiteral(class_name),
            ],
          ),
        ),
      ],
      ts_.NodeFlags.Const,
    ),
  );
  const left_by_error = factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          left_by_error_name,
          undefined,
          undefined,
          factory.createFalse(),
        ),
      ],
      ts_.NodeFlags.Let,
    ),
  );
  const catch_and_rethrow = factory.createCatchClause(
    factory.createVariableDeclaration(error_name),
    factory.createBlock(
      [
        factory.createExpressionStatement(
          factory.createBinaryExpression(
            factory.createIdentifier(left_by_error_name),
            factory.createToken(ts_.SyntaxKind.EqualsToken),
            factory.createTrue(),
          ),
        ),
        factory.createThrowStatement(factory.createIdentifier(error_name)),
      ],
      true,
    ),
  );
  const finish = factory.createExpressionStatement(
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "finish_a_constructor",
      ),
      undefined,
      [
        factory.createIdentifier(born_name),
        factory.createIdentifier(left_by_error_name),
        factory.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
          factory.createThis(),
        ),
      ],
    ),
  );
  const body = factory.createBlock(
    [
      begin,
      left_by_error,
      factory.createTryStatement(
        factory.createBlock([...node.body.statements], true),
        catch_and_rethrow,
        factory.createBlock([finish], true),
      ),
    ],
    true,
  );
  return factory.updateConstructorDeclaration(node, node.modifiers, node.parameters, body);
}

function nearest_class(node: ts.Node, context: MarkingOneSourceFile): ts.ClassLikeDeclaration | undefined {
  // The visitor hands over a node rebuilt by the factory; the parsed node behind it keeps its
  // parent chain.
  let outer: ts.Node | undefined = context.typescript.getOriginalNode(node).parent;
  while (outer) {
    if (context.typescript.isClassLike(outer)) {
      return outer;
    }
    outer = context.typescript.getOriginalNode(outer).parent;
  }
  return undefined;
}

/**
 * Marks one `new` expression so the constructor it calls can say the static method the `new`
 * ran inside (`Class.staticMethod`) and the check that ran before it inside the static `create`
 * method. A `new` with nothing to say is left as written.
 */
function mark_a_new_being_made(
  node: ts.NewExpression,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  const made_through = static_method_that_runs_this_new(node, context);
  const checked_by = check_that_ran_before_this_new(node, context);
  if (made_through === undefined && checked_by === undefined) {
    return undefined;
  }
  context.helper_names_used.add("run_call_inside_its_frame");
  const nothing = factory.createIdentifier("undefined");
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "make_a_new_object",
    ),
    undefined,
    [
      made_through === undefined ? nothing : factory.createStringLiteral(made_through),
      checked_by === undefined ? nothing : factory.createStringLiteral(checked_by),
      factory.createArrowFunction(
        undefined,
        undefined,
        [],
        undefined,
        factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
        node,
      ),
    ],
  );
}

/** The class this `new` makes, by the last written name of its callee. */
function class_name_being_made(node: ts.NewExpression, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(node.expression)) {
    return node.expression.text;
  }
  if (ts_.isPropertyAccessExpression(node.expression) && ts_.isIdentifier(node.expression.name)) {
    return node.expression.name.text;
  }
  return "";
}

/**
 * `Class.staticMethod` when this `new` runs inside a static method of the class whose object it
 * makes; absent otherwise (table 1.4).
 */
function static_method_that_runs_this_new(
  node: ts.NewExpression,
  context: MarkingOneSourceFile,
): string | undefined {
  const ts_ = context.typescript;
  const made = class_name_being_made(node, context);
  if (!made) {
    return undefined;
  }
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    const parsed: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isFunctionLike(parsed)) {
      if (ts_.isMethodDeclaration(parsed) && has_static(parsed, context)) {
        const holder = nearest_class(parsed, context);
        const holder_name = holder?.name?.text ?? "";
        const method_name = ts_.isIdentifier(parsed.name) ? parsed.name.text : parsed.name.getText(context.source_file);
        return holder_name === made ? `${holder_name}.${method_name}` : undefined;
      }
      return undefined;
    }
    outer = parsed.parent;
  }
  return undefined;
}

/**
 * The name of the check that ran before this `new` inside the static `create` method: the last
 * call written before the `new`, in the method's own text. Absent when the `new` is not inside a
 * static `create` method or no call comes before it.
 */
function check_that_ran_before_this_new(
  node: ts.NewExpression,
  context: MarkingOneSourceFile,
): string | undefined {
  const ts_ = context.typescript;
  const made = class_name_being_made(node, context);
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    const parsed: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isFunctionLike(parsed)) {
      if (
        ts_.isMethodDeclaration(parsed) &&
        has_static(parsed, context) &&
        ts_.isIdentifier(parsed.name) &&
        parsed.name.text === "create" &&
        parsed.body
      ) {
        const holder = nearest_class(parsed, context);
        if ((holder?.name?.text ?? "") !== made) {
          return undefined;
        }
        const the_new_starts = ts_.getOriginalNode(node).getStart(context.source_file);
        let last_call: { name: string; end: number } | undefined;
        const look = (candidate: ts.Node): void => {
          const original = ts_.getOriginalNode(candidate);
          if (original.pos < 0) {
            return;
          }
          if (ts_.isCallExpression(original)) {
            const name = written_callee_name(original.expression, context);
            if (name && original.end <= the_new_starts && (!last_call || original.end > last_call.end)) {
              last_call = { name, end: original.end };
            }
          }
          ts_.forEachChild(original, look);
        };
        look(parsed.body);
        return last_call?.name;
      }
      return undefined;
    }
    outer = parsed.parent;
  }
  return undefined;
}

function written_callee_name(callee: ts.Expression, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(callee)) {
    return callee.text;
  }
  if (ts_.isPropertyAccessExpression(callee) && ts_.isIdentifier(callee.name)) {
    return callee.name.text;
  }
  return "";
}

function has_static(node: ts.Node, context: MarkingOneSourceFile): boolean {
  return (context.typescript.canHaveModifiers(node) ? (context.typescript.getModifiers(node) ?? []) : []).some(
    (modifier) => modifier.kind === context.typescript.SyntaxKind.StaticKeyword,
  );
}

function names_bound_by(name: ts.BindingName, into: string[], ts_: typeof ts): void {
  if (ts_.isIdentifier(name)) {
    into.push(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts_.isBindingElement(element)) {
      names_bound_by(element.name, into, ts_);
    }
  }
}
