/**
 * T22's broken version (low_level_spec.md:1419, PR17 :136): "The gate spec
 * `refuse_a_product_data_class_with_a_public_constructor.spec.ts` also scans every product data
 * class for a public constructor without `create`, and its broken version is a fixture class
 * under `workbench/tests/gate/` with a public constructor."
 *
 * This class only holds data and exposes a public constructor without `create`, so the scan
 * must refuse it. It is a test file, never product code; the scan reads its text, it is never
 * imported as a class.
 */
export class FixtureDataClassWithAPublicConstructor {
  constructor(readonly price: number) {}
}
