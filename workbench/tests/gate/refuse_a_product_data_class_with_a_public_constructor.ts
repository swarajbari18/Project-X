import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * T22 (low_level_spec.md:1419, PR17 :136): "Create a data object with a wrong input. The subject
 * class is `WatchedRecordingContext`, called as `WatchedRecordingContext.create` with a
 * `tier_1` input that has an empty recording key. The gate spec
 * `refuse_a_product_data_class_with_a_public_constructor.spec.ts` also scans every product data
 * class for a public constructor without `create`, and its broken version is a fixture class
 * under `workbench/tests/gate/` with a public constructor."
 *
 * PR17: "A class that only holds data has a private constructor and a `static create` that
 * checks every input. Classes that hold state are not bound by this."
 *
 * The scan reads the product's own source text. A class only holds data when:
 * - it extends nothing: a class made from another class is not judged by its own members;
 * - it is no Worker or Durable Object entry (it has no `fetch` or `alarm` method): the platform
 *   makes those, not the product (the base spec's reading of PR17 says the same for the
 *   registrar's platform-made class);
 * - no code outside its constructor writes to `this.<field>` (an assignment, `++`, `+=`, or a
 *   mutating method such as `push`) - a class that changes its own state holds state.
 * A class that only holds data must have a private (or protected) constructor and a
 * `static create`.
 */

export type OneProductSource = { path: string; source: string };

export type OneClassInSource = {
  path: string;
  class_name: string;
  only_holds_data: boolean;
  has_a_private_constructor: boolean;
  has_a_public_constructor: boolean;
  has_a_static_create: boolean;
};

/**
 * Replaces every comment and every string with spaces, keeping the text's length and its
 * line breaks, so a `class` written inside a comment or a sample string is never read as code.
 */
export function code_only(source: string): string {
  const out = source.split("");
  let i = 0;
  while (i < source.length) {
    const two = source.slice(i, i + 2);
    if (two === "//") {
      const end = source.indexOf("\n", i);
      const stop = end === -1 ? source.length : end;
      for (let j = i; j < stop; j += 1) out[j] = " ";
      i = stop;
      continue;
    }
    if (two === "/*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end === -1 ? source.length : end + 2;
      for (let j = i; j < stop; j += 1) if (source[j] !== "\n") out[j] = " ";
      i = stop;
      continue;
    }
    const quote = source[i];
    if (quote === '"' || quote === "'" || quote === "`") {
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === "\\") {
          out[j] = " ";
          out[j + 1] = " ";
          j += 2;
          continue;
        }
        if (source[j] === quote) break;
        if (source[j] !== "\n") out[j] = " ";
        j += 1;
      }
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return out.join("");
}

function matching_brace(source: string, open: number): number {
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** The body of a constructor, or of a whole member, at the class body's own depth. */
function constructor_text_of(body: string, from: number): string {
  let depth = 0;
  let i = body.indexOf("(", from);
  for (; i < body.length; i += 1) {
    if (body[i] === "(") depth += 1;
    if (body[i] === ")") {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  const body_open = body.indexOf("{", i);
  if (body_open === -1) {
    return body.slice(from, i + 1);
  }
  const body_close = matching_brace(body, body_open);
  return body.slice(from, body_close + 1);
}

/** Every class written in one source, judged by the rule at the top of this file. */
export function classes_in_one_source(path: string, source: string): OneClassInSource[] {
  const code = code_only(source);
  const found: OneClassInSource[] = [];
  for (const match of code.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g)) {
    const open = code.indexOf("{", match.index);
    if (open === -1) {
      continue;
    }
    const close = matching_brace(code, open);
    if (close === -1) {
      continue;
    }
    const header = code.slice(match.index, open);
    const body = code.slice(open + 1, close);
    const constructor_match = /(?:^|\n)\s*(private\s+|protected\s+|public\s+)?constructor\s*\(/.exec(body);
    let has_a_private_constructor = false;
    let has_a_public_constructor = false;
    let constructor_text = "";
    if (constructor_match) {
      const modifier = (constructor_match[1] ?? "").trim();
      has_a_private_constructor = modifier === "private" || modifier === "protected";
      has_a_public_constructor = !has_a_private_constructor;
      constructor_text = constructor_text_of(body, constructor_match.index);
    } else {
      // A class with no written constructor has the language's default public one.
      has_a_public_constructor = true;
    }
    const without_the_constructor = constructor_match
      ? body.slice(0, constructor_match.index) +
        body.slice(constructor_match.index + constructor_text.length)
      : body;
    const holds_state =
      /\bextends\b/.test(header) ||
      /(?:^|\n)\s*(?:async\s+)?(?:fetch|alarm)\s*\(/.test(body) ||
      /\bthis\s*\.\s*[A-Za-z_$][\w$]*\s*(?:=(?!=)|\+\+|--|\+=|-=|\*=|\/=)|\bthis\s*\.\s*[A-Za-z_$][\w$]*\s*\.\s*(?:push|set|add|delete|splice)\s*\(/.test(
        without_the_constructor,
      );
    found.push({
      path,
      class_name: match[1]!,
      only_holds_data: !holds_state,
      has_a_private_constructor,
      has_a_public_constructor,
      has_a_static_create: /\bstatic\s+create/.test(body),
    });
  }
  return found;
}

/**
 * Every product data class that exposes a public constructor without `create`, which PR17
 * refuses. The words name the class and its file, so the owner can find it.
 */
export function data_classes_with_a_public_constructor_without_create(
  sources: readonly OneProductSource[],
): string[] {
  const refused: string[] = [];
  for (const { path, source } of sources) {
    for (const one of classes_in_one_source(path, source)) {
      if (!one.only_holds_data) {
        continue;
      }
      if (one.has_a_public_constructor && !one.has_a_static_create) {
        refused.push(`${one.class_name} in ${path}`);
      }
    }
  }
  return refused;
}

/**
 * PR17's scan over every product data class. Fails with its own words when one exposes a public
 * constructor without `create`, or when a data class has a create but no private constructor.
 */
export function assert_no_product_data_class_exposes_a_public_constructor_without_create(
  sources: readonly OneProductSource[],
): void {
  const refused = data_classes_with_a_public_constructor_without_create(sources);
  if (refused.length > 0) {
    throw new Error(
      `The scan: a class that only holds data has a private constructor and a static create that checks every input (PR17, :136); these data classes expose a public constructor without create: ${refused.join(", ")}.`,
    );
  }
  for (const { path, source } of sources) {
    for (const one of classes_in_one_source(path, source)) {
      if (one.only_holds_data && one.has_a_static_create && !one.has_a_private_constructor) {
        throw new Error(
          `The scan: a class that only holds data has a private constructor and a static create (PR17, :136); ${one.class_name} in ${path} has create but a public constructor.`,
        );
      }
    }
  }
}

/**
 * The subject's check: `WatchedRecordingContext.create` with a tier_1 input that has an empty
 * recording key throws, and no object exists.
 */
export function assert_the_create_refuses_a_tier_1_context_with_no_recording_key(
  make_it: () => unknown,
): void {
  let made: unknown;
  let thrown: unknown;
  try {
    made = make_it();
  } catch (error) {
    thrown = error;
  }
  if (!(thrown instanceof Error)) {
    throw new Error(
      `The create: a tier_1 WatchedRecordingContext with an empty recording key is a wrong input, so create must throw (PR17, :136); it answered ${JSON.stringify(thrown === undefined ? made : thrown)}.`,
    );
  }
  if (made !== undefined) {
    throw new Error(
      "The create: no object exists after the throw; create gave one back anyway.",
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_data_class_row_in_order = ["The create:", "The scan:"];

/**
 * T22's broken version of the create joint (:1419, PR17): the empty recording key is not
 * checked, so `create` gives back an object for a wrong input.
 *
 * The scan's broken version is the fixture class with a public constructor, and it is run
 * inside the spec itself, over the fixture's text: no product text is replaced for it.
 */
export const broken_versions_of_the_data_class_row: BrokenVersionOfThisRow[] = [
  {
    name: "the empty recording key is not checked",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/read_watched_recording_context.ts",
      text: "      if (!fields.recording_key_for_tier_1.trim()) {",
      by: "      if (false) {",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The create:",
  },
];
