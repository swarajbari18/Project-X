import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks a `try` that has a `finally`, so the finally's line says what it ran after (table 1.4,
 * `finally_ran`: `ran_after` - the end of the block, a return, or an error):
 *
 *     {
 *       let way = "the end of the block";
 *       try {
 *         try { <the try block, its return and throw noting the way> }
 *         catch (error) { way = "an error"; throw error; }
 *       } catch (error) {
 *         way = "the end of the block";
 *         try { <the catch block, its return and throw noting the way> }
 *         catch (error) { way = "an error"; throw error; }
 *       } finally {
 *         note_a_finally_ran(place, way);
 *         <the finally block>
 *       }
 *     }
 *
 * The rewritten returns and throws set the way before they leave; a catch puts it back to the
 * end of the block, because the error was handled; an error leaving either block is named
 * before it goes on. The finally still runs exactly when the language runs it, and the product
 * keeps its own return, throw and error.
 */
export function mark_a_finally_that_ran(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (!ts_.isTryStatement(node) || !node.finallyBlock) {
    return undefined;
  }
  next_number += 1;
  const number = next_number;
  const way_name = `__wb_finally_way_${number}`;
  const error_name = `__wb_finally_error_${number}`;
  const place_number = remember_a_place_for_this_mark(node.finallyBlock, "finally", "finally_ran", context);
  context.helper_names_used.add("run_call_inside_its_frame");

  const set_the_way = (words: string): ts.Statement =>
    factory.createExpressionStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(way_name),
        factory.createToken(ts_.SyntaxKind.EqualsToken),
        factory.createStringLiteral(words),
      ),
    );
  const name_an_error_leaving = (block: ts.Block): ts.Block =>
    factory.createBlock(
      [
        factory.createTryStatement(
          rewrite_the_block(block, way_name, context),
          factory.createCatchClause(
            factory.createVariableDeclaration(error_name),
            factory.createBlock(
              [set_the_way("an error"), throw_the_error_again(error_name, context)],
              true,
            ),
          ),
          undefined,
        ),
      ],
      true,
    );
  const the_catch = node.catchClause
    ? factory.updateCatchClause(
        node.catchClause,
        node.catchClause.variableDeclaration,
        name_an_error_leaving_with_the_way_put_back(
          node.catchClause.block,
          way_name,
          error_name,
          set_the_way,
          context,
        ),
      )
    : undefined;
  const the_finally = factory.updateBlock(node.finallyBlock, [
    factory.createExpressionStatement(
      factory.createCallExpression(
        factory.createPropertyAccessExpression(
          factory.createIdentifier("run_call_inside_its_frame"),
          "note_a_finally_ran",
        ),
        undefined,
        [factory.createNumericLiteral(place_number), factory.createIdentifier(way_name)],
      ),
    ),
    ...node.finallyBlock.statements,
  ]);
  return factory.createBlock(
    [
      factory.createVariableStatement(
        undefined,
        factory.createVariableDeclarationList(
          [
            factory.createVariableDeclaration(
              way_name,
              undefined,
              undefined,
              factory.createStringLiteral("the end of the block"),
            ),
          ],
          ts_.NodeFlags.Let,
        ),
      ),
      factory.createTryStatement(
        name_an_error_leaving(node.tryBlock),
        the_catch,
        the_finally,
      ),
    ],
    true,
  );
}

let next_number = 0;

/** The catch block: the way is put back to the end, then its own leaving is noted. */
function name_an_error_leaving_with_the_way_put_back(
  block: ts.Block,
  way_name: string,
  error_name: string,
  set_the_way: (words: string) => ts.Statement,
  context: MarkingOneSourceFile,
): ts.Block {
  const factory = context.factory;
  return factory.createBlock(
    [
      set_the_way("the end of the block"),
      factory.createTryStatement(
        rewrite_the_block(block, way_name, context),
        factory.createCatchClause(
          factory.createVariableDeclaration(error_name),
          factory.createBlock(
            [set_the_way("an error"), throw_the_error_again(error_name, context)],
            true,
          ),
        ),
        undefined,
      ),
    ],
    true,
  );
}

/**
 * The error goes on unchanged through the runtime, not through a written `throw` of the marked
 * code: a written one would be given the marked function's line as its own.
 */
function throw_the_error_again(error_name: string, context: MarkingOneSourceFile): ts.Statement {
  const factory = context.factory;
  return factory.createExpressionStatement(
    factory.createCallExpression(
      factory.createPropertyAccessExpression(
        factory.createIdentifier("run_call_inside_its_frame"),
        "throw_the_error_again",
      ),
      undefined,
      [factory.createIdentifier(error_name)],
    ),
  );
}

/** The block with its own returns and throws setting the way before they leave. */
function rewrite_the_block(
  block: ts.Block,
  way_name: string,
  context: MarkingOneSourceFile,
): ts.Block {
  const ts_ = context.typescript;
  const factory = context.factory;
  const set_the_way = (words: string): ts.Statement =>
    factory.createExpressionStatement(
      factory.createBinaryExpression(
        factory.createIdentifier(way_name),
        factory.createToken(ts_.SyntaxKind.EqualsToken),
        factory.createStringLiteral(words),
      ),
    );
  const transformed = ts_.transform(block, [
    (transformation) => (root: ts.Node) => {
      const visit = (node: ts.Node): ts.Node => {
        if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
          return node;
        }
        if (ts_.isReturnStatement(node)) {
          return factory.createBlock(
            [set_the_way("a return"), factory.updateReturnStatement(node, node.expression)],
            true,
          );
        }
        if (ts_.isThrowStatement(node)) {
          return factory.createBlock(
            [set_the_way("an error"), factory.updateThrowStatement(node, node.expression)],
            true,
          );
        }
        return ts_.visitEachChild(node, visit, transformation);
      };
      return visit(root);
    },
  ]);
  const rewritten = transformed.transformed[0] as ts.Block;
  transformed.dispose();
  return rewritten;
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
