import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

const NAMES_OF_HELPERS_THIS_STEP_WRITES = new Set([
  "run_call_inside_its_frame",
  "run_generator_call_inside_its_frame",
  "run_an_outside_call_inside_its_frame",
  "make_one_line",
]);

type ChainLink =
  | { kind: "property"; optional: boolean; name: ts.MemberName }
  | { kind: "element"; optional: boolean; key: ts.Expression }
  | {
      kind: "call";
      optional: boolean;
      arguments: readonly ts.Expression[];
      callee_text: string;
      /** The source line this call is written on. */
      line_in_source: number;
      whether_callee_is_watched_code: boolean;
    };

type FlattenedChain = {
  base: ts.Expression;
  links: ChainLink[];
  /** A chain that starts at `super` or `import` keeps its own call semantics; it is not rewritten. */
  whether_it_starts_at_super_or_import: boolean;
};

/**
 * Marks a call whose target cannot be resolved: it counts as outside code (the mark step's own
 * rule). A method call becomes:
 *
 *     ((__wb_receiver) => ((__wb_callee) => ((__wb_args) =>
 *       run_an_outside_call_inside_its_frame(
 *         <place number>, "<the call's name>", __wb_receiver, __wb_args,
 *         () => Reflect.apply(__wb_callee, __wb_receiver, __wb_args),
 *       ))([<the arguments as written>]))(__wb_receiver.<name>))(<the object it was made on>)
 *
 * A call that is no method is the same without the receiver:
 *
 *     ((__wb_callee) => ((__wb_args) => run_an_outside_call_inside_its_frame(
 *       <place number>, "<the call's name>", undefined, __wb_args,
 *       () => Reflect.apply(__wb_callee, undefined, __wb_args),
 *     ))([<the arguments as written>]))(<the callee as written>)
 *
 * Every hoisted expression is passed as an argument of an arrow call, so it is evaluated at the
 * original place, in the original order (object, then key, then callee, then arguments), and an
 * `await`, `yield`, `super`, `this`, `arguments` or `new.target` in it keeps its meaning. When an
 * argument holds an `await` or `yield`, the arguments stay in the argument list of that call
 * (their one legal place) and the receiver and callee are handed over as the first argument.
 *
 * An optional chain (`a?.b(x)`, `a.b?.(x)`, `f?.(x)`) is rewritten one optional link at a time,
 * from the first: `((__wb_object) => __wb_object == null ? void 0 : <the rest>)(<the object>)`.
 * The short-circuit therefore skips the links, the arguments and their side effects exactly as
 * the chain written by hand does, and a non-optional link after a short-circuit still throws as
 * it did. The calls inside the chain are marked too, each in its own frame. A chain whose guarded
 * tail holds an `await` or `yield` is left as written: that expression cannot sit inside the
 * guard without changing what it means.
 */
export function mark_an_outside_call_that_went_in(
  node: ts.Node,
  context: MarkingOneSourceFile,
): ts.Node | undefined {
  const ts_ = context.typescript;
  if (
    !ts_.isCallExpression(node) &&
    !ts_.isPropertyAccessExpression(node) &&
    !ts_.isElementAccessExpression(node)
  ) {
    return undefined;
  }
  // Whether this node is part of an optional chain is decided on the whole chain, from its top.
  const top = outermost_chain_node(node, ts_);
  const whole_chain = flatten_the_chain(top, context);
  if (whole_chain.links.some((link) => link.optional)) {
    // One optional chain is rewritten once, from its outermost node: the calls inside it are
    // marked by that one rewrite, in chain order.
    if (top !== node) {
      return undefined;
    }
    if (
      whole_chain.whether_it_starts_at_super_or_import ||
      !whole_chain.links.some((link) => link.kind === "call")
    ) {
      return undefined;
    }
    const first_optional = whole_chain.links.findIndex((link) => link.optional);
    if (whole_chain.links.slice(first_optional).some((link) => holds_await_or_yield(link, ts_))) {
      // The guarded tail holds an `await` or `yield`. It cannot sit inside the guard arrow,
      // so the call is prepared behind the guard and the arguments are handed to a native
      // optional call, which keeps the short-circuit. When this shape cannot keep the
      // meaning exactly, the chain stays as written.
      const guarded_call = the_guarded_call_when_its_tail_holds_await(whole_chain.links, first_optional, whole_chain.base, context);
      if (guarded_call) {
        return guarded_call;
      }
      // A call link's own optional call is handled by make_the_call's wrapper; a property
      // guard with an await tail is not.
      if (whole_chain.links.slice(first_optional).some((link) => link.optional && link.kind !== "call")) {
        return undefined;
      }
    }
    return continue_the_chain(whole_chain.links, 0, whole_chain.base, undefined, context);
  }
  if (!ts_.isCallExpression(node)) {
    return undefined;
  }
  if (whole_chain.whether_it_starts_at_super_or_import) {
    return undefined;
  }
  const callee = node.expression;
  if (ts_.isIdentifier(callee) && NAMES_OF_HELPERS_THIS_STEP_WRITES.has(callee.text)) {
    return undefined;
  }
  const line_in_source = Number(context.where_line_of(ts_.getOriginalNode(node)));
  const place: PlaceOfTheNextCall | undefined = ts_.isPropertyAccessExpression(callee)
    ? { object: callee.expression, key: callee.name as ts.Expression, whether_element_access: false }
    : ts_.isElementAccessExpression(callee)
      ? { object: callee.expression, key: callee.argumentExpression, whether_element_access: true }
      : undefined;
  return make_the_call(context, {
    place,
    callee: place ? undefined : callee,
    arguments: node.arguments,
    callee_text: text_of_a_node(callee, context),
    line_in_source,
    optional: false,
    whether_callee_is_watched_code: context.whether_a_callee_is_watched_code(callee),
  });
}

function holds_await_or_yield_in(nodes: readonly ts.Node[], ts_: typeof ts): boolean {
  let found = false;
  const look = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (ts_.isAwaitExpression(node) || ts_.isYieldExpression(node)) {
      found = true;
      return;
    }
    if (ts_.isFunctionLike(node)) {
      return;
    }
    ts_.forEachChild(node, look);
  };
  nodes.forEach(look);
  return found;
}

function holds_await_or_yield(link: ChainLink, ts_: typeof ts): boolean {
  const roots: ts.Node[] =
    link.kind === "call" ? [...link.arguments] : link.kind === "element" ? [link.key] : [];
  return holds_await_or_yield_in(roots, ts_);
}

function is_a_chain_link_node(node: ts.Node, ts_: typeof ts): boolean {
  return (
    ts_.isCallExpression(node) ||
    ts_.isPropertyAccessExpression(node) ||
    ts_.isElementAccessExpression(node)
  );
}

/** The node at the top of this chain: the last link before a parenthesis or a non-chain parent. */
function outermost_chain_node(node: ts.Node, ts_: typeof ts): ts.Node {
  let current: ts.Node = node;
  for (;;) {
    const parent = current.parent;
    if (
      parent &&
      is_a_chain_link_node(parent, ts_) &&
      (parent as ts.CallExpression | ts.PropertyAccessExpression | ts.ElementAccessExpression)
        .expression === current
    ) {
      current = parent;
      continue;
    }
    return current;
  }
}

/**
 * The written text of a node. A parsed node gives its own text; a node this step made has no
 * position, so the printer writes it from what it holds.
 */
function text_of_a_node(node: ts.Node, context: MarkingOneSourceFile): string {
  if (node.pos >= 0) {
    return node.getText(context.source_file);
  }
  const printer = context.typescript.createPrinter();
  return printer.printNode(context.typescript.EmitHint.Unspecified, node, context.source_file);
}

/** The links from the base up to `node`, in the order they are evaluated. */
function flatten_the_chain(node: ts.Node, context: MarkingOneSourceFile): FlattenedChain {
  const ts_ = context.typescript;
  const links: ChainLink[] = [];
  let current: ts.Expression = node as ts.Expression;
  for (;;) {
    if (current.pos < 0) {
      // A node the mark step itself made (an already-rewritten call): it is a value, not a
      // further link of this chain.
      break;
    }
    if (ts_.isCallExpression(current)) {
      links.push({
        kind: "call",
        optional: current.questionDotToken !== undefined,
        arguments: current.arguments,
        // A callee this step already rewrote has no real position; the printer names it from
        // what it holds, without asking for a position.
        callee_text: text_of_a_node(current.expression, context),
        line_in_source: Number(context.where_line_of(current)),
        whether_callee_is_watched_code:
          ts_.isIdentifier(current.expression) &&
          NAMES_OF_HELPERS_THIS_STEP_WRITES.has(current.expression.text)
            ? true
            : context.whether_a_callee_is_watched_code(current.expression),
      });
      current = current.expression;
      continue;
    }
    if (ts_.isPropertyAccessExpression(current)) {
      links.push({
        kind: "property",
        optional: current.questionDotToken !== undefined,
        name: current.name,
      });
      current = current.expression;
      continue;
    }
    if (ts_.isElementAccessExpression(current)) {
      links.push({
        kind: "element",
        optional: current.questionDotToken !== undefined,
        key: current.argumentExpression,
      });
      current = current.expression;
      continue;
    }
    break;
  }
  return {
    base: current,
    links: links.reverse(),
    whether_it_starts_at_super_or_import:
      current.kind === ts_.SyntaxKind.SuperKeyword || current.kind === ts_.SyntaxKind.ImportKeyword,
  };
}

type PlaceOfTheNextCall = {
  object: ts.Expression;
  key: ts.Expression;
  whether_element_access: boolean;
};

function identifier(name: string, factory: typeof ts.factory): ts.Identifier {
  return factory.createIdentifier(name);
}

function call_of(
  callee: ts.Expression,
  args: readonly ts.Expression[],
  factory: typeof ts.factory,
): ts.CallExpression {
  return factory.createCallExpression(callee, undefined, [...args]);
}

function arrow_with_one_parameter(
  parameter_name: string,
  body: ts.Expression,
  factory: typeof ts.factory,
  ts_: typeof ts,
): ts.ArrowFunction {
  return factory.createArrowFunction(
    undefined,
    undefined,
    [factory.createParameterDeclaration(undefined, undefined, parameter_name)],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    body,
  );
}

function arrow_with_no_parameter(
  body: ts.Expression,
  factory: typeof ts.factory,
  ts_: typeof ts,
): ts.ArrowFunction {
  return factory.createArrowFunction(
    undefined,
    undefined,
    [],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    body,
  );
}

function void_zero(factory: typeof ts.factory): ts.Expression {
  return factory.createVoidExpression(factory.createNumericLiteral(0));
}

function must_be_nullish(
  value: ts.Expression,
  when_true: ts.Expression,
  when_false: ts.Expression,
  factory: typeof ts.factory,
  ts_: typeof ts,
): ts.ConditionalExpression {
  return factory.createConditionalExpression(
    factory.createBinaryExpression(value, ts_.SyntaxKind.EqualsEqualsToken, factory.createNull()),
    factory.createToken(ts_.SyntaxKind.QuestionToken),
    when_true,
    factory.createToken(ts_.SyntaxKind.ColonToken),
    when_false,
  );
}

/**
 * Walks one chain link at a time. `value` is the expression of the value so far; `place` is the
 * object and key of the last property access, kept unevaluated until a call needs the receiver.
 */
function continue_the_chain(
  links: readonly ChainLink[],
  index: number,
  value: ts.Expression,
  place: PlaceOfTheNextCall | undefined,
  context: MarkingOneSourceFile,
): ts.Expression {
  const ts_ = context.typescript;
  const factory = context.factory;
  if (index === links.length) {
    return value;
  }
  const link = links[index]!;
  if (link.kind === "property" || link.kind === "element") {
    const key = link.kind === "property" ? (link.name as ts.Expression) : link.key;
    const access = (object: ts.Expression): ts.Expression =>
      link.kind === "property"
        ? factory.createPropertyAccessExpression(object, link.name)
        : factory.createElementAccessExpression(object, link.key);
    if (!link.optional) {
      return continue_the_chain(
        links,
        index + 1,
        access(value),
        { object: value, key, whether_element_access: link.kind === "element" },
        context,
      );
    }
    // The optional link: the rest of the chain runs only when the object is neither null nor
    // undefined, and the whole chain is then void 0.
    const object_identifier = identifier("__wb_object", factory);
    const rest = continue_the_chain(
      links,
      index + 1,
      access(object_identifier),
      { object: object_identifier, key, whether_element_access: link.kind === "element" },
      context,
    );
    const guarded = must_be_nullish(object_identifier, void_zero(factory), rest, factory, ts_);
    return call_of(
      arrow_with_one_parameter("__wb_object", guarded, factory, ts_),
      [value],
      factory,
    );
  }

  const made = make_the_call(context, {
    place,
    callee: place ? undefined : value,
    arguments: link.arguments,
    callee_text: link.callee_text,
    line_in_source: link.line_in_source,
    optional: link.optional,
    whether_callee_is_watched_code: link.whether_callee_is_watched_code,
  });
  return continue_the_chain(links, index + 1, made, undefined, context);
}

type OneCallToMake = {
  place: PlaceOfTheNextCall | undefined;
  callee: ts.Expression | undefined;
  /** The receiver when the callee is already bound (the guarded tail's wrapper). */
  receiver?: ts.Expression;
  arguments: readonly ts.Expression[];
  callee_text: string;
  /** The source line the call is written on: the place row keeps it. */
  line_in_source: number;
  optional: boolean;
  whether_callee_is_watched_code: boolean;
};

function access_of_a_link(
  link: ChainLink,
  object: ts.Expression,
  factory: typeof ts.factory,
  ts_: typeof ts,
): ts.Expression {
  if (link.kind === "property") {
    return factory.createPropertyAccessExpression(object, link.name);
  }
  if (link.kind === "element") {
    return factory.createElementAccessExpression(object, link.key);
  }
  throw new Error(`A call link has no access of its own: ${ts_.SyntaxKind[link.kind as never] ?? link.kind}`);
}

/**
 * The guarded call when the tail after the first optional link holds an `await` or `yield`.
 *
 * The guard arrow cannot contain the `await`, so it only prepares the call: it guards the
 * object, reads the receiver and the callee once, and hands back a function that opens the
 * call's frame. That function is then called through a native optional call, `?.(...)`, so the
 * arguments are evaluated only when the guard did not short-circuit, exactly as written.
 *
 *     a?.b.c(await x)
 *     ((__wb_object) => __wb_object == null ? void 0 :
 *       ((__wb_receiver) => ((__wb_callee) => (...__wb_args) =>
 *         run_an_outside_call_inside_its_frame(place, "a.b.c", __wb_receiver, __wb_args,
 *           () => Reflect.apply(__wb_callee, __wb_receiver, __wb_args)))(__wb_receiver.c)
 *       )(__wb_object.b)
 *     )(a)?.(await x)
 *
 * Returns undefined when the shape is not one this rewrite keeps exactly (several calls, a
 * key that holds `await`, an optional link inside the tail), so the chain stays as written.
 */
function the_guarded_call_when_its_tail_holds_await(
  links: readonly ChainLink[],
  optional_index: number,
  base: ts.Expression,
  context: MarkingOneSourceFile,
): ts.Expression | undefined {
  const ts_ = context.typescript;
  const factory = context.factory;
  const before_the_optional = links.slice(0, optional_index);
  if (before_the_optional.some((link) => link.kind === "call" || link.optional)) {
    return undefined;
  }
  const the_optional_link = links[optional_index]!;
  if (the_optional_link.kind === "call") {
    return undefined;
  }
  if (the_optional_link.kind === "element" && holds_await_or_yield_in([the_optional_link.key], ts_)) {
    return undefined;
  }
  const after_the_optional = links.slice(optional_index + 1);
  const call_index = after_the_optional.findIndex((link) => link.kind === "call");
  if (call_index === -1 || call_index !== after_the_optional.length - 1) {
    return undefined;
  }
  const before_the_call = after_the_optional.slice(0, call_index);
  if (
    before_the_call.some(
      (link) => link.optional || (link.kind === "element" && holds_await_or_yield_in([link.key], ts_)),
    )
  ) {
    return undefined;
  }
  const call_link = after_the_optional[call_index] as Extract<ChainLink, { kind: "call" }>;
  if (!holds_await_or_yield_in(call_link.arguments, ts_)) {
    return undefined;
  }

  let value: ts.Expression = base;
  for (const link of before_the_optional) {
    value = access_of_a_link(link, value, factory, ts_);
  }

  const object_identifier = identifier("__wb_object", factory);
  const receiver_identifier = identifier("__wb_receiver", factory);
  const callee_identifier = identifier("__wb_callee", factory);
  const arguments_identifier = identifier("__wb_args", factory);

  // The optional link is part of the access chain: `a?.b.c` guards `a`, and the callee is
  // `a.b.c` with `a.b` as the receiver.
  const access_links: ChainLink[] = [the_optional_link, ...before_the_call];
  const last = access_links[access_links.length - 1]!;
  const receiver_expression = access_links
    .slice(0, access_links.length - 1)
    .reduce<ts.Expression>((object, link) => access_of_a_link(link, object, factory, ts_), object_identifier);
  const callee_read = access_of_a_link(last, receiver_identifier, factory, ts_);

  const invocation = make_the_call(context, {
    place: undefined,
    callee: callee_identifier,
    receiver: receiver_identifier,
    arguments: [factory.createSpreadElement(arguments_identifier)],
    callee_text: call_link.callee_text,
    line_in_source: call_link.line_in_source,
    optional: false,
    whether_callee_is_watched_code: call_link.whether_callee_is_watched_code,
  });
  const wrapper = factory.createArrowFunction(
    undefined,
    undefined,
    [
      factory.createParameterDeclaration(
        undefined,
        factory.createToken(ts_.SyntaxKind.DotDotDotToken),
        arguments_identifier,
      ),
    ],
    undefined,
    factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
    invocation,
  );
  // An optional call is guarded on its callee before the arguments run: the wrapper is
  // undefined exactly when the callee is, so the native optional call skips the arguments.
  const wrapper_or_undefined = call_link.optional
    ? must_be_nullish(callee_identifier, void_zero(factory), wrapper, factory, ts_)
    : wrapper;

  const guarded = must_be_nullish(
    object_identifier,
    void_zero(factory),
    call_of(
      arrow_with_one_parameter(
        "__wb_receiver",
        call_of(
          arrow_with_one_parameter("__wb_callee", wrapper_or_undefined, factory, ts_),
          [callee_read],
          factory,
        ),
        factory,
        ts_,
      ),
      [receiver_expression],
      factory,
    ),
    factory,
    ts_,
  );
  const prepared = call_of(
    arrow_with_one_parameter("__wb_object", guarded, factory, ts_),
    [value],
    factory,
  );
  return factory.createCallChain(
    prepared,
    factory.createToken(ts_.SyntaxKind.QuestionDotToken),
    undefined,
    [...call_link.arguments],
  );
}

/**
 * The call itself, in a frame, with its receiver, callee and arguments each evaluated once and in
 * the order they were written. A watched callee is not framed (it opens its own frame), and an
 * optional call is guarded on its callee before the arguments are evaluated.
 */
function make_the_call(context: MarkingOneSourceFile, one: OneCallToMake): ts.Expression {
  const ts_ = context.typescript;
  const factory = context.factory;
  const callee_identifier = identifier("__wb_callee", factory);
  const arguments_identifier = identifier("__wb_args", factory);
  const receiver_identifier = identifier("__wb_receiver", factory);
  const receiver_words =
    one.receiver ?? (one.place ? receiver_identifier : factory.createIdentifier("undefined"));
  const whether_arguments_must_stay_at_the_call_site = holds_await_or_yield_in(one.arguments, ts_);

  // The call is always made from the bound callee, so the target is read exactly once.
  let call_expression: ts.Expression;
  if (one.whether_callee_is_watched_code) {
    call_expression = call_of(
      factory.createPropertyAccessExpression(identifier("Reflect", factory), "apply"),
      [callee_identifier, receiver_words, arguments_identifier],
      factory,
    );
  } else {
    const place_number = context.remember_place({
      file: context.relative_path,
      line: one.line_in_source,
      function_name: one.callee_text,
      class_name: "",
      name: one.callee_text,
      kind_word: "outside_call_went_in",
      source_text_of_the_test: "",
      written_types: "",
      written_inside: "",
      asks_an_ai_model: false,
    });
    context.helper_names_used.add("run_an_outside_call_inside_its_frame");
    call_expression = call_of(
      identifier("run_an_outside_call_inside_its_frame", factory),
      [
        factory.createNumericLiteral(place_number),
        factory.createStringLiteral(one.callee_text),
        receiver_words,
        arguments_identifier,
        arrow_with_no_parameter(
          call_of(
            factory.createPropertyAccessExpression(identifier("Reflect", factory), "apply"),
            [callee_identifier, receiver_words, arguments_identifier],
            factory,
          ),
          factory,
          ts_,
        ),
      ],
      factory,
    );
  }

  if (
    one.place &&
    one.place.whether_element_access &&
    holds_await_or_yield_in([one.place.key], ts_) &&
    !one.optional
  ) {
    // The key holds an `await` or `yield`. It stays in an object literal in the argument list
    // of this call, the one place it is allowed, and the receiver and callee are read from
    // that object in the written order: object, key, callee, arguments.
    const pair_identifier = identifier("__wb_pair", factory);
    return call_of(
      factory.createArrowFunction(
        undefined,
        undefined,
        [
          factory.createParameterDeclaration(undefined, undefined, pair_identifier),
          factory.createParameterDeclaration(
            undefined,
            factory.createToken(ts_.SyntaxKind.DotDotDotToken),
            arguments_identifier,
          ),
        ],
        undefined,
        factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
        call_of(
          arrow_with_one_parameter(
            "__wb_receiver",
            call_of(
              arrow_with_one_parameter("__wb_callee", call_expression, factory, ts_),
              [
                factory.createElementAccessExpression(
                  receiver_identifier,
                  factory.createPropertyAccessExpression(pair_identifier, "key"),
                ),
              ],
              factory,
            ),
            factory,
            ts_,
          ),
          [factory.createPropertyAccessExpression(pair_identifier, "receiver")],
          factory,
        ),
      ),
      [
        factory.createObjectLiteralExpression(
          [
            factory.createPropertyAssignment("receiver", one.place.object),
            factory.createPropertyAssignment("key", one.place.key),
          ],
          false,
        ),
        ...one.arguments,
      ],
      factory,
    );
  }

  if (
    one.optional &&
    (whether_arguments_must_stay_at_the_call_site ||
      (one.place && holds_await_or_yield_in([one.place.key], ts_)))
  ) {
    // The call is optional and the arguments hold an `await` or `yield`. A native optional call
    // on a prepared wrapper keeps the short-circuit: the wrapper is undefined exactly when the
    // callee is nullish, so the arguments are not evaluated then, and the frame opens in it.
    const wrapper = factory.createArrowFunction(
      undefined,
      undefined,
      [
        factory.createParameterDeclaration(
          undefined,
          factory.createToken(ts_.SyntaxKind.DotDotDotToken),
          arguments_identifier,
        ),
      ],
      undefined,
      factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
      call_expression,
    );
    if (one.place && holds_await_or_yield_in([one.place.key], ts_)) {
      // The key holds the await: it stays in a pair object at the call site, and the callee is
      // read from that pair behind the optional call.
      const pair_identifier = identifier("__wb_pair", factory);
      return factory.createCallChain(
        call_of(
          arrow_with_one_parameter(
            "__wb_pair",
            call_of(
              arrow_with_one_parameter(
                "__wb_receiver",
                call_of(
                  arrow_with_one_parameter(
                    "__wb_callee",
                    must_be_nullish(callee_identifier, void_zero(factory), wrapper, factory, ts_),
                    factory,
                    ts_,
                  ),
                  [
                    factory.createElementAccessExpression(
                      receiver_identifier,
                      factory.createPropertyAccessExpression(pair_identifier, "key"),
                    ),
                  ],
                  factory,
                ),
                factory,
                ts_,
              ),
              [factory.createPropertyAccessExpression(pair_identifier, "receiver")],
              factory,
            ),
            factory,
            ts_,
          ),
          [
            factory.createObjectLiteralExpression(
              [
                factory.createPropertyAssignment("receiver", one.place.object),
                factory.createPropertyAssignment("key", one.place.key),
              ],
              false,
            ),
          ],
          factory,
        ),
        factory.createToken(ts_.SyntaxKind.QuestionDotToken),
        undefined,
        [...one.arguments],
      );
    }
    const prepared = one.place
      ? call_of(
          arrow_with_one_parameter(
            "__wb_receiver",
            call_of(
              arrow_with_one_parameter(
                "__wb_callee",
                must_be_nullish(callee_identifier, void_zero(factory), wrapper, factory, ts_),
                factory,
                ts_,
              ),
              [
                one.place.whether_element_access
                  ? factory.createElementAccessExpression(receiver_identifier, one.place.key)
                  : factory.createPropertyAccessExpression(receiver_identifier, one.place.key as ts.MemberName),
              ],
              factory,
            ),
            factory,
            ts_,
          ),
          [one.place.object],
          factory,
        )
      : call_of(
          arrow_with_one_parameter(
            "__wb_callee",
            must_be_nullish(callee_identifier, void_zero(factory), wrapper, factory, ts_),
            factory,
            ts_,
          ),
          [one.callee!],
          factory,
        );
    return factory.createCallChain(
      prepared,
      factory.createToken(ts_.SyntaxKind.QuestionDotToken),
      undefined,
      [...one.arguments],
    );
  }

  if (whether_arguments_must_stay_at_the_call_site && !one.optional) {
    // The arguments hold an `await` or `yield`: they stay in the argument list of this call,
    // which is the one place they are allowed. The receiver and callee go first, in order.
    const rest_parameter = factory.createParameterDeclaration(
      undefined,
      factory.createToken(ts_.SyntaxKind.DotDotDotToken),
      arguments_identifier,
    );
    if (one.place) {
      const parameter = factory.createParameterDeclaration(
        undefined,
        undefined,
        factory.createArrayBindingPattern([
          factory.createBindingElement(undefined, undefined, receiver_identifier),
          factory.createBindingElement(undefined, undefined, callee_identifier),
        ]),
      );
      return call_of(
        factory.createArrowFunction(
          undefined,
          undefined,
          [parameter, rest_parameter],
          undefined,
          factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
          call_expression,
        ),
        [
          call_of(
            arrow_with_one_parameter(
              "__wb_receiver",
              factory.createArrayLiteralExpression(
                [
                  receiver_identifier,
                  one.place.whether_element_access
                    ? factory.createElementAccessExpression(receiver_identifier, one.place.key)
                    : factory.createPropertyAccessExpression(receiver_identifier, one.place.key as ts.MemberName),
                ],
                false,
              ),
              factory,
              ts_,
            ),
            [one.place.object],
            factory,
          ),
          ...one.arguments,
        ],
        factory,
      );
    }
    return call_of(
      factory.createArrowFunction(
        undefined,
        undefined,
        [factory.createParameterDeclaration(undefined, undefined, callee_identifier), rest_parameter],
        undefined,
        factory.createToken(ts_.SyntaxKind.EqualsGreaterThanToken),
        call_expression,
      ),
      [one.callee!, ...one.arguments],
      factory,
    );
  }

  // The guard is around the arguments arrow, so the arguments are not evaluated at all when the
  // callee is null or undefined, exactly as the chain written by hand does.
  const arguments_arrow = call_of(
    arrow_with_one_parameter("__wb_args", call_expression, factory, ts_),
    [factory.createArrayLiteralExpression([...one.arguments], false)],
    factory,
  );
  const guarded = one.optional
    ? must_be_nullish(callee_identifier, void_zero(factory), arguments_arrow, factory, ts_)
    : arguments_arrow;
  if (one.place) {
    const get_the_callee = call_of(
      arrow_with_one_parameter("__wb_callee", guarded, factory, ts_),
      [
        one.place.whether_element_access
          ? factory.createElementAccessExpression(receiver_identifier, one.place.key)
          : factory.createPropertyAccessExpression(receiver_identifier, one.place.key as ts.MemberName),
      ],
      factory,
    );
    return call_of(
      arrow_with_one_parameter("__wb_receiver", get_the_callee, factory, ts_),
      [one.place.object],
      factory,
    );
  }
  return call_of(
    arrow_with_one_parameter("__wb_callee", guarded, factory, ts_),
    [one.callee!],
    factory,
  );
}
