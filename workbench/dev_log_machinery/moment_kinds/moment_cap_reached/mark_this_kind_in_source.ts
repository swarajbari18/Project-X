import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * `moment_cap_reached` marks nothing in the source, and that is on purpose: no syntax in a
 * watched file makes it. The runtime writes it when a call reaches a limit on the moments it
 * records (DL29, DL40). The example in this folder proves the line.
 */
export function mark_a_moment_that_was_capped(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
