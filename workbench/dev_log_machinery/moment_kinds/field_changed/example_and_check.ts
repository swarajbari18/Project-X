import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The example: a class with one field, and a function that changes the field of an object of
 * that class and deletes another. The marked source must record both writes.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: `class Flower {\n  petals = 3;\n  note: string | undefined = "fresh";\n}\nexport function change(flower: Flower): void {\n  flower.petals = 4;\n  delete flower.note;\n}\n`,
  check_marked_source: (marked_source: string) => {
    if (!marked_source.includes("note_a_field_write")) {
      return { passed: false, why_not: "The field writes are not recorded." };
    }
    if (!marked_source.includes("delete receiver[field]")) {
      return { passed: false, why_not: "The delete is not kept as a delete." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) =>
    marked_source.split("note_a_field_write").join("no_note_at_all"),
};
