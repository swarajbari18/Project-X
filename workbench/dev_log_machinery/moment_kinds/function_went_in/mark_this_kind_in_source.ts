import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";
import { mark_an_outside_call_that_went_in } from "../outside_call_went_in/mark_this_kind_in_source";

/**
 * The fault a gate row switches on to prove its check: the naming is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type CallbackNamingFaultForOneGateRow = "none" | "name_the_callback_from_its_own_argument_text";

let callback_naming_fault_for_the_gate_row: CallbackNamingFaultForOneGateRow = "none";

export function switch_the_callback_naming_fault_for_one_gate_row(fault: CallbackNamingFaultForOneGateRow): void {
  callback_naming_fault_for_the_gate_row = fault;
}
import { SYMBOL_KEY_OF_THE_PRIVATE_FIELDS_READER } from "../../dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * Marks every function-like body that opens a call. The body becomes one statement:
 *
 *     return run_call_inside_its_frame(
 *       { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
 *       <place number>, "<function name>", <receiver or undefined>,
 *       () => ({ <parameter>: <parameter>, ... }),
 *       () => { <the original statements> },
 *     );
 *
 * The original statements run in an arrow closure, so `this`, `arguments`, `new.target` and
 * `super` keep their meaning. An async function uses an async closure and stays async itself.
 * A generator's body moves into an inner generator, as it did before piece 10.2.
 *
 * Constructors, getters and setters open no call of their own (table 1.4): calls made inside
 * them belong to the call that used them. They are left as written.
 */
export function mark_a_function_that_went_in(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;

  if (ts_.isCallExpression(node)) {
    return mark_the_line_of_a_call_being_made(node, context);
  }

  if (ts_.isClassDeclaration(node) || ts_.isClassExpression(node)) {
    let members = node.members.flatMap((member) => {
      const inner = context.read_a_member_to_add_beside(member);
      return inner ? [member, inner as ts.ClassElement] : [member];
    });
    const private_field_names = node.members.flatMap((member) =>
      ts_.isPropertyDeclaration(member) &&
      ts_.isPrivateIdentifier(member.name) &&
      !modifier_kind_present(member, ts_.SyntaxKind.StaticKeyword, context)
        ? [member.name.text]
        : [],
    );
    if (private_field_names.length > 0) {
      // The mark step has the class's source, so the marked copy of the class can hand the
      // copier its #private fields. A symbol-keyed member changes nothing the class does: no
      // product code names it, and it reads fields the class already holds.
      members = [...members, build_the_private_fields_reader(factory, private_field_names, ts_)];
    }
    if (members.length === node.members.length) {
      return undefined;
    }
    return ts_.isClassDeclaration(node)
      ? factory.updateClassDeclaration(node, node.modifiers, node.name, node.typeParameters, node.heritageClauses, members)
      : factory.updateClassExpression(node, node.modifiers, node.name, node.typeParameters, node.heritageClauses, members);
  }

  if (ts_.isObjectLiteralExpression(node)) {
    const properties = node.properties.flatMap((property) => {
      const inner = context.read_a_member_to_add_beside(property);
      return inner ? [property, inner as ts.ObjectLiteralElementLike] : [property];
    });
    if (properties.length === node.properties.length) {
      return undefined;
    }
    return factory.updateObjectLiteralExpression(node, properties);
  }

  if (ts_.isFunctionDeclaration(node) && node.body) {
    const function_name = node.name?.text ?? unnamed_function_name_from_its_surroundings(node, context);
    const wrapped_body = build_the_wrapped_body(context, node, function_name, node.parameters, node.body.statements, undefined, Boolean(node.asteriskToken));
    if (node.asteriskToken) {
      return factory.updateFunctionDeclaration(
        node,
        without_the_async_modifier(node.modifiers, ts_),
        undefined,
        node.name,
        node.typeParameters,
        node.parameters,
        node.type,
        wrapped_body,
      );
    }
    return factory.updateFunctionDeclaration(node, node.modifiers, node.asteriskToken, node.name, node.typeParameters, node.parameters, node.type, wrapped_body);
  }
  if (ts_.isMethodDeclaration(node) && node.body) {
    const method_name = node.name.getText(context.source_file);
    const wrapped_body = build_the_wrapped_body(context, node, method_name, node.parameters, node.body.statements, factory.createThis(), Boolean(node.asteriskToken));
    if (node.asteriskToken) {
      return factory.updateMethodDeclaration(
        node,
        without_the_async_modifier(node.modifiers, ts_),
        undefined,
        node.name,
        node.questionToken,
        node.typeParameters,
        node.parameters,
        node.type,
        wrapped_body,
      );
    }
    return factory.updateMethodDeclaration(node, node.modifiers, node.asteriskToken, node.name, node.questionToken, node.typeParameters, node.parameters, node.type, wrapped_body);
  }
  if (ts_.isArrowFunction(node)) {
    const statements = ts_.isBlock(node.body) ? node.body.statements : [factory.createReturnStatement(node.body)];
    const wrapped_body = build_the_wrapped_body(context, node, unnamed_function_name_from_its_surroundings(node, context), node.parameters, statements, undefined, false);
    return factory.updateArrowFunction(node, node.modifiers, node.typeParameters, node.parameters, node.type, node.equalsGreaterThanToken, wrapped_body);
  }
  if (ts_.isFunctionExpression(node) && node.body) {
    // A named function expression keeps its own name; an anonymous one is named like an arrow.
    const function_name = node.name?.text ?? unnamed_function_name_from_its_surroundings(node, context);
    const wrapped_body = build_the_wrapped_body(context, node, function_name, node.parameters, node.body.statements, undefined, Boolean(node.asteriskToken));
    if (node.asteriskToken) {
      return factory.updateFunctionExpression(node, without_the_async_modifier(node.modifiers, ts_), undefined, node.name, node.typeParameters, node.parameters, node.type, wrapped_body);
    }
    return factory.updateFunctionExpression(node, node.modifiers, node.asteriskToken, node.name, node.typeParameters, node.parameters, node.type, wrapped_body);
  }
  return undefined;
}

/**
 * The line of a call expression in the caller's file (table 1.4, `called_at_line`): the marked
 * caller notes it just before making a call to watched code, and the call takes it when it
 * opens. A call from outside watched code notes nothing, so the first call of a recording has
 * none.
 *
 * The call itself stays the call the outside-call kind writes (its receiver, callee and
 * arguments read once, in the written order); the note is put in front of it, so nothing else
 * changes.
 */
function mark_the_line_of_a_call_being_made(
  node: ts.CallExpression,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  const parsed = ts_.getOriginalNode(node);
  if (parsed.pos < 0) {
    // The mark step made this call; it is marked as the node it was made from, never here.
    return undefined;
  }
  if (node.expression.kind === ts_.SyntaxKind.SuperKeyword) {
    // A constructor call opens no call of its own (table 1.4), so it has no line to note.
    return undefined;
  }
  if (is_part_of_an_optional_chain(node, ts_)) {
    // The outside-call kind rewrites an optional chain whole; a note inside it could be left
    // behind when the chain short-circuits, so no note is put there.
    return undefined;
  }
  if (!context.whether_a_callee_is_watched_code(node.expression)) {
    return undefined;
  }
  const the_call = mark_an_outside_call_that_went_in(node, context);
  if (the_call === undefined || !ts_.isExpression(the_call)) {
    return undefined;
  }
  context.helper_names_used.add("run_call_inside_its_frame");
  return factory.createParenthesizedExpression(
    factory.createBinaryExpression(
      factory.createCallExpression(
        factory.createPropertyAccessExpression(
          factory.createIdentifier("run_call_inside_its_frame"),
          "note_the_line_of_a_call_being_made",
        ),
        undefined,
        [factory.createNumericLiteral(Number(context.where_line_of(parsed)))],
      ),
      factory.createToken(ts_.SyntaxKind.CommaToken),
      the_call,
    ),
  );
}

/** Whether this node is a link of an optional chain (`a?.b`, `a.b?.()`, `f?.()`), above or below it. */
function is_part_of_an_optional_chain(node: ts.Node, ts_: typeof ts): boolean {
  const is_a_chain_link = (one: ts.Node | undefined): one is ts.CallExpression | ts.PropertyAccessExpression | ts.ElementAccessExpression =>
    one !== undefined &&
    (ts_.isCallExpression(one) || ts_.isPropertyAccessExpression(one) || ts_.isElementAccessExpression(one));
  let current: ts.Node | undefined = node;
  while (current) {
    if (is_a_chain_link(current) && current.questionDotToken) {
      return true;
    }
    const parent: ts.Node | undefined = current.parent;
    if (!is_a_chain_link(parent) || parent.expression !== current) {
      break;
    }
    current = parent;
  }
  let callee: ts.Node | undefined = ts_.isCallExpression(node) ? node.expression : undefined;
  while (callee) {
    if (is_a_chain_link(callee) && callee.questionDotToken) {
      return true;
    }
    callee =
      ts_.isPropertyAccessExpression(callee) || ts_.isElementAccessExpression(callee) || ts_.isCallExpression(callee)
        ? callee.expression
        : undefined;
  }
  return false;
}

function without_the_async_modifier(
  modifiers: readonly ts.ModifierLike[] | undefined,
  ts_: typeof ts,
): readonly ts.Modifier[] | undefined {
  const kept = (modifiers ?? []).filter(
    (modifier) => modifier.kind !== ts_.SyntaxKind.AsyncKeyword && modifier.kind !== ts_.SyntaxKind.Decorator,
  ) as ts.Modifier[];
  return kept.length > 0 ? kept : undefined;
}

function unnamed_function_name_from_its_surroundings(
  node: ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration,
  context: MarkingOneSourceFile,
): string {
  const ts_ = context.typescript;
  // As above: the parent is read from the parsed node, because the factory drops it on a rebuild.
  const parsed = ts_.getOriginalNode(node);
  let parent: ts.Node | undefined = parsed.parent;
  while (parent && !ts_.isSourceFile(parent)) {
    if (ts_.isParameter(parent) && ts_.isIdentifier(parent.name)) {
      // A function written as a parameter's default value takes that parameter's name.
      return parent.name.text;
    }
    if (ts_.isReturnStatement(parent)) {
      // A function written in a return statement is named by the function that returns it.
      // The tail is never empty: an owner that cannot be named falls back to where the arrow is.
      const owner_name = enclosing_function_like_name(parent, context);
      return owner_name.length > 0
        ? `returned by ${owner_name}`
        : `unnamed function at line ${context.where_line_of(parsed)}`;
    }
    if (ts_.isVariableDeclaration(parent) && ts_.isIdentifier(parent.name)) {
      return parent.name.text;
    }
    if (ts_.isPropertyAssignment(parent) || ts_.isPropertyDeclaration(parent)) {
      return parent.name.getText(context.source_file);
    }
    if (ts_.isCallExpression(parent) || ts_.isNewExpression(parent)) {
      // An unnamed callback is named by the call it is passed to (DL22): "callback of <the
      // called function's text>", or "callback N of ..." when the call has several callback
      // arguments. Its own argument text is never the name.
      const arguments_written = parent.arguments ?? [];
      const argument_index = arguments_written.findIndex(
        (argument) => ts_.getOriginalNode(argument) === parsed,
      );
      if (argument_index >= 0) {
        const callee_text = parent.expression.getText(context.source_file);
        if (callback_naming_fault_for_the_gate_row === "name_the_callback_from_its_own_argument_text") {
          // The fault: the box is named by the callback's own written text, which the law rejects.
          const written = arguments_written[argument_index]!.getText(context.source_file);
          return written.length > 40 ? `${written.slice(0, 37)}...` : written;
        }
        const callback_arguments = arguments_written.filter((argument) => ts_.isArrowFunction(ts_.getOriginalNode(argument)) || ts_.isFunctionExpression(ts_.getOriginalNode(argument)));
        return callback_arguments.length > 1
          ? `callback ${argument_index + 1} of ${callee_text}`
          : `callback of ${callee_text}`;
      }
    }
    parent = ts_.getOriginalNode(parent).parent;
  }
  // No written name and no surrounding that names it: say where it is, never leave the box empty.
  return `unnamed function at line ${context.where_line_of(parsed)}`;
}

/**
 * The name of the nearest function-like thing around `node`, by the same rules: its own written
 * name, its holder's name, or the surroundings that name an unnamed function.
 */
function enclosing_function_like_name(node: ts.Node, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    const parsed_outer: ts.Node = ts_.getOriginalNode(outer);
    if (ts_.isFunctionDeclaration(parsed_outer)) {
      // An unnamed function declaration is named like an anonymous function expression:
      // by its holder, or by where it is, never by nothing.
      return parsed_outer.name?.text ?? unnamed_function_name_from_its_surroundings(parsed_outer, context);
    }
    if (ts_.isMethodDeclaration(parsed_outer)) {
      return parsed_outer.name.getText(context.source_file);
    }
    if (ts_.isConstructorDeclaration(parsed_outer)) {
      return "constructor";
    }
    if (ts_.isGetAccessorDeclaration(parsed_outer) || ts_.isSetAccessorDeclaration(parsed_outer)) {
      return parsed_outer.name.getText(context.source_file);
    }
    if (ts_.isArrowFunction(parsed_outer)) {
      return unnamed_function_name_from_its_surroundings(parsed_outer, context);
    }
    if (ts_.isFunctionExpression(parsed_outer)) {
      return parsed_outer.name?.text ?? unnamed_function_name_from_its_surroundings(parsed_outer, context);
    }
    outer = parsed_outer.parent;
  }
  return "";
}

function modifier_kind_present(node: ts.Node, kind: ts.SyntaxKind, context: MarkingOneSourceFile): boolean {
  return (context.typescript.canHaveModifiers(node) ? (context.typescript.getModifiers(node) ?? []) : []).some(
    (modifier) => modifier.kind === kind,
  );
}

function names_bound_by(name: ts.BindingName, into: string[], ts_: typeof ts): void {
  if (ts_.isIdentifier(name)) {
    if (name.text !== "this") {
      into.push(name.text);
    }
    return;
  }
  for (const element of name.elements) {
    if (ts_.isBindingElement(element)) {
      names_bound_by(element.name, into, ts_);
    }
  }
}

/**
 * The names a body declares with `var` that are also names of a parameter. Inside an arrow
 * closure such a `var` would be a new variable; the closure therefore takes those names as its
 * own parameters, so `var x` there names the same value as before.
 */
function parameter_names_the_body_redeclares_with_var(
  parameters: readonly ts.ParameterDeclaration[],
  body_statements: readonly ts.Statement[],
  ts_: typeof ts,
): string[] {
  const parameter_names = new Set<string>();
  for (const parameter of parameters) {
    const names: string[] = [];
    names_bound_by(parameter.name, names, ts_);
    for (const name of names) {
      parameter_names.add(name);
    }
  }
  if (parameter_names.size === 0) {
    return [];
  }
  const var_names = new Set<string>();
  const look = (node: ts.Node): void => {
    if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
      return;
    }
    if (ts_.isVariableDeclarationList(node) && (node.flags & (ts_.NodeFlags.Let | ts_.NodeFlags.Const)) === 0) {
      for (const declaration of node.declarations) {
        const names: string[] = [];
        names_bound_by(declaration.name, names, ts_);
        for (const name of names) {
          var_names.add(name);
        }
      }
    }
    ts_.forEachChild(node, look);
  };
  for (const statement of body_statements) {
    look(statement);
  }
  return [...var_names].filter((name) => parameter_names.has(name));
}

function build_the_wrapped_body(
  context: MarkingOneSourceFile,
  node: ts.Node,
  function_name: string,
  parameters: readonly ts.ParameterDeclaration[],
  original_statements: readonly ts.Statement[],
  receiver: ts.Expression | undefined,
  whether_generator: boolean,
): ts.Block {
  const ts_ = context.typescript;
  const factory = context.factory;
  const whether_async = modifier_kind_present(node, ts_.SyntaxKind.AsyncKeyword, context);
  const where_line = context.where_line_of(node);
  const class_name = enclosing_class_name(node, context);
  const place_number = context.remember_place({
    file: context.relative_path,
    line: Number(where_line),
    function_name,
    class_name,
    name: class_name ? `${class_name}.${function_name}` : function_name,
    kind_word: "function_went_in",
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  });
  const given_names: string[] = [];
  for (const parameter of parameters) {
    names_bound_by(parameter.name, given_names, ts_);
  }
  const given_object = factory.createArrayLiteralExpression(
    given_names.map((name) =>
      factory.createArrayLiteralExpression(
        [factory.createStringLiteral(name), factory.createIdentifier(name)],
        false,
      ),
    ),
    false,
  );
  const kinds_object = factory.createObjectLiteralExpression(
    [
      factory.createPropertyAssignment("went_in_kind", factory.createStringLiteral("function_went_in")),
      factory.createPropertyAssignment("came_out_kind", factory.createStringLiteral("function_came_out")),
    ],
    false,
  );
  const redeclared = parameter_names_the_body_redeclares_with_var(parameters, original_statements, ts_);

  /*
   * The line the call left from (table 1.4, `left_from_line`): the line of the return or throw
   * that ran, or the function's last line when it ran off its end. The body's own return and
   * throw statements set it; the closure reads it when the came-out line is written.
   */
  const left_from_line_name = "__wb_left_from_line";
  const last_line_of_the_function = last_line_of_the_node(node, context, Number(where_line));
  const statements_that_note_their_line = statements_with_their_return_and_throw_lines(
    original_statements,
    context,
    left_from_line_name,
    Number(where_line),
  );
  const left_from_line_getter = factory.createArrowFunction(
    undefined,
    undefined,
    [],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    factory.createIdentifier(left_from_line_name),
  );
  const block_that_returns = (call: ts.Expression): ts.Block =>
    factory.createBlock(
      [
        factory.createVariableStatement(
          undefined,
          factory.createVariableDeclarationList(
            [
              factory.createVariableDeclaration(
                left_from_line_name,
                undefined,
                undefined,
                factory.createNumericLiteral(last_line_of_the_function),
              ),
            ],
            ts_.NodeFlags.Let,
          ),
        ),
        factory.createReturnStatement(call),
      ],
      true,
    );

  context.helper_names_used.add("run_call_inside_its_frame");

  const arguments_for_the_helper: ts.Expression[] = [
    kinds_object,
    factory.createNumericLiteral(place_number),
    factory.createStringLiteral(function_name),
    receiver ?? factory.createIdentifier("undefined"),
    receiver ? factory.createTrue() : factory.createFalse(),
    factory.createArrowFunction(undefined, undefined, [], undefined, factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken), given_object),
  ];

  if (whether_generator) {
    context.helper_names_used.add("run_generator_call_inside_its_frame");
    if (statements_use_super(node, original_statements, ts_)) {
      /*
       * `super` is only legal in a method of the class or object it belongs to, never inside a
       * function expression. The generator's body therefore stays a method: one more generator
       * method is added beside this one, and this one calls it with its own `this` and arguments.
       */
      const inner_method_name = `__wb_generator_body_${next_generated_member_number()}`;
      const inner_modifiers = (context.typescript.canHaveModifiers(node)
        ? (context.typescript.getModifiers(node) ?? [])
        : []
      ).filter(
        (modifier) =>
          modifier.kind === ts_.SyntaxKind.AsyncKeyword ||
          modifier.kind === ts_.SyntaxKind.StaticKeyword,
      ) as ts.Modifier[];
      const every_parameter_is_a_plain_name = parameters.every(
        (parameter) => ts_.isIdentifier(parameter.name),
      );
      const inner_parameters = every_parameter_is_a_plain_name
        ? parameters.map((parameter) =>
            factory.createParameterDeclaration(
              parameter.modifiers,
              parameter.dotDotDotToken,
              parameter.name,
              parameter.questionToken,
              parameter.type,
            ),
          )
        : [...parameters];
      const call_the_inner_method = factory.createCallExpression(
        factory.createPropertyAccessExpression(
          factory.createThis(),
          factory.createIdentifier(inner_method_name),
        ),
        undefined,
        every_parameter_is_a_plain_name
          ? parameters.map((parameter) =>
              parameter.dotDotDotToken
                ? factory.createSpreadElement(parameter.name as ts.Identifier)
                : (parameter.name as ts.Identifier),
            )
          : [factory.createSpreadElement(factory.createIdentifier("arguments"))],
      );
      context.remember_a_member_to_add_beside(
        node,
        factory.createMethodDeclaration(
          inner_modifiers.length > 0 ? inner_modifiers : undefined,
          factory.createToken(ts_.SyntaxKind.AsteriskToken),
          factory.createIdentifier(inner_method_name),
          undefined,
          undefined,
          inner_parameters,
          undefined,
          factory.createBlock([...original_statements], true),
        ),
      );
      arguments_for_the_helper.push(
        factory.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
          call_the_inner_method,
        ),
      );
      // The body stays in the added method, which cannot set this block's line: it keeps the
      // function's last line.
      arguments_for_the_helper.push(left_from_line_getter);
      return block_that_returns(
        factory.createCallExpression(
          factory.createIdentifier("run_generator_call_inside_its_frame"),
          undefined,
          arguments_for_the_helper,
        ),
      );
    }
    const inner_generator = factory.createFunctionExpression(
      whether_async ? [factory.createModifier(ts_.SyntaxKind.AsyncKeyword)] : undefined,
      factory.createToken(ts_.SyntaxKind.AsteriskToken),
      undefined,
      undefined,
      redeclared.map((name) => factory.createParameterDeclaration(undefined, undefined, name)),
      undefined,
      factory.createBlock([...statements_that_note_their_line], true),
    );
    const make_the_generator_object = factory.createArrowFunction(
      undefined,
      undefined,
      [],
      undefined,
      factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
      factory.createCallExpression(
        factory.createPropertyAccessExpression(factory.createParenthesizedExpression(inner_generator), "apply"),
        undefined,
        [
          factory.createThis(),
          redeclared.length === 0
            ? factory.createIdentifier("arguments")
            : factory.createArrayLiteralExpression(redeclared.map((name) => factory.createIdentifier(name))),
        ],
      ),
    );
    arguments_for_the_helper.push(make_the_generator_object);
    const the_generator_function_itself =
      (ts_.isFunctionDeclaration(node) || ts_.isFunctionExpression(node)) && node.name
        ? factory.createIdentifier(node.name.text)
        : undefined;
    if (the_generator_function_itself) {
      // The generator object stays `instanceof` the function it was made by (DL22).
      arguments_for_the_helper.push(the_generator_function_itself);
    }
    arguments_for_the_helper.push(left_from_line_getter);
    return block_that_returns(
      factory.createCallExpression(factory.createIdentifier("run_generator_call_inside_its_frame"), undefined, arguments_for_the_helper),
    );
  }

  const body_closure = factory.createArrowFunction(
    whether_async ? [factory.createModifier(ts_.SyntaxKind.AsyncKeyword)] : undefined,
    undefined,
    redeclared.map((name) => factory.createParameterDeclaration(undefined, undefined, name)),
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    factory.createBlock([...statements_that_note_their_line], true),
  );
  const closure =
    redeclared.length === 0
      ? body_closure
      : factory.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
          factory.createCallExpression(
            factory.createParenthesizedExpression(body_closure),
            undefined,
            redeclared.map((name) => factory.createIdentifier(name)),
          ),
        );
  arguments_for_the_helper.push(closure);
  arguments_for_the_helper.push(left_from_line_getter);
  return block_that_returns(
    factory.createCallExpression(factory.createIdentifier("run_call_inside_its_frame"), undefined, arguments_for_the_helper),
  );
}

function build_the_private_fields_reader(
  factory: typeof ts.factory,
  private_field_names: readonly string[],
  ts_: typeof ts,
): ts.MethodDeclaration {
  const key_of_the_reader = factory.createCallExpression(
    factory.createPropertyAccessExpression(factory.createIdentifier("Symbol"), "for"),
    undefined,
    [factory.createStringLiteral(SYMBOL_KEY_OF_THE_PRIVATE_FIELDS_READER)],
  );
  // A class that extends another watched class inherits its #private fields too: the parent's
  // reader is asked first, and its fields are merged under this class's own.
  const inherited_reader_result = factory.createIdentifier("inherited_private_fields");
  const ask_the_parent_reader = factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          inherited_reader_result,
          undefined,
          undefined,
          factory.createCallExpression(
            factory.createParenthesizedExpression(
              factory.createArrowFunction(
                undefined,
                undefined,
                [],
                undefined,
                factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
                factory.createBlock(
                  [
                    factory.createTryStatement(
                      factory.createBlock(
                        [
                          factory.createReturnStatement(
                            factory.createBinaryExpression(
                              factory.createCallChain(
                                factory.createElementAccessExpression(factory.createSuper(), key_of_the_reader),
                                factory.createToken(ts_.SyntaxKind.QuestionDotToken),
                                undefined,
                                [],
                              ),
                              ts_.SyntaxKind.QuestionQuestionToken,
                              factory.createObjectLiteralExpression(),
                            ),
                          ),
                        ],
                        true,
                      ),
                      factory.createCatchClause(
                        undefined,
                        factory.createBlock(
                          [factory.createReturnStatement(factory.createObjectLiteralExpression())],
                          true,
                        ),
                      ),
                      undefined,
                    ),
                  ],
                  true,
                ),
              ),
            ),
            undefined,
            [],
          ),
        ),
      ],
      ts_.NodeFlags.Const,
    ),
  );
  return factory.createMethodDeclaration(
    undefined,
    undefined,
    factory.createComputedPropertyName(key_of_the_reader),
    undefined,
    undefined,
    [],
    undefined,
    factory.createBlock(
      [
        ask_the_parent_reader,
        factory.createReturnStatement(
          factory.createObjectLiteralExpression(
            [
              factory.createSpreadAssignment(inherited_reader_result),
              ...private_field_names.map((name) =>
                factory.createPropertyAssignment(
                  factory.createStringLiteral(name),
                  factory.createPropertyAccessExpression(factory.createThis(), factory.createPrivateIdentifier(name)),
                ),
              ),
            ],
            false,
          ),
        ),
      ],
      true,
    ),
  );
}

function enclosing_class_name(node: ts.Node, context: MarkingOneSourceFile): string {
  const ts_ = context.typescript;
  // The visitor hands over a node rebuilt by the factory, and a rebuilt node has no parent.
  // The parsed node behind it keeps its parent chain, so the class is read from that one.
  let outer: ts.Node | undefined = ts_.getOriginalNode(node).parent;
  while (outer) {
    if (ts_.isClassDeclaration(outer) || ts_.isClassExpression(outer)) {
      return outer.name?.text ?? "";
    }
    // A function handed to a call or a constructor belongs to no class: it is a closure
    // passed along, and DL22 names its box by the call, never by the class around it.
    if (ts_.isCallExpression(outer) || ts_.isNewExpression(outer)) {
      return "";
    }
    // A callback written in an argument: the call's own parent chain is the way onward,
    // because the arrow's parse chain stops at the call's argument list.
    outer = ts_.getOriginalNode(outer).parent;
  }
  return "";
}

let generated_member_count = 0;

function next_generated_member_number(): number {
  generated_member_count += 1;
  return generated_member_count;
}

/**
 * Whether these statements use `super` in their own method scope. A nested non-arrow function or
 * class brings its own `super`; an arrow keeps the method's.
 */
function statements_use_super(
  owner: ts.Node,
  statements: readonly ts.Statement[],
  ts_: typeof ts,
): boolean {
  let found = false;
  const look = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (node.kind === ts_.SyntaxKind.SuperKeyword) {
      found = true;
      return;
    }
    if (node !== owner && (ts_.isFunctionDeclaration(node) || ts_.isFunctionExpression(node) || ts_.isClassLike(node))) {
      return;
    }
    if (node !== owner && ts_.isMethodDeclaration(node)) {
      return;
    }
    ts_.forEachChild(node, look);
  };
  for (const statement of statements) {
    look(statement);
  }
  return found;
}

/** The last line of a function's text: where the call ends when it runs off its end (table 1.4). */
function last_line_of_the_node(node: ts.Node, context: MarkingOneSourceFile, line_of_the_node: number): number {
  const parsed = context.typescript.getOriginalNode(node);
  if (parsed.pos < 0 || parsed.end < 0) {
    return line_of_the_node;
  }
  return context.source_file.getLineAndCharacterOfPosition(parsed.end).line + 1;
}

/**
 * The body's own `return` and `throw` statements, each first setting the line it ran on, so the
 * came-out line says where the call left from (table 1.4, `left_from_line`). A return inside a
 * function or class written in the body is that function's, not this call's, and is left alone.
 * `line_of_the_function` is used for a statement the mark step itself made (an arrow's expression
 * body becomes a return), which has no written line of its own.
 */
function statements_with_their_return_and_throw_lines(
  statements: readonly ts.Statement[],
  context: MarkingOneSourceFile,
  left_from_line_name: string,
  line_of_the_function: number,
): ts.Statement[] {
  const ts_ = context.typescript;
  const factory = context.factory;
  const line_of_the_statement = (node: ts.ReturnStatement | ts.ThrowStatement): number => {
    const parsed = ts_.getOriginalNode(node);
    if (parsed.pos >= 0) {
      return Number(context.where_line_of(parsed));
    }
    // The mark step made this statement (an arrow's expression body becomes a return); its
    // expression may itself be a node the mark step made, with no written line.
    const expression = node.expression ? ts_.getOriginalNode(node.expression) : undefined;
    if (expression && expression.pos >= 0) {
      return Number(context.where_line_of(expression));
    }
    return line_of_the_function;
  };
  const note_the_line = (line: number, value: ts.Expression): ts.Expression =>
    factory.createParenthesizedExpression(
      factory.createBinaryExpression(
        factory.createAssignment(
          factory.createIdentifier(left_from_line_name),
          factory.createNumericLiteral(line),
        ),
        factory.createToken(ts_.SyntaxKind.CommaToken),
        value,
      ),
    );
  const visit_inside_one_body =
    (transformation: ts.TransformationContext) =>
    (node: ts.Node): ts.Node => {
      if (ts_.isFunctionLike(node) || ts_.isClassLike(node)) {
        return node;
      }
      if (ts_.isReturnStatement(node)) {
        return factory.updateReturnStatement(
          node,
          note_the_line(
            line_of_the_statement(node),
            node.expression ?? factory.createIdentifier("undefined"),
          ),
        );
      }
      if (ts_.isThrowStatement(node)) {
        return factory.updateThrowStatement(
          node,
          note_the_line(line_of_the_statement(node), node.expression),
        );
      }
      return ts_.visitEachChild(node, visit_inside_one_body(transformation), transformation);
    };
  return statements.map((statement) => {
    const transformed = ts_.transform(statement, [
      (transformation) => (root: ts.Statement) =>
        visit_inside_one_body(transformation)(root) as ts.Statement,
    ]);
    const one = transformed.transformed[0] as ts.Statement;
    transformed.dispose();
    return one;
  });
}
