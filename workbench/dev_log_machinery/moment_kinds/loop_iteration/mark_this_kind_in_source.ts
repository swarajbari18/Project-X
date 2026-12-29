import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a loop so every round is one line and its end is one line (table 1.4,
 * `loop_iteration`: `round`, `with`; `loop_ended`: `rounds`, `ended_by`, `rounds_recorded`):
 *
 *     {
 *       let round = 0, recorded = 0, ended_by = "<why it ends when nothing else does>",
 *           this_round_recorded = true;
 *       try {
 *         <label:> for (...) {
 *           if (!this_round_recorded) { finish_a_round_that_was_not_recorded(); }
 *           round += 1;
 *           this_round_recorded = note_a_loop_iteration(place, round, [[name, name], ...]);
 *           if (this_round_recorded) { recorded += 1; }
 *           <the body, with its return / throw / break noting what took it out>
 *         }
 *       } catch (error) {
 *         ended_by = "error";
 *         throw error;
 *       } finally {
 *         if (!this_round_recorded) { finish_a_round_that_was_not_recorded(); }
 *         note_a_loop_ended(place, round, ended_by, recorded);
 *       }
 *     }
 *
 * The try keeps the loop's end recorded however it is left - by its own condition, a `break`, a
 * `return` or an error - and the rewriting of those statements is what names the way. A round
 * over the limit stays open through the loop's own stepping and is finished at the next round
 * or at the ending (DL29; the counting is in `keep_within_the_limits.ts`).
 *
 * The iteration and the ending are marked together because a loop statement is one syntax node
 * and a node is marked by one kind: `loop_ended`'s marker marks nothing, and its folder holds
 * the data of the line written here.
 */
export function mark_a_loop_that_repeated(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  if (is_a_loop(node, ts_)) {
    // A labeled loop is marked through its outermost label, so the label keeps pointing at the
    // iteration statement (a `continue label` must stay legal).
    if (the_loop_has_a_label_above(node, ts_)) {
      return undefined;
    }
    return transform_the_loop(node as ts.IterationStatement, [], context);
  }
  if (ts_.isLabeledStatement(node) && is_a_loop(node.statement, ts_) && !is_a_labeled_statement(ts_.getOriginalNode(node).parent, ts_)) {
    const labels: ts.Identifier[] = [];
    let current: ts.Statement = node;
    while (ts_.isLabeledStatement(current)) {
      labels.push(current.label);
      current = current.statement;
    }
    if (is_a_loop(current, ts_)) {
      return transform_the_loop(current as ts.IterationStatement, labels, context);
    }
  }
  return undefined;
}

/* ---------- the loop, marked ---------- */

let loop_number = 0;

function transform_the_loop(
  loop: ts.IterationStatement,
  labels: readonly ts.Identifier[],
  context: MarkingOneSourceFile,
): ts.Block {
  const ts_ = context.typescript;
  const factory = context.factory;
  loop_number += 1;
  const number = loop_number;
  const round_name = `__wb_round_${number}`;
  const recorded_name = `__wb_rounds_recorded_${number}`;
  const ended_by_name = `__wb_ended_by_${number}`;
  const error_name = `__wb_loop_error_${number}`;
  const this_round_recorded_name = `__wb_round_recorded_${number}`;
  const place_of_a_round = remember_a_place_for_this_mark(
    loop,
    name_of_the_loop(loop, context),
    "loop_iteration",
    context,
  );
  const place_of_the_ending = remember_a_place_for_this_mark(loop, "loop", "loop_ended", context);
  context.helper_names_used.add("run_call_inside_its_frame");

  const body_statements: ts.Statement[] = ts_.isBlock(loop.statement)
    ? [...loop.statement.statements]
    : [loop.statement];
  const rewritten_statements = body_statements.map((statement) =>
    rewrite_the_way_out(statement, ended_by_name, context),
  );
  const with_pairs = loop_variables_of_the_round(loop, context);
  const round_note: ts.Statement[] = [
    // The round before this one stays open through this loop's own stepping (the incrementor
    // and the condition) and is finished here, at the start of the next round (DL29).
    factory.createIfStatement(
      factory.createPrefixUnaryExpression(
        ts_.SyntaxKind.ExclamationToken,
        factory.createIdentifier(this_round_recorded_name),
      ),
      factory.createExpressionStatement(
        factory.createCallExpression(
          factory.createPropertyAccessExpression(
            factory.createIdentifier("run_call_inside_its_frame"),
            "finish_a_round_that_was_not_recorded",
          ),
          undefined,
          [],
        ),
      ),
      undefined,
    ),
    factory.createExpressionStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(round_name),
        factory.createToken(ts_.SyntaxKind.PlusEqualsToken),
        factory.createNumericLiteral(1),
      ),
    ),
    factory.createExpressionStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(this_round_recorded_name),
        factory.createToken(ts_.SyntaxKind.EqualsToken),
        factory.createCallExpression(
          factory.createPropertyAccessExpression(
            factory.createIdentifier("run_call_inside_its_frame"),
            "note_a_loop_iteration",
          ),
          undefined,
          [
            factory.createNumericLiteral(place_of_a_round),
            factory.createIdentifier(round_name),
            with_pairs ?? factory.createArrayLiteralExpression([], false),
          ],
        ),
      ),
    ),
    factory.createIfStatement(
      factory.createIdentifier(this_round_recorded_name),
      factory.createExpressionStatement(
        factory.createBinaryExpression(
          factory.createIdentifier(recorded_name),
          factory.createToken(ts_.SyntaxKind.PlusEqualsToken),
          factory.createNumericLiteral(1),
        ),
      ),
      undefined,
    ),
  ];
  const loop_with_the_round_note = update_the_loop_body(
    loop,
    factory.createBlock([...round_note, ...rewritten_statements], true),
    ts_,
  );
  const loop_with_its_labels = labels.reduceRight<ts.Statement>(
    (statement, label) => factory.createLabeledStatement(label, statement),
    loop_with_the_round_note,
  );
  const the_default_ending =
    ts_.isForOfStatement(loop) || ts_.isForInStatement(loop)
      ? "the items ran out"
      : "the condition was false";
  return factory.createBlock(
    [
      factory.createVariableStatement(
        undefined,
        factory.createVariableDeclarationList(
          [
            factory.createVariableDeclaration(round_name, undefined, undefined, factory.createNumericLiteral(0)),
            factory.createVariableDeclaration(recorded_name, undefined, undefined, factory.createNumericLiteral(0)),
            factory.createVariableDeclaration(ended_by_name, undefined, undefined, factory.createStringLiteral(the_default_ending)),
            factory.createVariableDeclaration(this_round_recorded_name, undefined, undefined, factory.createToken(ts_.SyntaxKind.TrueKeyword)),
          ],
          ts_.NodeFlags.Let,
        ),
      ),
      factory.createTryStatement(
        factory.createBlock([loop_with_its_labels], true),
        factory.createCatchClause(
          factory.createVariableDeclaration(error_name),
          factory.createBlock(
            [
              factory.createExpressionStatement(
                factory.createBinaryExpression(
                  factory.createIdentifier(ended_by_name),
                  factory.createToken(ts_.SyntaxKind.EqualsToken),
                  factory.createStringLiteral("error"),
                ),
              ),
              // Not a written throw: the error goes on unchanged, and the call's own
              // left_from_line keeps the line of whatever really threw.
              factory.createExpressionStatement(
                factory.createCallExpression(
                  factory.createPropertyAccessExpression(
                    factory.createIdentifier("run_call_inside_its_frame"),
                    "throw_the_error_again",
                  ),
                  undefined,
                  [factory.createIdentifier(error_name)],
                ),
              ),
            ],
            true,
          ),
        ),
        factory.createBlock(
          [
            // The last round stays open through the loop's last stepping; it is finished
            // before the ending line, however the loop was left (DL29).
            factory.createIfStatement(
              factory.createPrefixUnaryExpression(
                ts_.SyntaxKind.ExclamationToken,
                factory.createIdentifier(this_round_recorded_name),
              ),
              factory.createExpressionStatement(
                factory.createCallExpression(
                  factory.createPropertyAccessExpression(
                    factory.createIdentifier("run_call_inside_its_frame"),
                    "finish_a_round_that_was_not_recorded",
                  ),
                  undefined,
                  [],
                ),
              ),
              undefined,
            ),
            factory.createExpressionStatement(
              factory.createCallExpression(
                factory.createPropertyAccessExpression(
                  factory.createIdentifier("run_call_inside_its_frame"),
                  "note_a_loop_ended",
                ),
                undefined,
                [
                  factory.createNumericLiteral(place_of_the_ending),
                  factory.createIdentifier(round_name),
                  factory.createIdentifier(ended_by_name),
                  factory.createIdentifier(recorded_name),
                ],
              ),
            ),
          ],
          true,
        ),
      ),
    ],
    true,
  );
}

function update_the_loop_body(
  loop: ts.IterationStatement,
  body: ts.Statement,
  ts_: typeof ts,
): ts.IterationStatement {
  const factory = ts_.factory;
  if (ts_.isForStatement(loop)) {
    return factory.updateForStatement(loop, loop.initializer, loop.condition, loop.incrementor, body);
  }
  if (ts_.isForOfStatement(loop)) {
    return factory.updateForOfStatement(loop, loop.awaitModifier, loop.initializer, loop.expression, body);
  }
  if (ts_.isForInStatement(loop)) {
    return factory.updateForInStatement(loop, loop.initializer, loop.expression, body);
  }
  if (ts_.isWhileStatement(loop)) {
    return factory.updateWhileStatement(loop, loop.expression, body);
  }
  return factory.updateDoStatement(loop as ts.DoStatement, body, (loop as ts.DoStatement).expression);
}

/**
 * Rewrites the statements that take the flow out of the loop, so `ended_by` names the way:
 * a `return`, a `throw`, and a `break` that leaves this loop (not one of a loop, switch or label
 * written inside it).
 */
function rewrite_the_way_out(
  statement: ts.Statement,
  ended_by_name: string,
  context: MarkingOneSourceFile,
): ts.Statement {
  const ts_ = context.typescript;
  const factory = context.factory;
  const breaks_that_leave_this_loop = new Set<ts.Node>();
  const continues_that_leave_this_loop = new Set<ts.Node>();
  const find_breaks = (node: ts.Node, nested_breakables: number, labels_seen: ReadonlySet<string>): void => {
    if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
      return;
    }
    if (ts_.isLabeledStatement(node)) {
      const labels_here = new Set(labels_seen);
      labels_here.add(node.label.text);
      find_breaks(node.statement, nested_breakables, labels_here);
      return;
    }
    if (is_a_loop(node, ts_) || ts_.isSwitchStatement(node)) {
      ts_.forEachChild(node, (child) => find_breaks(child, nested_breakables + 1, labels_seen));
      return;
    }
    if (ts_.isBreakStatement(node)) {
      if (node.label) {
        if (!labels_seen.has(node.label.text)) {
          breaks_that_leave_this_loop.add(node);
        }
      } else if (nested_breakables === 0) {
        breaks_that_leave_this_loop.add(node);
      }
      return;
    }
    if (ts_.isContinueStatement(node)) {
      // Only a labeled continue can leave this loop: it goes to a loop above it.
      if (node.label && !labels_seen.has(node.label.text)) {
        continues_that_leave_this_loop.add(node);
      }
      return;
    }
    ts_.forEachChild(node, (child) => find_breaks(child, nested_breakables, labels_seen));
  };
  find_breaks(statement, 0, new Set());
  const set_the_way = (words: string): ts.Statement =>
    factory.createExpressionStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(ended_by_name),
        factory.createToken(ts_.SyntaxKind.EqualsToken),
        factory.createStringLiteral(words),
      ),
    );
  const transformed = ts_.transform(statement, [
    (transformation) => (root: ts.Node) => {
      const visit = (node: ts.Node): ts.Node => {
        if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
          return node;
        }
        if (ts_.isReturnStatement(node)) {
          return factory.createBlock(
            [set_the_way("return"), factory.updateReturnStatement(node, node.expression)],
            true,
          );
        }
        if (ts_.isThrowStatement(node)) {
          return factory.createBlock(
            [set_the_way("error"), factory.updateThrowStatement(node, node.expression)],
            true,
          );
        }
        if (ts_.isBreakStatement(node) && breaks_that_leave_this_loop.has(node)) {
          return factory.createBlock([set_the_way("break"), node], true);
        }
        if (ts_.isContinueStatement(node) && continues_that_leave_this_loop.has(node)) {
          return factory.createBlock([set_the_way("continue"), node], true);
        }
        return ts_.visitEachChild(node, visit, transformation);
      };
      return visit(root);
    },
  ]);
  const one = transformed.transformed[0] as ts.Statement;
  transformed.dispose();
  return one;
}

/**
 * The loop's own variables for `with`, by name: what the round runs with. Only names that are
 * not declared again in the body are used, so a shadowed name is never read before it exists.
 */
function loop_variables_of_the_round(
  loop: ts.IterationStatement,
  context: MarkingOneSourceFile,
): ts.ArrayLiteralExpression | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  const initializer = ts_.isForStatement(loop)
    ? loop.initializer
    : ts_.isForOfStatement(loop) || ts_.isForInStatement(loop)
      ? loop.initializer
      : undefined;
  if (!initializer || !ts_.isVariableDeclarationList(initializer)) {
    return undefined;
  }
  const names: string[] = [];
  for (const declaration of initializer.declarations) {
    collect_bound_names(declaration.name, names, ts_);
  }
  if (names.length === 0) {
    return undefined;
  }
  const declared_in_the_body = names_declared_in_the_body(loop.statement, ts_);
  const kept = names.filter((name) => !declared_in_the_body.has(name));
  if (kept.length === 0) {
    return undefined;
  }
  return factory.createArrayLiteralExpression(
    kept.map((name) =>
      factory.createArrayLiteralExpression(
        [factory.createStringLiteral(name), factory.createIdentifier(name)],
        false,
      ),
    ),
    false,
  );
}

function collect_bound_names(name: ts.BindingName, into: string[], ts_: typeof ts): void {
  if (ts_.isIdentifier(name)) {
    into.push(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts_.isBindingElement(element)) {
      collect_bound_names(element.name, into, ts_);
    }
  }
}

/** Every name the body could declare before this note reads it (over careful, never wrong). */
function names_declared_in_the_body(statement: ts.Statement, ts_: typeof ts): Set<string> {
  const names = new Set<string>();
  const look = (node: ts.Node): void => {
    if (
      (ts_.isClassDeclaration(node) || ts_.isFunctionDeclaration(node) || ts_.isEnumDeclaration(node)) &&
      node.name
    ) {
      // Hoisted (a function) or in its block's scope before its line (a class): never read here.
      names.add(node.name.text);
      return;
    }
    if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
      return;
    }
    if (ts_.isVariableDeclaration(node)) {
      const found: string[] = [];
      collect_bound_names(node.name, found, ts_);
      for (const name of found) {
        names.add(name);
      }
    }
    if (ts_.isParameter(node) || ts_.isCatchClause(node)) {
      const binding = ts_.isParameter(node) ? node.name : node.variableDeclaration?.name;
      if (binding) {
        const found: string[] = [];
        collect_bound_names(binding, found, ts_);
        for (const name of found) {
          names.add(name);
        }
      }
    }
    ts_.forEachChild(node, look);
  };
  look(statement);
  return names;
}

/* ---------- small readings ---------- */

function is_a_loop(node: ts.Node, ts_: typeof ts): boolean {
  return (
    ts_.isForStatement(node) ||
    ts_.isForOfStatement(node) ||
    ts_.isForInStatement(node) ||
    ts_.isWhileStatement(node) ||
    ts_.isDoStatement(node)
  );
}

function is_a_labeled_statement(node: ts.Node | undefined, ts_: typeof ts): node is ts.LabeledStatement {
  return node !== undefined && ts_.isLabeledStatement(node);
}

function the_loop_has_a_label_above(node: ts.Node, ts_: typeof ts): boolean {
  const parent: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  return parent !== undefined && ts_.isLabeledStatement(parent);
}

/** The name the round line's place carries: the loop's first variable, or `loop`. */
function name_of_the_loop(loop: ts.IterationStatement, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  const initializer = ts_.isForStatement(loop)
    ? loop.initializer
    : ts_.isForOfStatement(loop) || ts_.isForInStatement(loop)
      ? loop.initializer
      : undefined;
  if (initializer && ts_.isVariableDeclarationList(initializer)) {
    const names: string[] = [];
    for (const declaration of initializer.declarations) {
      collect_bound_names(declaration.name, names, ts_);
    }
    if (names.length > 0) {
      return names.join(", ");
    }
  }
  return "loop";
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
