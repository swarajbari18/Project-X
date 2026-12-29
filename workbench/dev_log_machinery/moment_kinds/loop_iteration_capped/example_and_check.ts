import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * `loop_iteration_capped` has no syntax to mark: the same source comes back unchanged, because
 * the runtime writes the line. A mark that changed the source would be wrong.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function nothingToMarkHere(): number {\n  return 1;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (marked_source.includes("loop_iteration_capped")) {
      return {
        passed: false,
        why_not: "loop_iteration_capped is written by the runtime, not marked into source.",
      };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) => `${marked_source}\n// loop_iteration_capped\n`,
};
