import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * MK24: a call through `env`. The marked source must route the outside call through the
 * outside-call wrapper, with the receiver evaluated once.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `export async function ask(env: { SERVICE: { fetch: typeof fetch } }, request: Request) {\n  return env.SERVICE.fetch(request);\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("run_an_outside_call_inside_its_frame")) {
      return { passed: false, why_not: "The outside call was not wrapped." };
    }
    if (!marked_source.includes("__wb_receiver")) {
      return { passed: false, why_not: "The receiver is not evaluated once." };
    }
    if (!marked_source.includes("__wb_args")) {
      return { passed: false, why_not: "The arguments are not evaluated once." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replaceAll("run_an_outside_call_inside_its_frame", "run_call_inside_its_frame"),
};
