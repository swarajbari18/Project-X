import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a function that throws. The marked source must record the throw before it, and
 * must keep the throw of the same expression.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function fail(): never {\n  throw new Error("no card");\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_threw")) {
      return { passed: false, why_not: "The throw is not recorded." };
    }
    if (!marked_source.includes("throw")) {
      return { passed: false, why_not: "The throw itself was taken away." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_threw", "no_throw_note_at_all"),
};
