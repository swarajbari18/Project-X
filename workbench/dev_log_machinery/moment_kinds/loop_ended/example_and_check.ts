import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a loop left by `break`. The marked source must note the loop's ending, with the
 * real number of rounds and the reason.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function first_two(): number {\n  let rounds = 0;\n  for (let index = 0; index < 5; index += 1) {\n    rounds += 1;\n    if (rounds === 2) {\n      break;\n    }\n  }\n  return rounds;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_loop_ended")) {
      return { passed: false, why_not: "The end of the loop is not recorded." };
    }
    if (!marked_source.includes('"break"')) {
      return { passed: false, why_not: "The break that left the loop is not named." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_loop_ended", "no_ending_note_at_all"),
};
