import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a setter's body so every write through it is one recorded line.
 *
 * The body runs inside an arrow closure, so `this`, `arguments`, `super` and `new.target` keep
 * the meaning they had in the setter. The inputs are read once, when the setter is entered, and
 * the helper writes the line inside the call that ran the setter: a setter opens no call of its
 * own (table 1.4). A setter that throws still throws the same error to its writer, and its line
 * ends by error.
 */
export function mark_a_setter_that_was_written(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (!ts_.isSetAccessorDeclaration(node) || !node.body) {
    return undefined;
  }
  const class_name = enclosing_class_name(node, context);
  const setter_name = written_name_of(node.name, context);
  const place_number = context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name: setter_name,
    class_name,
    name: class_name ? `${class_name}.${setter_name}` : setter_name,
    kind_word: "setter_write",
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
  const given_pairs = factory.createArrayLiteralExpression(
    given_names.map((name) =>
      factory.createArrayLiteralExpression(
        [factory.createStringLiteral(name), factory.createIdentifier(name)],
        false,
      ),
    ),
    false,
  );
  const write_it = factory.createArrowFunction(
    undefined,
    undefined,
    [],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    factory.createBlock([...node.body.statements], true),
  );
  const line = factory.createExpressionStatement(
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "note_a_setter_write",
      ),
      undefined,
      [
        factory.createNumericLiteral(place_number),
        factory.createThis(),
        given_pairs,
        write_it,
      ],
    ),
  );
  return factory.updateSetAccessorDeclaration(
    node,
    node.modifiers,
    node.name,
    node.parameters,
    factory.createBlock([line], true),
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

function written_name_of(name: ts.PropertyName, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(name) || ts_.isPrivateIdentifier(name) || ts_.isStringLiteral(name) || ts_.isNumericLiteral(name)) {
    return name.text;
  }
  return name.getText(context.source_file);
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
