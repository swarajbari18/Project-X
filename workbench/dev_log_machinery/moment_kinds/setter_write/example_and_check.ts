import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/** The example: a class setter written once. The marked source must record the write. */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `class Flower {\n  petals = 3;\n  set count(value: number) {\n    this.petals = value;\n  }\n}\nexport function use(): void {\n  new Flower().count = 5;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_setter_write")) {
      return { passed: false, why_not: "The setter write is not recorded." };
    }
    if (!marked_source.includes('[["value", value]]')) {
      return { passed: false, why_not: "The setter's input is not handed by name." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.replace("note_a_setter_write", "no_note_at_all"),
};
