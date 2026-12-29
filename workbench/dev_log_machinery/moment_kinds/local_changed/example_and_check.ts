import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a local set once and then changed. The marked source must record the declaration
 * and the later write, each by its own note.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function count(): number {\n  let n = 0;\n  n = n + 1;\n  return n;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_declared_local")) {
      return { passed: false, why_not: "The first write of the local is not recorded." };
    }
    if (!marked_source.includes("note_a_local_write")) {
      return { passed: false, why_not: "The second write of the local is not recorded." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_local_write", "no_note_at_all"),
};
