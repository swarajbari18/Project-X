import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/** The example: a class getter read once. The marked source must record the read. */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `class Flower {\n  petals = 3;\n  get count(): number {\n    return this.petals;\n  }\n}\nexport function use(): number {\n  return new Flower().count;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_getter_read")) {
      return { passed: false, why_not: "The getter read is not recorded." };
    }
    if (!marked_source.includes("() => {")) {
      return { passed: false, why_not: "The getter's body was not kept in a closure of its own." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_getter_read", "no_note_at_all"),
};
