import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a branch and the way it took (table 1.4, `branch_taken`):
 *
 * - A `switch` statement: its discriminant is kept once, and each clause notes the way it took
 *   the first time a clause is entered - the matched case's text, or `default`. Fallthrough
 *   enters the next clause with the way already set, so one switch decision makes one line.
 * - A `?:` conditional expression: the condition is evaluated once by the runtime helper, its
 *   value copied, and the taken branch runs in its own thunk, so laziness is kept. A branch
 *   holding an `await` or `yield` is left as written: a thunk would move it out of its context.
 *   A conditional used where the language keeps a reference (a callee, `delete`, an assignment's
 *   left, `++`) is left as written too: a call's answer is a value, not a reference.
 */
export function mark_a_branch_that_was_taken(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  if (ts_.isSwitchStatement(node)) {
    return mark_a_switch(node, context);
  }
  if (ts_.isConditionalExpression(node)) {
    return mark_a_conditional_expression(node, context);
  }
  return undefined;
}

/* ---------- a switch statement ---------- */

let switch_number = 0;

function mark_a_switch(node: ts.SwitchStatement, context: MarkingOneSourceFile): ts.Node {
  const ts_ = context.typescript;
  const factory = context.factory;
  switch_number += 1;
  const number = switch_number;
  const value_name = `__wb_branch_value_${number}`;
  const way_name = `__wb_branch_way_${number}`;
  const place_number = remember_a_place_for_this_mark(
    node,
    written_text_of(node.expression, context) || "switch",
    "branch_taken",
    context,
  );
  context.helper_names_used.add("run_call_inside_its_frame");
  const note_the_branch = (): ts.Statement =>
    factory.createExpressionStatement(
      factory.createCallExpression(
        factory.createPropertyAccessExpression(
          factory.createIdentifier("run_call_inside_its_frame"),
          "note_a_branch_taken",
        ),
        undefined,
        [
          factory.createNumericLiteral(place_number),
          factory.createIdentifier(value_name),
          factory.createIdentifier(way_name),
        ],
      ),
    );
  const clauses = node.caseBlock.clauses.map((clause) => {
    const way_text = ts_.isDefaultClause(clause)
      ? "default"
      : written_text_of(clause.expression, context) || "a case";
    // The first clause entered is the way taken; a later clause reached by fallthrough keeps it.
    const note_the_first_clause_entered = factory.createIfStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(way_name),
        factory.createToken(ts_.SyntaxKind.EqualsEqualsEqualsToken),
        factory.createIdentifier("undefined"),
      ),
      factory.createBlock(
        [
          factory.createExpressionStatement(
            factory.createBinaryExpression(
              factory.createIdentifier(way_name),
              factory.createToken(ts_.SyntaxKind.EqualsToken),
              factory.createStringLiteral(way_text),
            ),
          ),
          note_the_branch(),
        ],
        true,
      ),
    );
    return ts_.isDefaultClause(clause)
      ? factory.updateDefaultClause(clause, [note_the_first_clause_entered, ...clause.statements])
      : factory.updateCaseClause(clause, clause.expression, [note_the_first_clause_entered, ...clause.statements]);
  });
  return factory.createBlock(
    [
      factory.createVariableStatement(
        undefined,
        factory.createVariableDeclarationList(
          [factory.createVariableDeclaration(way_name)],
          ts_.NodeFlags.Let,
        ),
      ),
      factory.createVariableStatement(
        undefined,
        factory.createVariableDeclarationList(
          [factory.createVariableDeclaration(value_name, undefined, undefined, node.expression)],
          ts_.NodeFlags.Const,
        ),
      ),
      factory.updateSwitchStatement(
        node,
        factory.createIdentifier(value_name),
        factory.updateCaseBlock(node.caseBlock, clauses),
      ),
    ],
    true,
  );
}

/* ---------- a conditional expression ---------- */

function mark_a_conditional_expression(
  node: ts.ConditionalExpression,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (holds_await_or_yield(node.whenTrue, ts_) || holds_await_or_yield(node.whenFalse, ts_)) {
    return undefined;
  }
  if (the_conditional_is_used_as_a_reference(node, ts_)) {
    return undefined;
  }
  const place_number = remember_a_place_for_this_mark(
    node,
    written_text_of(node.condition, context) || "?",
    "branch_taken",
    context,
  );
  context.helper_names_used.add("run_call_inside_its_frame");
  const one_branch = (branch: ts.Expression): ts.ArrowFunction =>
    factory.createArrowFunction(
      undefined,
      undefined,
      [],
      undefined,
      factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
      branch,
    );
  return factory.createCallExpression(
    factory.createPropertyAccessExpression(
      factory.createIdentifier("run_call_inside_its_frame"),
      "note_a_conditional_branch",
    ),
    undefined,
    [
      factory.createNumericLiteral(place_number),
      node.condition,
      one_branch(node.whenTrue),
      one_branch(node.whenFalse),
    ],
  );
}

/**
 * Whether the value of this conditional is used as a reference: called, deleted, assigned to, or
 * incremented. A helper returns a value, which answers the same for every other use.
 */
function the_conditional_is_used_as_a_reference(
  node: ts.ConditionalExpression,
  ts_: typeof ts,
): boolean {
  const parent: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  if (!parent) {
    return false;
  }
  if (ts_.isCallExpression(parent) && parent.expression === ts_.getOriginalNode(node)) {
    return true;
  }
  if (ts_.isTaggedTemplateExpression(parent) && parent.tag === ts_.getOriginalNode(node)) {
    return true;
  }
  if (ts_.isDeleteExpression(parent)) {
    return true;
  }
  if (ts_.isBinaryExpression(parent) && parent.left === ts_.getOriginalNode(node)) {
    const kind = parent.operatorToken.kind;
    return (
      kind === ts_.SyntaxKind.EqualsToken ||
      (kind >= ts_.SyntaxKind.PlusEqualsToken && kind <= ts_.SyntaxKind.QuestionQuestionEqualsToken)
    );
  }
  if (
    (ts_.isPrefixUnaryExpression(parent) || ts_.isPostfixUnaryExpression(parent)) &&
    parent.operand === ts_.getOriginalNode(node) &&
    (parent.operator === ts_.SyntaxKind.PlusPlusToken || parent.operator === ts_.SyntaxKind.MinusMinusToken)
  ) {
    return true;
  }
  return false;
}

/* ---------- small readings of the source ---------- */

/** Whether this expression holds an `await` or `yield` of the product (one in a nested function is not counted). */
function holds_await_or_yield(node: ts.Node, ts_: typeof ts): boolean {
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
