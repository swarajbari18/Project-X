import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * A function_came_out line marks no syntax of its own. The wrapper that function_went_in writes
 * around a call writes both lines of that call: the frame helper closes the call with this kind
 * when the call's work has settled. The example in this folder proves the line.
 */
export function mark_a_function_that_came_out(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
