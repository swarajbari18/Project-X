import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a generator giving one value out and getting one back. The marked source must
 * record both ends of the yield, and must keep the yield itself.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function* hand_out(): Generator<number, void, string> {\n  const answer = yield 101;\n  return;\n}\nexport function use(): void {\n  const handing = hand_out();\n  handing.next();\n  handing.next("thanks");\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_yield_suspended")) {
      return { passed: false, why_not: "What the yield gave out is not recorded." };
    }
    if (!marked_source.includes("note_a_yield_resumed")) {
      return { passed: false, why_not: "What the yield came back with is not recorded." };
    }
    if (!marked_source.includes("yield")) {
      return { passed: false, why_not: "The yield itself was taken away." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_yield_suspended", "no_yield_note_at_all"),
};
