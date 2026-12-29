import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a try that returns, with a finally. The marked source must record the finally,
 * and must say it ran after a return - never always the end.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function finish(): string {\n  try {\n    return "early";\n  } finally {\n    void 0;\n  }\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_finally_ran")) {
      return { passed: false, why_not: "The finally is not recorded." };
    }
    if (!marked_source.includes('"a return"')) {
      return { passed: false, why_not: "The return that ended the block is not named." };
    }
    if (!marked_source.includes('"an error"')) {
      return { passed: false, why_not: "An error leaving the block could never be named." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.split('"a return"').join('"the end of the block"'),
};
