import ts from "typescript";

const RUNTIME_IMPORT =
  "../dev_log_machinery/dev_log_runtime/record_dev_log_moment";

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
      if (ts.isFunctionDeclaration(node) && node.name && node.body) {
        instrumented = true;
        const where = String(
          sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        );
        const wentIn = ts.factory.createExpressionStatement(
          ts.factory.createCallExpression(
            ts.factory.createIdentifier("record_dev_log_moment"),
            undefined,
            [
              ts.factory.createStringLiteral("function_went_in"),
              ts.factory.createObjectLiteralExpression([
                ts.factory.createPropertyAssignment(
                  "name",
                  ts.factory.createStringLiteral(node.name.text),
                ),
              ]),
              ts.factory.createStringLiteral(where),
            ],
          ),
        );
        if (ts.isBlock(node.body)) {
          const body = ts.factory.updateBlock(node.body, [
            wentIn,
            ...node.body.statements,
          ]);
          return ts.factory.updateFunctionDeclaration(
            node,
            node.modifiers,
            node.asteriskToken,
            node.name,
            node.typeParameters,
            node.parameters,
            node.type,
            body,
          );
        }
      }
      return ts.visitEachChild(node, visit, context);
    };
    return (file) => ts.visitNode(file, visit) as ts.SourceFile;
  };
  const result = ts.transform(sourceFile, [transformer]);
  const printer = ts.createPrinter();
  let output = printer.printFile(result.transformed[0]);
  result.dispose();
  if (instrumented) {
    const importLine = `import { record_dev_log_moment } from "${RUNTIME_IMPORT}";\n`;
    if (!output.includes("record_dev_log_moment")) {
      output = importLine + output;
    } else if (!output.includes("import { record_dev_log_moment }")) {
      output = importLine + output;
    }
  }
  return output;
}