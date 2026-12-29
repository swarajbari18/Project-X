/**
 * GT11 development half: resolved watched paths and the development-shaped
 * bundle must show instrumentation for known exported functions.
 */

export const EXPECTED_WATCHED_RELATIVE_PATHS = [
  "known_watched_shop_functions.ts",
  "worker_entry_for_development_glob_scan.ts",
] as const;

export const EXPECTED_WATCHED_FUNCTION_NAMES = [
  "price_for_bloom_order",
  "label_for_bob_shipment",
] as const;

export function assert_resolved_watch_plan_matches_expected_paths(
  relative_ts_paths_sorted: string[],
): void {
  for (const expected of EXPECTED_WATCHED_RELATIVE_PATHS) {
    if (!relative_ts_paths_sorted.includes(expected)) {
      throw new Error(
        `Watch plan must include ${expected}; got: ${relative_ts_paths_sorted.join(", ") || "(empty)"}.`,
      );
    }
  }
}

export function assert_development_bundle_has_instrumentation_for_watched_functions(
  bundle_text: string,
): void {
  if (!bundle_text.includes("run_call_inside_its_frame")) {
    throw new Error(
      "Development-shaped bundle must contain the calls the mark step writes (run_call_inside_its_frame).",
    );
  }
  for (const function_name of EXPECTED_WATCHED_FUNCTION_NAMES) {
    if (!bundle_text.includes(function_name)) {
      throw new Error(
        `Development-shaped bundle must retain watched function ${function_name} with instrumentation evidence.`,
      );
    }
    const went_in_for_name = bundle_text.includes(
      `"function_went_in"`,
    );
    if (!went_in_for_name) {
      throw new Error(
        "Development-shaped bundle must include function_went_in instrumentation evidence.",
      );
    }
  }
}

/** Flip: empty plan must fail the path assertion. */
export function empty_watch_plan_paths_that_must_fail(): string[] {
  return [];
}
