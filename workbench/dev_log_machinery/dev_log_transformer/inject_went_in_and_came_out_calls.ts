import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const WORKBENCH_PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

type MomentKind =
  | "function_went_in"
  | "function_came_out"
  | "constructor_born"
  | "getter_read"
  | "setter_write"
  | "threw"
  | "await_suspended"
  | "yield_suspended"
  | "branch_taken"
  | "loop_iteration"
  | "local_changed";

function import_specifier_for_record_dev_log_moment(
  relativePath: string,
  consumerRootAbsolute: string | undefined,
): string {
  if (!consumerRootAbsolute) {
    const depth = relativePath.split("/").filter(Boolean).length - 1;
    const ups = depth <= 0 ? ".." : Array(depth + 1).fill("..").join("/");
    return `${ups}/dev_log_machinery/dev_log_runtime/record_dev_log_moment`;
  }
  const fromDir = path.dirname(path.join(consumerRootAbsolute, relativePath));
  const target = path.join(
    WORKBENCH_PACKAGE_ROOT,
    "dev_log_machinery/dev_log_runtime/record_dev_log_moment",
  );
  let rel = path.relative(fromDir, target).split(path.sep).join("/");
  if (!rel.startsWith(".")) {
    rel = `./${rel}`;
  }
  return rel;
}

function build_record_call(
  moment_kind: MomentKind,
  payloadProps: ts.ObjectLiteralElementLike[],
  where_line: string,
): ts.ExpressionStatement {
  return ts.factory.createExpressionStatement(
    ts.factory.createCallExpression(
      ts.factory.createIdentifier("record_dev_log_moment"),
      undefined,
      [
        ts.factory.createStringLiteral(moment_kind),
        ts.factory.createObjectLiteralExpression(payloadProps),
        ts.factory.createStringLiteral(where_line),
      ],
    ),
  );
}

function name_payload(function_name: string): ts.ObjectLiteralElementLike[] {
  return [
    ts.factory.createPropertyAssignment(
      "name",
      ts.factory.createStringLiteral(function_name),
    ),
  ];
}

function wrap_block_with_went_in_came_out_and_threw(
  body: ts.Block,
  function_name: string,
  where_line: string,
): ts.Block {
  const went_in = build_record_call(
    "function_went_in",
    name_payload(function_name),
    where_line,
  );
  const came_out = build_record_call(
    "function_came_out",
    name_payload(function_name),
    where_line,
  );
  const threw = build_record_call(
    "threw",
    name_payload(function_name),
    where_line,
  );
  const catch_clause = ts.factory.createCatchClause(
    ts.factory.createVariableDeclaration(
      ts.factory.createIdentifier("_workbench_injected_error"),
    ),
    ts.factory.createBlock(
      [
        threw,
        ts.factory.createThrowStatement(
          ts.factory.createIdentifier("_workbench_injected_error"),
        ),
      ],
      true,
    ),
  );
  const try_finally = ts.factory.createTryStatement(
    ts.factory.createBlock(body.statements, true),
    catch_clause,
    ts.factory.createBlock([came_out], true),
  );
  return ts.factory.createBlock([went_in, try_finally], true);
}

function ensure_block_body(
  body: ts.ConciseBody,
  function_name: string,
  where_line: string,
): ts.Block {
  if (ts.isBlock(body)) {
    return wrap_block_with_went_in_came_out_and_threw(
      body,
      function_name,
      where_line,
    );
  }
  const return_stmt = ts.factory.createReturnStatement(body);
  return wrap_block_with_went_in_came_out_and_threw(
    ts.factory.createBlock([return_stmt], true),
    function_name,
    where_line,
  );
}

function line_of(sourceFile: ts.SourceFile, node: ts.Node): string {
  return String(
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line +
      1,
  );
}

/**
 * Compile-time stamps for the full DL25 moment catalog on watched TypeScript.
 * Covers functions, methods, constructors, getters/setters, awaits, yields,
 * branches, loops, local assignments, and threw on exit paths.
 */
export function inject_went_in_and_came_out_calls(
  relativePath: string,
  sourceText: string,
  options?: { consumer_root_absolute?: string },
): string {
  const sourceFile = ts.createSourceFile(
    relativePath,
    sourceText,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  let instrumented = false;

  const transformer: ts.TransformerFactory<ts.SourceFile> = (context) => {
    const visit: ts.Visitor = (node) => {
      // Capture line numbers from the original node before descending.
      const where_line = line_of(sourceFile, node);

      if (ts.isAwaitExpression(node)) {
        instrumented = true;
        const visited_expr = ts.visitNode(
          node.expression,
          visit,
        ) as ts.Expression;
        const call = ts.factory.createCallExpression(
          ts.factory.createIdentifier("record_dev_log_moment"),
          undefined,
          [
            ts.factory.createStringLiteral("await_suspended"),
            ts.factory.createObjectLiteralExpression([]),
            ts.factory.createStringLiteral(where_line),
          ],
        );
        const awaited = ts.factory.updateAwaitExpression(node, visited_expr);
        return ts.factory.createCommaListExpression([call, awaited]);
      }

      if (ts.isYieldExpression(node)) {
        instrumented = true;
        const visited_expr = node.expression
          ? (ts.visitNode(node.expression, visit) as ts.Expression)
          : undefined;
        const call = ts.factory.createCallExpression(
          ts.factory.createIdentifier("record_dev_log_moment"),
          undefined,
          [
            ts.factory.createStringLiteral("yield_suspended"),
            ts.factory.createObjectLiteralExpression([]),
            ts.factory.createStringLiteral(where_line),
          ],
        );
        const yielded = ts.factory.updateYieldExpression(
          node,
          node.asteriskToken,
          visited_expr,
        );
        return ts.factory.createCommaListExpression([call, yielded]);
      }

      if (ts.isIfStatement(node)) {
        instrumented = true;
        const visited_then = ts.visitNode(node.thenStatement, visit) as ts.Statement;
        const visited_else = node.elseStatement
          ? (ts.visitNode(node.elseStatement, visit) as ts.Statement)
          : undefined;
        const then_branch = build_record_call(
          "branch_taken",
          [
            ts.factory.createPropertyAssignment(
              "branch",
              ts.factory.createStringLiteral("if"),
            ),
          ],
          where_line,
        );
        const else_branch = build_record_call(
          "branch_taken",
          [
            ts.factory.createPropertyAssignment(
              "branch",
              ts.factory.createStringLiteral("else"),
            ),
          ],
          where_line,
        );
        const then_block = ts.isBlock(visited_then)
          ? ts.factory.updateBlock(visited_then, [
              then_branch,
              ...visited_then.statements,
            ])
          : ts.factory.createBlock([then_branch, visited_then], true);
        let else_block: ts.Statement | undefined = visited_else;
        if (visited_else) {
          else_block = ts.isBlock(visited_else)
            ? ts.factory.updateBlock(visited_else, [
                else_branch,
                ...visited_else.statements,
              ])
            : ts.factory.createBlock([else_branch, visited_else], true);
        }
        return ts.factory.updateIfStatement(
          node,
          ts.visitNode(node.expression, visit) as ts.Expression,
          then_block,
          else_block,
        );
      }

      if (
        ts.isForStatement(node) ||
        ts.isForOfStatement(node) ||
        ts.isForInStatement(node) ||
        ts.isWhileStatement(node) ||
        ts.isDoStatement(node)
      ) {
        instrumented = true;
        const loop_mark = build_record_call(
          "loop_iteration",
          [
            ts.factory.createPropertyAssignment(
              "loop",
              ts.factory.createStringLiteral(node.kind.toString()),
            ),
          ],
          where_line,
        );
        const visited_statement = ts.visitNode(
          node.statement,
          visit,
        ) as ts.Statement;
        const body_block = ts.isBlock(visited_statement)
          ? ts.factory.updateBlock(visited_statement, [
              loop_mark,
              ...visited_statement.statements,
            ])
          : ts.factory.createBlock([loop_mark, visited_statement], true);

        if (ts.isForStatement(node)) {
          return ts.factory.updateForStatement(
            node,
            node.initializer
              ? (ts.visitNode(node.initializer, visit) as typeof node.initializer)
              : undefined,
            node.condition
              ? (ts.visitNode(node.condition, visit) as ts.Expression)
              : undefined,
            node.incrementor
              ? (ts.visitNode(node.incrementor, visit) as ts.Expression)
              : undefined,
            body_block,
          );
        }
        if (ts.isForOfStatement(node)) {
          return ts.factory.updateForOfStatement(
            node,
            node.awaitModifier,
            ts.visitNode(node.initializer, visit) as typeof node.initializer,
            ts.visitNode(node.expression, visit) as ts.Expression,
            body_block,
          );
        }
        if (ts.isForInStatement(node)) {
          return ts.factory.updateForInStatement(
            node,
            ts.visitNode(node.initializer, visit) as typeof node.initializer,
            ts.visitNode(node.expression, visit) as ts.Expression,
            body_block,
          );
        }
        if (ts.isWhileStatement(node)) {
          return ts.factory.updateWhileStatement(
            node,
            ts.visitNode(node.expression, visit) as ts.Expression,
            body_block,
          );
        }
        return ts.factory.updateDoStatement(
          node,
          body_block,
          ts.visitNode(node.expression, visit) as ts.Expression,
        );
      }

      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left)
      ) {
        instrumented = true;
        const visited_right = ts.visitNode(
          node.right,
          visit,
        ) as ts.Expression;
        const assign = ts.factory.updateBinaryExpression(
          node,
          node.left,
          node.operatorToken,
          visited_right,
        );
        const local = ts.factory.createCallExpression(
          ts.factory.createIdentifier("record_dev_log_moment"),
          undefined,
          [
            ts.factory.createStringLiteral("local_changed"),
            ts.factory.createObjectLiteralExpression([
              ts.factory.createPropertyAssignment(
                "name",
                ts.factory.createStringLiteral(node.left.text),
              ),
            ]),
            ts.factory.createStringLiteral(where_line),
          ],
        );
        return ts.factory.createCommaListExpression([assign, local]);
      }

      const visited = ts.visitEachChild(node, visit, context);

      if (
        ts.isFunctionDeclaration(visited) &&
        visited.name &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        return ts.factory.updateFunctionDeclaration(
          visited,
          visited.modifiers,
          visited.asteriskToken,
          visited.name,
          visited.typeParameters,
          visited.parameters,
          visited.type,
          wrap_block_with_went_in_came_out_and_threw(
            visited.body,
            visited.name.text,
            where_line,
          ),
        );
      }

      if (
        ts.isMethodDeclaration(visited) &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const method_name = visited.name.getText(sourceFile);
        return ts.factory.updateMethodDeclaration(
          visited,
          visited.modifiers,
          visited.asteriskToken,
          visited.name,
          visited.questionToken,
          visited.typeParameters,
          visited.parameters,
          visited.type,
          wrap_block_with_went_in_came_out_and_threw(
            visited.body,
            method_name,
            where_line,
          ),
        );
      }

      if (
        ts.isConstructorDeclaration(visited) &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const statements = [...visited.body.statements];
        let insert_at = 0;
        if (
          statements[0] &&
          ts.isExpressionStatement(statements[0]) &&
          ts.isCallExpression(statements[0].expression) &&
          statements[0].expression.expression.kind ===
            ts.SyntaxKind.SuperKeyword
        ) {
          insert_at = 1;
        }
        const born = build_record_call(
          "constructor_born",
          name_payload("constructor"),
          where_line,
        );
        const threw = build_record_call(
          "threw",
          name_payload("constructor"),
          where_line,
        );
        statements.splice(insert_at, 0, born);
        const catch_clause = ts.factory.createCatchClause(
          ts.factory.createVariableDeclaration(
            ts.factory.createIdentifier("_workbench_injected_error"),
          ),
          ts.factory.createBlock(
            [
              threw,
              ts.factory.createThrowStatement(
                ts.factory.createIdentifier("_workbench_injected_error"),
              ),
            ],
            true,
          ),
        );
        const try_body = ts.factory.createTryStatement(
          ts.factory.createBlock(statements, true),
          catch_clause,
          undefined,
        );
        return ts.factory.updateConstructorDeclaration(
          visited,
          visited.modifiers,
          visited.parameters,
          ts.factory.createBlock([try_body], true),
        );
      }

      if (
        ts.isVariableDeclaration(visited) &&
        visited.initializer &&
        ts.isArrowFunction(visited.initializer) &&
        ts.isIdentifier(visited.name)
      ) {
        instrumented = true;
        const arrow = visited.initializer;
        const wrapped = ts.factory.updateArrowFunction(
          arrow,
          arrow.modifiers,
          arrow.typeParameters,
          arrow.parameters,
          arrow.type,
          arrow.equalsGreaterThanToken,
          ensure_block_body(arrow.body, visited.name.text, where_line),
        );
        return ts.factory.updateVariableDeclaration(
          visited,
          visited.name,
          visited.exclamationToken,
          visited.type,
          wrapped,
        );
      }

      if (
        ts.isGetAccessorDeclaration(visited) &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const accessor_name = visited.name.getText(sourceFile);
        const getter_read = build_record_call(
          "getter_read",
          name_payload(accessor_name),
          where_line,
        );
        return ts.factory.updateGetAccessorDeclaration(
          visited,
          visited.modifiers,
          visited.name,
          visited.parameters,
          visited.type,
          wrap_block_with_went_in_came_out_and_threw(
            ts.factory.createBlock(
              [getter_read, ...visited.body.statements],
              true,
            ),
            accessor_name,
            where_line,
          ),
        );
      }

      if (
        ts.isSetAccessorDeclaration(visited) &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const accessor_name = visited.name.getText(sourceFile);
        const setter_write = build_record_call(
          "setter_write",
          name_payload(accessor_name),
          where_line,
        );
        return ts.factory.updateSetAccessorDeclaration(
          visited,
          visited.modifiers,
          visited.name,
          visited.parameters,
          wrap_block_with_went_in_came_out_and_threw(
            ts.factory.createBlock(
              [setter_write, ...visited.body.statements],
              true,
            ),
            accessor_name,
            where_line,
          ),
        );
      }

      return visited;
    };
    return (file) => ts.visitNode(file, visit) as ts.SourceFile;
  };

  const result = ts.transform(sourceFile, [transformer]);
  const printer = ts.createPrinter();
  let output = printer.printFile(result.transformed[0]);
  result.dispose();
  if (instrumented) {
    const import_path = import_specifier_for_record_dev_log_moment(
      relativePath,
      options?.consumer_root_absolute,
    );
    const importLine = `import { record_dev_log_moment } from "${import_path}";\n`;
    if (!output.includes("import { record_dev_log_moment }")) {
      output = importLine + output;
    }
  }
  return output;
}
