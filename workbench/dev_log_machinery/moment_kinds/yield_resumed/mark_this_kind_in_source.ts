import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks nothing itself, and that is on purpose: a `yield` is one syntax node, marked by one
 * kind, and `yield_suspended`'s marker marks both ends of it. The normal resume's value is
 * written by the marked source; a throw or an early closing is written by the generator's own
 * resume method in the frame helper. This folder holds the resumed line's data
 * (`make_this_line.ts`), and its example proves the line is made.
 */
export function mark_a_yield_that_resumed(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
