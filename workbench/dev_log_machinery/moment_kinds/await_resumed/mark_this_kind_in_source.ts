import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * Marks nothing itself, and that is on purpose: an `await` is one syntax node, marked by one
 * kind, and `await_suspended`'s marker marks the whole wait - the suspended line and the
 * resumed line together. This folder holds the resumed line's data (`make_this_line.ts`), and
 * its example proves the line is made.
 */
export function mark_a_wait_that_resumed(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
