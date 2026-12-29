import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a switch and a conditional expression, the two shapes MK15 and MK16 exercise.
 * The marked source must note the way the switch took and the value the conditional decided on.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export function pick(status: string): string {\n  switch (status) {\n    case "paid":\n      return "receipt";\n    default:\n      return "waiting";\n  }\n}\nexport function label(built_on: number): string {\n  return built_on === 6 ? "new build" : "old build";\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_branch_taken")) {
      return { passed: false, why_not: "No branch of the switch is recorded." };
    }
    if (!marked_source.includes("note_a_conditional_branch")) {
      return { passed: false, why_not: "The conditional expression is not recorded." };
    }
    if (!marked_source.includes('"default"')) {
      return { passed: false, why_not: "The default the switch used is not named." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.split("note_a_branch_taken").join("no_branch_note_at_all"),
};
