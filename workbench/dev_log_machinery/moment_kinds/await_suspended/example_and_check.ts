import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: an async function awaiting a promise. The marked source must record the wait,
 * with the awaited value and the answer, and must keep the await itself.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export async function read(): Promise<number> {\n  return await Promise.resolve(1);\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_wait_suspended")) {
      return { passed: false, why_not: "The wait is not recorded." };
    }
    if (!marked_source.includes("note_a_wait_resumed")) {
      return { passed: false, why_not: "The answer of the wait is not recorded." };
    }
    if (!marked_source.includes("await")) {
      return { passed: false, why_not: "The await itself was taken away." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_wait_suspended", "no_wait_note_at_all"),
};
