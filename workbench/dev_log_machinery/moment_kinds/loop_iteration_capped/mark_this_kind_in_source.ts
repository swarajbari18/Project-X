import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * `loop_iteration_capped` marks nothing in the source, and that is on purpose: no syntax in a
 * watched file makes it. The runtime writes it when a call reaches its limit of rounds (DL29),
 * from `keep_within_the_limits.ts`. The example in this folder proves the line.
 */
export function mark_a_round_that_was_capped(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
