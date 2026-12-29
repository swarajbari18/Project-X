import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks one `yield`, so it makes its two lines (table 1.4, `yield_suspended`: `gave_out`;
 * `yield_resumed`: `got_back`, `closed_early_with`, or `error`):
 *
 *     note_a_yield_resumed(place, yield note_a_yield_suspended(place, place, <the value>))
 *
 * The value goes out unchanged, and the value that comes back is handed on unchanged. A normal
 * resume records what came back at the expression; a `throw` or a `return` into the suspended
 * yield never reaches it, so the generator's own resume method records the error or the value
 * it was closed with (see `note_the_resume_of_a_suspended_yield`).
 *
 * A `yield*` is left as written: it delegates to another iterator, whose own yields this source
 * does not write, and whose closing belongs to that iterator.
 */
export function mark_a_yield_that_suspended(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (!ts_.isYieldExpression(node) || node.asteriskToken) {
    return undefined;
  }
  const place_of_the_suspended_line = remember_a_place_for_this_mark(node, "yield", "yield_suspended", context);
  const place_of_the_resumed_line = remember_a_place_for_this_mark(node, "yield", "yield_resumed", context);
  context.helper_names_used.add("run_call_inside_its_frame");
  const suspended = factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_yield_suspended",
    ),
    undefined,
    [
      factory.createNumericLiteral(place_of_the_suspended_line),
      factory.createNumericLiteral(place_of_the_resumed_line),
      node.expression ?? factory.createIdentifier("undefined"),
    ],
  );
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_yield_resumed",
    ),
    undefined,
    [
      factory.createNumericLiteral(place_of_the_resumed_line),
      factory.updateYieldExpression(node, undefined, suspended),
    ],
  );
}

function remember_a_place_for_this_mark(
  node: ts.Node,
  name: string,
  kind_word: string,
  context: MarkingOneSourceFile,
): number {
  const function_name = written_name_of_the_function_around(node, context);
  const class_name = enclosing_class_name(node, context);
  return context.remember_place({
    file: context.relative_path,
    line: Number(context.where_line_of(node)),
    function_name,
    class_name,
    name,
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
