import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a `throw` statement: its expression is recorded by the runtime and thrown unchanged,
 * so the error keeps its identity, its stack and its class:
 *
 *     throw note_a_threw(place, <the expression>)
 *
 * The line is made before the throw, so it stands before the call's came-out line (the offline
 * check of this piece reads that order).
 */
export function mark_a_throw(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (!ts_.isThrowStatement(node)) {
    return undefined;
  }
  const place_number = remember_a_place_for_this_mark(
    node,
    written_text_of(node.expression, context) || "throw",
    "threw",
    context,
  );
  context.helper_names_used.add("run_call_inside_its_frame");
  return factory.updateThrowStatement(
    node,
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "note_a_threw",
      ),
      undefined,
      [factory.createNumericLiteral(place_number), node.expression],
    ),
  );
}

/** The text as written, read from the parsed node so a rebuilt node still answers. */
function written_text_of(node: ts.Node, context: MarkingOneSourceFile): string {
  try {
    const original = context.typescript.getOriginalNode(node);
    if (original.pos >= 0) {
      return original.getText(context.source_file).replace(/\s+/g, " ").trim();
    }
  } catch {
    // No written text: the caller uses its own fallback.
  }
  return "";
}

function remember_a_place_for_this_mark(
  node: ts.Node,
  name: string,
  kind_word: string,
  context: MarkingOneSourceFile,
): number {
  const function_name = written_name_of_the_function_around(node, context);
  const class_name = enclosing_class_name(node, context);
  const short_name = name.length > 40 ? `${name.slice(0, 37)}...` : name;
  return context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name,
    class_name,
    name: short_name,
    kind_word,
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
}

function written_name_of_the_function_around(node: ts.Node, context: MarkingOneSourceFile): string {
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
