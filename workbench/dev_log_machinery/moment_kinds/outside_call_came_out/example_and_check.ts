import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * MK24's other half: the outside call's answer must be recorded. The wrapper written for the
 * outside call is the same one that records the answer after the call.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function read(): number {\n  return JSON.parse("2");\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("run_an_outside_call_inside_its_frame")) {
      return { passed: false, why_not: "The outside call was not wrapped, so no answer is recorded." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replaceAll("run_an_outside_call_inside_its_frame", "run_call_inside_its_frame"),
};
