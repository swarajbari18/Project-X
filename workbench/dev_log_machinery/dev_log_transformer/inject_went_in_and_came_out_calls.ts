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

/**
 * The added hook imports are written the way the original file would reach each hook, like
 * every other import in the text the injector returns. `write_instrumented_source_tree.ts` then
 * rewrites every relative import that leaves the consumer root (these included) so it
 * reaches the same file from the logged copy, which sits one folder deeper. This function
 * never decides the path the copy uses.
 */
function import_specifier_for_runtime_file(
  runtime_file_without_extension: string,
  relativePath: string,
  consumerRootAbsolute: string | undefined,
): string {
  if (!consumerRootAbsolute) {
    const depth = relativePath.split("/").filter(Boolean).length - 1;
    const ups = depth <= 0 ? ".." : Array(depth + 1).fill("..").join("/");
    return `${ups}/dev_log_machinery/dev_log_runtime/${runtime_file_without_extension}`;
  }
  const fromDir = path.dirname(path.join(consumerRootAbsolute, relativePath));
  const target = path.join(
    WORKBENCH_PACKAGE_ROOT,
    "dev_log_machinery/dev_log_runtime",
    runtime_file_without_extension,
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

function name_and_part_payload(
  function_name: string,
  component_name: string,
): ts.ObjectLiteralElementLike[] {
  return [
    ...name_payload(function_name),
    ts.factory.createPropertyAssignment(
      "part",
      ts.factory.createStringLiteral(component_name),
    ),
  ];
}

function whether_node_has_modifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : []).some(
    (modifier) => modifier.kind === kind,
  );
}

function names_bound_by(name: ts.BindingName, into: Set<string>): void {
  if (ts.isIdentifier(name)) {
    into.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts.isBindingElement(element)) {
      names_bound_by(element.name, into);
    }
  }
}

/**
 * The names a body declares with `var` that are also names of a parameter. In the original
 * function such a `var` is the parameter itself; inside an arrow closure it would be a new
 * variable. The closure therefore takes those names as its own parameters, so `var x` there
 * names the same value as before.
 */
function parameter_names_the_body_redeclares_with_var(
  parameters: readonly ts.ParameterDeclaration[],
  body_statements: readonly ts.Statement[],
): string[] {
  const parameter_names = new Set<string>();
  for (const parameter of parameters) {
    names_bound_by(parameter.name, parameter_names);
  }
  if (parameter_names.size === 0) {
    return [];
  }
  const var_names = new Set<string>();
  const look = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) {
      return;
    }
    if (
      ts.isVariableDeclarationList(node) &&
      (node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0
    ) {
      for (const declaration of node.declarations) {
        names_bound_by(declaration.name, var_names);
      }
    }
    ts.forEachChild(node, look);
  };
  for (const statement of body_statements) {
    look(statement);
  }
  return [...var_names].filter((name) => parameter_names.has(name));
}

/**
 * Whether `node` (an `x = value` expression) is the default of an element inside a destructuring
 * assignment target, such as `[x = 5] = list` or `({ key: x = 5 } = object)`. That `x = 5` is part
 * of the target, not an assignment expression, so it cannot be turned into a comma expression.
 */
function whether_it_is_a_default_inside_a_destructuring_target(node: ts.Node): boolean {
  const literal_is_a_target = (literal: ts.Node): boolean => {
    let outer = literal.parent;
    while (outer && ts.isParenthesizedExpression(outer)) {
      literal = outer;
      outer = outer.parent;
    }
    if (!outer) {
      return false;
    }
    if (ts.isBinaryExpression(outer) && outer.operatorToken.kind === ts.SyntaxKind.EqualsToken && outer.left === literal) {
      return true;
    }
    if ((ts.isForOfStatement(outer) || ts.isForInStatement(outer)) && outer.initializer === literal) {
      return true;
    }
    return the_place_of_an_element_is_in_a_target(literal);
  };
  const the_place_of_an_element_is_in_a_target = (element: ts.Node): boolean => {
    const parent = element.parent;
    if (!parent) {
      return false;
    }
    if (ts.isArrayLiteralExpression(parent)) {
      return literal_is_a_target(parent);
    }
    if (ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent)) {
      return the_place_of_an_element_is_in_a_target(parent);
    }
    if (ts.isPropertyAssignment(parent) && parent.initializer === element) {
      return the_place_of_an_element_is_in_a_target(parent);
    }
    if (ts.isShorthandPropertyAssignment(parent)) {
      // `{ a = b = 2 }`: the `b = 2` is the value of a default, a real assignment.
      return false;
    }
    if (ts.isObjectLiteralExpression(parent)) {
      return literal_is_a_target(parent);
    }
    return false;
  };
  return the_place_of_an_element_is_in_a_target(node);
}

/**
 * Whether a statement of a constructor calls `super(...)` for that constructor: an arrow function
 * inside the statement counts (its `super()` is the constructor's), but a nested function, class
 * or method does not (its `super` is its own).
 */
function whether_a_statement_calls_super_of_this_constructor(statement: ts.Node): boolean {
  let found = false;
  const look = (inner: ts.Node): void => {
    if (found) {
      return;
    }
    if (
      ts.isFunctionDeclaration(inner) ||
      ts.isFunctionExpression(inner) ||
      ts.isClassDeclaration(inner) ||
      ts.isClassExpression(inner) ||
      ts.isMethodDeclaration(inner) ||
      ts.isGetAccessorDeclaration(inner) ||
      ts.isSetAccessorDeclaration(inner) ||
      ts.isConstructorDeclaration(inner)
    ) {
      return;
    }
    if (ts.isCallExpression(inner) && inner.expression.kind === ts.SyntaxKind.SuperKeyword) {
      found = true;
      return;
    }
    ts.forEachChild(inner, look);
  };
  look(statement);
  return found;
}

function whether_node_contains(node: ts.Node, whether_it_matches: (inner: ts.Node) => boolean): boolean {
  let found = false;
  const look = (inner: ts.Node): void => {
    if (found) {
      return;
    }
    if (whether_it_matches(inner)) {
      found = true;
      return;
    }
    ts.forEachChild(inner, look);
  };
  look(node);
  return found;
}

/**
 * The body of a function, method, accessor or const arrow after instrumentation: one statement,
 * `return run_call_inside_its_frame("function_went_in", { name, part }, where, () => { <the
 * original statements> })`. The original statements run in an arrow closure, so `this`,
 * `arguments`, `new.target` and `super` keep their meaning; an async function uses an async
 * arrow closure and stays `async` itself. The helper opens the call, runs the closure inside
 * the call's frame and closes the call when its work has settled.
 */
function build_body_that_runs_inside_its_frame(
  original_statements: readonly ts.Statement[],
  function_name: string,
  where_line: string,
  component_name: string,
  whether_async: boolean,
  parameter_names_redeclared_with_var: readonly string[] = [],
): ts.Block {
  const body_closure = ts.factory.createArrowFunction(
    whether_async ? [ts.factory.createModifier(ts.SyntaxKind.AsyncKeyword)] : undefined,
    undefined,
    parameter_names_redeclared_with_var.map((name) =>
      ts.factory.createParameterDeclaration(undefined, undefined, name),
    ),
    undefined,
    ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
    ts.factory.createBlock([...original_statements], true),
  );
  const closure =
    parameter_names_redeclared_with_var.length === 0
      ? body_closure
      : ts.factory.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
          ts.factory.createCallExpression(
            ts.factory.createParenthesizedExpression(body_closure),
            undefined,
            parameter_names_redeclared_with_var.map((name) => ts.factory.createIdentifier(name)),
          ),
        );
  return ts.factory.createBlock(
    [
      ts.factory.createReturnStatement(
        ts.factory.createCallExpression(
          ts.factory.createIdentifier("run_call_inside_its_frame"),
          undefined,
          [
            ts.factory.createStringLiteral("function_went_in"),
            ts.factory.createObjectLiteralExpression(
              name_and_part_payload(function_name, component_name),
            ),
            ts.factory.createStringLiteral(where_line),
            closure,
          ],
        ),
      ),
    ],
    true,
  );
}

/**
 * The body of a generator or async generator after instrumentation. The original `function*`
 * body moves, unchanged, into an inner function expression that is called with the outer
 * function's `this` and `arguments`; parameter lists, default values and destructuring stay on
 * the outer function and are evaluated as before. The outer function is a plain function that
 * returns what `run_generator_call_inside_its_frame` returns: the generator object the
 * original would have returned, after the call has been made.
 */
function build_body_of_a_generator_that_runs_inside_its_frame(
  original_statements: readonly ts.Statement[],
  function_name: string,
  where_line: string,
  component_name: string,
  whether_async: boolean,
  name_of_outer_function_declaration: string | undefined,
  parameter_names_redeclared_with_var: readonly string[] = [],
): ts.Block {
  const inner_generator = ts.factory.createFunctionExpression(
    whether_async ? [ts.factory.createModifier(ts.SyntaxKind.AsyncKeyword)] : undefined,
    ts.factory.createToken(ts.SyntaxKind.AsteriskToken),
    undefined,
    undefined,
    parameter_names_redeclared_with_var.map((name) =>
      ts.factory.createParameterDeclaration(undefined, undefined, name),
    ),
    undefined,
    ts.factory.createBlock([...original_statements], true),
  );
  const make_the_generator_object = ts.factory.createArrowFunction(
    undefined,
    undefined,
    [],
    undefined,
    ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
    ts.factory.createCallExpression(
      ts.factory.createPropertyAccessExpression(
        ts.factory.createParenthesizedExpression(inner_generator),
        "apply",
      ),
      undefined,
      [
        ts.factory.createThis(),
        parameter_names_redeclared_with_var.length === 0
          ? ts.factory.createIdentifier("arguments")
          : ts.factory.createArrayLiteralExpression(
              parameter_names_redeclared_with_var.map((name) => ts.factory.createIdentifier(name)),
            ),
      ],
    ),
  );
  return ts.factory.createBlock(
    [
      ts.factory.createReturnStatement(
        ts.factory.createCallExpression(
          ts.factory.createIdentifier("run_generator_call_inside_its_frame"),
          undefined,
          [
            ts.factory.createStringLiteral("function_went_in"),
            ts.factory.createObjectLiteralExpression(
              name_and_part_payload(function_name, component_name),
            ),
            ts.factory.createStringLiteral(where_line),
            make_the_generator_object,
            ...(name_of_outer_function_declaration
              ? [ts.factory.createIdentifier(name_of_outer_function_declaration)]
              : []),
          ],
        ),
      ),
    ],
    true,
  );
}

function without_the_async_modifier(
  node: ts.FunctionDeclaration | ts.MethodDeclaration,
): ts.ModifierLike[] | undefined {
  const kept = (node.modifiers ?? []).filter(
    (modifier) => modifier.kind !== ts.SyntaxKind.AsyncKeyword,
  );
  return kept.length > 0 ? kept : undefined;
}

/**
 * Whether the body reads `arguments` of the function it belongs to. A nested function, method,
 * accessor or class has an `arguments` of its own and is not searched; an arrow function has
 * none, so it is searched.
 */
function whether_a_body_reads_the_arguments_of_its_own_function(body: ts.Node): boolean {
  let found = false;
  const look = (inner: ts.Node): void => {
    if (found) {
      return;
    }
    if (
      ts.isFunctionDeclaration(inner) ||
      ts.isFunctionExpression(inner) ||
      ts.isClassDeclaration(inner) ||
      ts.isClassExpression(inner) ||
      ts.isMethodDeclaration(inner) ||
      ts.isGetAccessorDeclaration(inner) ||
      ts.isSetAccessorDeclaration(inner) ||
      ts.isConstructorDeclaration(inner)
    ) {
      return;
    }
    if (ts.isIdentifier(inner) && inner.text === "arguments") {
      found = true;
      return;
    }
    ts.forEachChild(inner, look);
  };
  look(body);
  return found;
}

/**
 * A generator whose body redeclares a parameter with `var` runs its body in an inner function
 * that is handed those parameters; the inner function then has no way to see the outer
 * `arguments`. Such a generator that also reads `arguments` is stopped at compile time rather
 * than instrumented wrongly.
 */
function refuse_a_generator_that_cannot_keep_its_arguments(
  parameter_names_redeclared_with_var: readonly string[],
  body: ts.Block,
  relativePath: string,
  where_line: string,
): void {
  if (
    parameter_names_redeclared_with_var.length > 0 &&
    whether_a_body_reads_the_arguments_of_its_own_function(body)
  ) {
    throw new Error(
      `${relativePath}:${where_line}: a generator that redeclares a parameter with var and also reads arguments cannot be instrumented without changing what it does.`,
    );
  }
}

function ensure_block_statements(body: ts.ConciseBody): readonly ts.Statement[] {
  return ts.isBlock(body) ? body.statements : [ts.factory.createReturnStatement(body)];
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
  options: { consumer_root_absolute?: string; component_name: string },
): string {
  const component_name = options?.component_name;
  if (typeof component_name !== "string" || component_name.trim() === "") {
    throw new Error(
      `inject_went_in_and_came_out_calls needs the component_name of the watched program (read from its workbench.toml) to write as the part of every call; none was given for ${relativePath}.`,
    );
  }
  const sourceFile = ts.createSourceFile(
    relativePath,
    sourceText,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  let instrumented = false;
  /** A generator method that uses `super` keeps its body as a method of the class; this is where it is added beside the plain method. */
  const inner_members_to_add_beside = new Map<ts.Node, ts.MethodDeclaration>();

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
        ts.isIdentifier(node.left) &&
        !whether_it_is_a_default_inside_a_destructuring_target(node)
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
        // The expression keeps the value an assignment has: the value now held by the name.
        return ts.factory.createCommaListExpression([
          assign,
          local,
          ts.factory.createIdentifier(node.left.text),
        ]);
      }

      const visited = ts.visitEachChild(node, visit, context);

      if (
        ts.isFunctionDeclaration(visited) &&
        visited.name &&
        visited.body &&
        ts.isBlock(visited.body)
      ) {
        instrumented = true;
        const whether_async = whether_node_has_modifier(visited, ts.SyntaxKind.AsyncKeyword);
        const redeclared = parameter_names_the_body_redeclares_with_var(
          visited.parameters,
          visited.body.statements,
        );
        if (visited.asteriskToken) {
          refuse_a_generator_that_cannot_keep_its_arguments(redeclared, visited.body, relativePath, where_line);
          return ts.factory.updateFunctionDeclaration(
            visited,
            without_the_async_modifier(visited),
            undefined,
            visited.name,
            visited.typeParameters,
            visited.parameters,
            visited.type,
            build_body_of_a_generator_that_runs_inside_its_frame(
              visited.body.statements,
              visited.name.text,
              where_line,
              component_name,
              whether_async,
              visited.name.text,
              redeclared,
            ),
          );
        }
        return ts.factory.updateFunctionDeclaration(
          visited,
          visited.modifiers,
          visited.asteriskToken,
          visited.name,
          visited.typeParameters,
          visited.parameters,
          visited.type,
          build_body_that_runs_inside_its_frame(
            visited.body.statements,
            visited.name.text,
            where_line,
            component_name,
            whether_async,
            redeclared,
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
        const whether_async = whether_node_has_modifier(visited, ts.SyntaxKind.AsyncKeyword);
        const redeclared = parameter_names_the_body_redeclares_with_var(
          visited.parameters,
          visited.body.statements,
        );
        if (visited.asteriskToken) {
          const uses_super = whether_node_contains(
            visited.body,
            (inner) => inner.kind === ts.SyntaxKind.SuperKeyword,
          );
          if (uses_super) {
            // `super` only works in a method of the class itself, so the original generator
            // method stays a method of that class under a key of its own, and the plain method
            // under the original name calls it.
            const key = ts.factory.createComputedPropertyName(
              ts.factory.createCallExpression(
                ts.factory.createPropertyAccessExpression(ts.factory.createIdentifier("Symbol"), "for"),
                undefined,
                [ts.factory.createStringLiteral(`workbench_generator_body:${component_name}:${relativePath}:${method_name}:${where_line}`)],
              ),
            );
            const rest_of_the_arguments = "workbench_arguments";
            const inner_method = ts.factory.createMethodDeclaration(
              visited.modifiers,
              visited.asteriskToken,
              key,
              undefined,
              visited.typeParameters,
              visited.parameters,
              visited.type,
              visited.body,
            );
            const make_the_generator_object = ts.factory.createArrowFunction(
              undefined,
              undefined,
              [],
              undefined,
              ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
              ts.factory.createCallExpression(
                ts.factory.createElementAccessExpression(ts.factory.createThis(), key.expression),
                undefined,
                [ts.factory.createSpreadElement(ts.factory.createIdentifier(rest_of_the_arguments))],
              ),
            );
            const outer_method = ts.factory.updateMethodDeclaration(
              visited,
              without_the_async_modifier(visited),
              undefined,
              visited.name,
              visited.questionToken,
              visited.typeParameters,
              [
                ts.factory.createParameterDeclaration(
                  undefined,
                  ts.factory.createToken(ts.SyntaxKind.DotDotDotToken),
                  rest_of_the_arguments,
                ),
              ],
              visited.type,
              ts.factory.createBlock(
                [
                  ts.factory.createReturnStatement(
                    ts.factory.createCallExpression(
                      ts.factory.createIdentifier("run_generator_call_inside_its_frame"),
                      undefined,
                      [
                        ts.factory.createStringLiteral("function_went_in"),
                        ts.factory.createObjectLiteralExpression(
                          name_and_part_payload(method_name, component_name),
                        ),
                        ts.factory.createStringLiteral(where_line),
                        make_the_generator_object,
                      ],
                    ),
                  ),
                ],
                true,
              ),
            );
            inner_members_to_add_beside.set(outer_method, inner_method);
            return outer_method;
          }
          refuse_a_generator_that_cannot_keep_its_arguments(redeclared, visited.body, relativePath, where_line);
          return ts.factory.updateMethodDeclaration(
            visited,
            without_the_async_modifier(visited),
            undefined,
            visited.name,
            visited.questionToken,
            visited.typeParameters,
            visited.parameters,
            visited.type,
            build_body_of_a_generator_that_runs_inside_its_frame(
              visited.body.statements,
              method_name,
              where_line,
              component_name,
              whether_async,
              undefined,
              redeclared,
            ),
          );
        }
        return ts.factory.updateMethodDeclaration(
          visited,
          visited.modifiers,
          visited.asteriskToken,
          visited.name,
          visited.questionToken,
          visited.typeParameters,
          visited.parameters,
          visited.type,
          build_body_that_runs_inside_its_frame(
            visited.body.statements,
            method_name,
            where_line,
            component_name,
            whether_async,
            redeclared,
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
        // `constructor_born` goes right after the first statement that calls `super(...)`, wherever
        // that statement is among the constructor's statements; with no `super` call it goes first.
        const index_of_first_super_call = statements.findIndex((statement) =>
          whether_a_statement_calls_super_of_this_constructor(statement),
        );
        const insert_at = index_of_first_super_call + 1;
        const born = build_record_call(
          "constructor_born",
          name_payload("constructor"),
          where_line,
        );
        statements.splice(insert_at, 0, born);
        return ts.factory.updateConstructorDeclaration(
          visited,
          visited.modifiers,
          visited.parameters,
          ts.factory.createBlock(statements, true),
        );
      }

      if (
        ts.isVariableDeclaration(visited) &&
        visited.initializer &&
        ts.isArrowFunction(visited.initializer) &&
        ts.isIdentifier(visited.name) &&
        ts.isVariableDeclarationList(node.parent) &&
        (node.parent.flags & ts.NodeFlags.Const) !== 0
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
          build_body_that_runs_inside_its_frame(
            ensure_block_statements(arrow.body),
            visited.name.text,
            where_line,
            component_name,
            whether_node_has_modifier(arrow, ts.SyntaxKind.AsyncKeyword),
            parameter_names_the_body_redeclares_with_var(
              arrow.parameters,
              ensure_block_statements(arrow.body),
            ),
          ),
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
          build_body_that_runs_inside_its_frame(
            [getter_read, ...visited.body.statements],
            accessor_name,
            where_line,
            component_name,
            false,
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
          build_body_that_runs_inside_its_frame(
            [setter_write, ...visited.body.statements],
            accessor_name,
            where_line,
            component_name,
            false,
            parameter_names_the_body_redeclares_with_var(visited.parameters, visited.body.statements),
          ),
        );
      }

      if (
        (ts.isClassDeclaration(visited) || ts.isClassExpression(visited)) &&
        visited.members.some((member) => inner_members_to_add_beside.has(member))
      ) {
        const members = visited.members.flatMap((member) => {
          const inner = inner_members_to_add_beside.get(member);
          return inner ? [member, inner] : [member];
        });
        return ts.isClassDeclaration(visited)
          ? ts.factory.updateClassDeclaration(visited, visited.modifiers, visited.name, visited.typeParameters, visited.heritageClauses, members)
          : ts.factory.updateClassExpression(visited, visited.modifiers, visited.name, visited.typeParameters, visited.heritageClauses, members);
      }

      if (
        ts.isObjectLiteralExpression(visited) &&
        visited.properties.some((property) => inner_members_to_add_beside.has(property))
      ) {
        const properties = visited.properties.flatMap((property) => {
          const inner = inner_members_to_add_beside.get(property);
          return inner ? [property, inner] : [property];
        });
        return ts.factory.updateObjectLiteralExpression(visited, properties);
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
    const import_line_for = (name: string, file: string) =>
      `import { ${name} } from "${import_specifier_for_runtime_file(file, relativePath, options?.consumer_root_absolute)}";\n`;
    let import_lines = "";
    if (!output.includes("import { record_dev_log_moment }")) {
      import_lines += import_line_for("record_dev_log_moment", "record_dev_log_moment");
    }
    if (!output.includes("import { run_call_inside_its_frame")) {
      import_lines += import_line_for(
        "run_call_inside_its_frame, run_generator_call_inside_its_frame",
        "run_call_inside_its_frame",
      );
    }
    output = import_lines + output;
  }
  return output;
}
