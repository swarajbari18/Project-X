/**
 * DL25 beyond Phase A: instrumented source must include non–went-in/came-out
 * moment kinds when the catalog flags are on. Phase-A-only output fails.
 */

import { inject_went_in_and_came_out_calls } from "../../dev_log_machinery/dev_log_transformer/inject_went_in_and_came_out_calls";

const FIXTURE_SOURCE = `
export class SampleShopCart {
  constructor(private readonly label: string) {
    this.label = label;
  }
  get title(): string {
    return this.label;
  }
  set title(value: string) {
    this.label = value;
  }
  total_for_items(count: number): number {
    let sum = 0;
    if (count > 0) {
      for (let i = 0; i < count; i += 1) {
        sum = sum + 1;
      }
    }
    return sum;
  }
}

export async function fetch_price_then_wait(): Promise<number> {
  const price = await Promise.resolve(42);
  return price;
}

export function* walk_steps(): Generator<number> {
  yield 1;
  yield 2;
}
`;

const REQUIRED_NON_PHASE_A_MOMENTS = [
  "constructor_born",
  "getter_read",
  "setter_write",
  "threw",
  "await_suspended",
  "yield_suspended",
  "branch_taken",
  "loop_iteration",
  "local_changed",
] as const;

export function instrument_sample_shop_cart_fixture_source(): string {
  return inject_went_in_and_came_out_calls(
    "sample_shop_cart_for_moment_catalog.ts",
    FIXTURE_SOURCE,
  );
}

export function assert_instrumented_source_includes_non_phase_a_moment_kinds(
  instrumented: string,
): void {
  const missing = REQUIRED_NON_PHASE_A_MOMENTS.filter(
    (moment) => !instrumented.includes(`"${moment}"`),
  );
  if (missing.length > 0) {
    throw new Error(
      `Development injector must emit non–Phase-A moment kinds; missing: ${missing.join(", ")}.`,
    );
  }
  if (!instrumented.includes("function_went_in")) {
    throw new Error(
      "Development injector must still emit function_went_in alongside the full catalog.",
    );
  }
}

/** Flip: Phase-A-only output (went_in/came_out only) must fail the assertion. */
export function phase_a_only_instrumented_source_that_must_fail_assertion(): string {
  return `
import { record_dev_log_moment } from "../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
export function total_for_items(count: number): number {
  record_dev_log_moment("function_went_in", { name: "total_for_items" }, "1");
  try {
    return count;
  } finally {
    record_dev_log_moment("function_came_out", { name: "total_for_items" }, "1");
  }
}
`;
}
