import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a wait that fails, caught. The marked source must record what came back from
 * the wait - here the error the promise was refused with - and keep the await.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export async function read(): Promise<string> {\n  try {\n    return await Promise.reject(new Error("card refused"));\n  } catch {\n    return "no card";\n  }\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_wait_resumed")) {
      return { passed: false, why_not: "What came back from the wait is not recorded." };
    }
    if (!marked_source.includes("note_a_wait_suspended")) {
      return { passed: false, why_not: "The wait itself is not recorded." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_wait_resumed", "no_answer_note_at_all"),
};
