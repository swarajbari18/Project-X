import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * An outside_call_came_out line marks no syntax of its own. The wrapper that
 * outside_call_went_in writes around a call writes both lines of that call: the runtime records
 * the answer or the error after the call. The example in this folder proves the line.
 */
export function mark_an_outside_call_that_came_out(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
