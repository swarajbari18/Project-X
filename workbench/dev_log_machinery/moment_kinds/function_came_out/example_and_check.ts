import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * MK2: an async function answers "paid". Its came-out line must hold the settled answer, not the
 * promise. The marked source keeps the came-out kind in the same wrapper as the went-in kind.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export async function pay(): Promise<string> {\n  return "paid";\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes('came_out_kind: "function_came_out"')) {
      return { passed: false, why_not: "The came-out kind is missing from the wrapper." };
    }
    if (!marked_source.includes("async () =>")) {
      return { passed: false, why_not: "The async body is not an async closure, so the answer would be a promise." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("async () =>", "() =>"),
};
