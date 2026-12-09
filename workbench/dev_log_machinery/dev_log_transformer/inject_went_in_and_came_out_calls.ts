import ts from "typescript";

const RUNTIME_IMPORT =
  "../dev_log_machinery/dev_log_runtime/record_dev_log_moment";

function build_record_dev_log_moment_statement(
  moment_kind: "function_went_in" | "function_came_out",
  function_name: string,
  where_line: string,
): ts.ExpressionStatement {
  return ts.factory.createExpressionStatement(
    ts.factory.createCallExpression(
      ts.factory.createIdentifier("record_dev_log_moment"),
      undefined,
      [
        ts.factory.createStringLiteral(moment_kind),
        ts.factory.createObjectLiteralExpression([
          ts.factory.createPropertyAssignment(
            "name",
            ts.factory.createStringLiteral(function_name),
          ),
        ]),
        ts.factory.createStringLiteral(where_line),
      ],
    ),
  );
}

function wrap_function_body_with_went_in_and_came_out(
  body: ts.Block,
  function_name: string,
  where_line: string,
): ts.Block {
  const went_in = build_record_dev_log_moment_statement(
    "function_went_in",
    function_name,
    where_line,
  );
  const came_out = build_record_dev_log_moment_statement(
    "function_came_out",
    function_name,
    where_line,
  );
  const try_finally = ts.factory.createTryStatement(
    ts.factory.createBlock(body.statements, true),
    undefined,
    ts.factory.createBlock([came_out], true),
  );
  return ts.factory.createBlock([went_in, try_finally], true);
}

/**
 * Compile-time stamps for watched function declarations: entered and returned.
 * Phase A minimum: function_went_in + function_came_out only.
 */
export function inject_went_in_and_came_out_calls(
  relativePath: string,
  sourceText: string,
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
      const visited = ts.visitEachChild(node, visit, context);
      if (
        ts.isFunctionDeclaration(visited) &&
        visited.name &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const where_line = String(
          sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        );
        const wrapped_body = wrap_function_body_with_went_in_and_came_out(
          visited.body,
          visited.name.text,
          where_line,
        );
        return ts.factory.updateFunctionDeclaration(
          visited,
          visited.modifiers,
          visited.asteriskToken,
          visited.name,
          visited.typeParameters,
          visited.parameters,
          visited.type,
          wrapped_body,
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
    const importLine = `import { record_dev_log_moment } from "${RUNTIME_IMPORT}";\n`;
    if (!output.includes("import { record_dev_log_moment }")) {
      output = importLine + output;
    }
  }
  return output;
}
