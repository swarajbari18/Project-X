import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * `run ended` has no syntax to mark: the same source comes back unchanged, because the runtime
 * writes the line. A mark that changed the source would be wrong.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function nothingToMarkHere(): number {\n  return 1;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (marked_source.includes("run ended")) {
      return { passed: false, why_not: "run ended is written by the runtime, not marked into source." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) => `${marked_source}\n// run ended\n`,
};
