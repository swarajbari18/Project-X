import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a getter's body so every read of it is one recorded line.
 *
 * The body runs inside an arrow closure, so `this`, `arguments`, `super` and `new.target` keep
 * the meaning they had in the getter. The helper writes the line inside the call that read the
 * getter: a getter opens no call of its own (table 1.4). A getter that throws still throws the
 * same error to its reader, and its line ends by error.
 */
export function mark_a_getter_that_was_read(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (!ts_.isGetAccessorDeclaration(node) || !node.body) {
    return undefined;
  }
  const class_name = enclosing_class_name(node, context);
  const getter_name = written_name_of(node.name, context);
  const place_number = context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name: getter_name,
    class_name,
    name: class_name ? `${class_name}.${getter_name}` : getter_name,
    kind_word: "getter_read",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
  context.helper_names_used.add("run_call_inside_its_frame");
  const read_it = factory.createArrowFunction(
    undefined,
    undefined,
    [],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    factory.createBlock([...node.body.statements], true),
  );
  const line = factory.createReturnStatement(
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "note_a_getter_read",
      ),
      undefined,
      [factory.createNumericLiteral(place_number), factory.createThis(), read_it],
    ),
  );
  return factory.updateGetAccessorDeclaration(
    node,
    node.modifiers,
    node.name,
    node.parameters,
    node.type,
    factory.createBlock([line], true),
  );
}

/** The class or object literal around this node, by the parsed node's own chain. */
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

function written_name_of(name: ts.PropertyName, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  if (ts_.isIdentifier(name) || ts_.isPrivateIdentifier(name) || ts_.isStringLiteral(name) || ts_.isNumericLiteral(name)) {
    return name.text;
  }
  return name.getText(context.source_file);
}
