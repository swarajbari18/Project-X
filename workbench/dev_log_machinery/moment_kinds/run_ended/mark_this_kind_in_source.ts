import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * `run ended` marks nothing in the source, and that is on purpose: no syntax in a watched file
 * makes it. The workbench's own runtime writes it when a recording closes (DL1, DL18), from the
 * starter and from the workbench program when a person stops a story. The example in this
 * folder proves the line.
 */
export function mark_a_run_that_ended(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
