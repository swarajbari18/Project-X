import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example of MK1: `rename("rose")` is entered. The marked source must open the call through
 * the frame helper with both kinds of the call, and hand the parameter by name.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function rename(flower: string): string {\n  return flower.toUpperCase();\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("run_call_inside_its_frame")) {
      return { passed: false, why_not: "The function was not wrapped in the frame helper." };
    }
    if (!marked_source.includes('went_in_kind: "function_went_in"')) {
      return { passed: false, why_not: "The went-in kind is missing." };
    }
    if (!marked_source.includes('came_out_kind: "function_came_out"')) {
      return { passed: false, why_not: "The came-out kind is missing." };
    }
    if (!marked_source.includes("flower")) {
      return { passed: false, why_not: "The parameter is not handed by name." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace('went_in_kind: "function_went_in"', 'went_in_kind: "outside_call_went_in"'),
};
