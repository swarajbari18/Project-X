import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a catch so it records the error it caught, and clears the call's `left_from_line`:
 * after a caught throw the function runs on, so a call that runs off its end afterwards left
 * from its last line, not from the throw.
 *
 * The catch block is marked, not the catch clause, when the clause has a binding: the clause is
 * already marked by `local_changed` for the binding's first write, and one syntax node is marked
 * by one kind. A clause with no binding has no such write, so the binding is added there.
 */
export function mark_a_catch_that_caught(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;

  if (ts_.isBlock(node)) {
    const original = ts_.getOriginalNode(node);
    const parent: ts.Node | undefined = original.parent;
    if (
      parent &&
      ts_.isCatchClause(parent) &&
      parent.variableDeclaration &&
      ts_.isIdentifier(parent.variableDeclaration.name)
    ) {
      const binding = parent.variableDeclaration.name;
      const place_number = remember_a_place_for_this_mark(node, binding.text, "caught", context);
      context.helper_names_used.add("run_call_inside_its_frame");
      return factory.updateBlock(node, [
        ...(left_from_line_reset(parent, context) ?? []),
        note_a_caught(place_number, binding.text, context),
        ...node.statements,
      ]);
    }
    return undefined;
  }

  if (ts_.isCatchClause(node) && !node.variableDeclaration) {
    next_number += 1;
    const binding_name = `__wb_caught_error_${next_number}`;
    const place_number = remember_a_place_for_this_mark(node, binding_name, "caught", context);
    context.helper_names_used.add("run_call_inside_its_frame");
    const block = factory.updateBlock(node.block, [
      ...(left_from_line_reset(node, context) ?? []),
      note_a_caught(place_number, binding_name, context),
      ...node.block.statements,
    ]);
    return factory.updateCatchClause(node, factory.createVariableDeclaration(binding_name), block);
  }
  return undefined;
}

let next_number = 0;

function note_a_caught(place_number: number, error_name: string, context: MarkingOneSourceFile): ts.Statement {
  const factory = context.factory;
  return factory.createExpressionStatement(
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "note_a_caught",
      ),
      undefined,
      [factory.createNumericLiteral(place_number), factory.createIdentifier(error_name)],
    ),
  );
}

/**
 * The statement that puts `__wb_left_from_line` back to the enclosing function's last line,
 * after a caught error. It is written only when that variable belongs to the nearest
 * function-like around the catch, which is a function the frame helper wraps; a catch inside a
 * getter, setter or constructor has no such variable of its own, and a catch outside any
 * function has none at all.
 */
function left_from_line_reset(
  clause: ts.CatchClause,
  context: MarkingOneSourceFile,
): ts.Statement[] | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  let outer: ts.Node | undefined = ts_.getOriginalNode(clause).parent;
  while (outer) {
    const parsed: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isFunctionLike(parsed)) {
      const whether_wrapped =
        ts_.isFunctionDeclaration(parsed) ||
        ts_.isMethodDeclaration(parsed) ||
        ts_.isArrowFunction(parsed) ||
        ts_.isFunctionExpression(parsed);
      if (!whether_wrapped || parsed.end < 0) {
        return undefined;
      }
      const last_line = context.source_file.getLineAndCharacterOfPosition(parsed.end).line + 1;
      return [
        factory.createExpressionStatement(
          factory.createBinaryExpression(
            factory.createIdentifier("__wb_left_from_line"),
            factory.createToken(ts_.SyntaxKind.EqualsToken),
            factory.createNumericLiteral(last_line),
          ),
        ),
      ];
    }
    outer = parsed.parent;
  }
  return undefined;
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
