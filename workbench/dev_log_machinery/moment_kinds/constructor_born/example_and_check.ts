import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a base class and a derived class, each with a constructor, and one `new` of the
 * derived. The marked source must record the object's birth with the helpers of this kind.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `class Flower {\n  name: string;\n  constructor(name: string) {\n    this.name = name;\n  }\n}\nclass Rose extends Flower {\n  petals: number;\n  constructor(name: string, petals: number) {\n    super(name);\n    this.petals = petals;\n  }\n}\nexport function make(): Rose {\n  return new Rose("rose", 5);\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("begin_a_constructor")) {
      return { passed: false, why_not: "The constructor's arguments are not recorded." };
    }
    if (!marked_source.includes("finish_a_constructor")) {
      return { passed: false, why_not: "The object's birth is never finished." };
    }
    if (!marked_source.includes("new.target")) {
      return { passed: false, why_not: "The constructor chain is not joined by new.target." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.split("finish_a_constructor").join("no_finish_at_all"),
};
