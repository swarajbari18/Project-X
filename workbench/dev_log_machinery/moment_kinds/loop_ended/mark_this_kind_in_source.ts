import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks nothing itself, and that is on purpose: a loop statement is one syntax node, marked by
 * one kind, and `loop_iteration`'s marker marks the whole loop - each round's line and the
 * ending's line together, in one try that records the end however the loop is left. This
 * folder holds the ending's data (`make_this_line.ts`), and its example proves the line is made.
 */
export function mark_a_loop_that_ended(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
