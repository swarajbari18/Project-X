import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a for loop of two rounds. The marked source must note each round with its number
 * and the loop's variable, and must note the loop's ending.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function count_two(): number {\n  let rounds = 0;\n  for (let index = 0; index < 2; index += 1) {\n    rounds += 1;\n  }\n  return rounds;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_loop_iteration")) {
      return { passed: false, why_not: "The round is not recorded." };
    }
    if (!marked_source.includes("note_a_loop_ended")) {
      return { passed: false, why_not: "The end of the loop is not recorded." };
    }
    if (!marked_source.includes("index")) {
      return { passed: false, why_not: "The loop's own variable is not handed to the round line." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_loop_iteration", "no_round_note_at_all"),
};
