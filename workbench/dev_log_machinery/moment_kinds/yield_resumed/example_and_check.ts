import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a generator closed early with `return`, and a generator resumed with a value.
 * The marked source must record both, one way or the other.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function* hand_out(): Generator<number, string, string> {\n  const first = yield 101;\n  return first;\n}\nexport function use(): void {\n  const handing = hand_out();\n  handing.next();\n  handing.next("thanks");\n  handing.return("stop");\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_yield_resumed")) {
      return { passed: false, why_not: "What came back from the yield is not recorded." };
    }
    if (!marked_source.includes("note_a_yield_suspended")) {
      return { passed: false, why_not: "The yield itself is not recorded." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_yield_resumed", "no_return_note_at_all"),
};
