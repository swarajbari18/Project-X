import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a throw caught in the same function. The marked source must record the catch,
 * with the error it caught.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function try_it(): void {\n  try {\n    throw new Error("no card");\n  } catch (error) {\n    void error;\n  }\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_caught")) {
      return { passed: false, why_not: "The catch is not recorded." };
    }
    if (!marked_source.includes("note_a_threw")) {
      return { passed: false, why_not: "The throw it caught is not recorded." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_caught", "no_catch_note_at_all"),
};
