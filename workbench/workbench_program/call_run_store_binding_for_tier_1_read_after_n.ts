import type {
  Tier1ReadAnswer,
  Tier1ReadQuestion,
} from "../run_store/read_tier_1_lines_after_display_number";

export type RunStoreReadEnv = {
  RUN_STORE: DurableObjectNamespace;
  /** This program's own run-store class, for an attempt saved before the shared store (point E). */
  OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM?: DurableObjectNamespace;
};

/**
 * Binding adapter to the tier-1 run-store Durable Object (RS1, ST5). Given the run-store
 * namespace the attempt row chose, a recording key and the question (display number N, the
 * call whose inside is open and the highest number the page holds for it, the value numbers
 * the page asks for), it invokes the store's read path and returns the lines, the places of
 * their build, and the value pieces. Rejected: browser HTTP to the run store; SQL opened from
 * product code; resolving the namespace here instead of from the attempt row's mark.
 */
export async function call_run_store_binding_for_tier_1_read_after_n(
  run_store_binding: DurableObjectNamespace,
  recording_key: string,
  question: Tier1ReadQuestion,
): Promise<Tier1ReadAnswer> {
  const id = run_store_binding.idFromName(recording_key);
  const stub = run_store_binding.get(id);
  const response = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(question),
  });
  if (!response.ok) {
    throw new Error(
      `Run store read after display number ${question.display_number_n} failed for recording key ${recording_key}.`,
    );
  }
  const body = (await response.json()) as Partial<Tier1ReadAnswer>;
  return {
    lines: Array.isArray(body.lines) ? body.lines : [],
    places: Array.isArray(body.places) ? body.places : [],
    values: Array.isArray(body.values) ? body.values : [],
    build: typeof body.build === "string" ? body.build : "",
    build_by_program:
      body.build_by_program && typeof body.build_by_program === "object"
        ? (body.build_by_program as Record<string, string>)
        : {},
  };
}
