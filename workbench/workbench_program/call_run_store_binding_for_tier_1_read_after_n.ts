import type {
  Tier1ReadAnswer,
  Tier1ReadQuestion,
} from "../run_store/read_tier_1_lines_after_display_number";

export type RunStoreReadEnv = {
  RUN_STORE: DurableObjectNamespace;
};

/**
 * Binding adapter to the tier-1 run-store Durable Object (RS1, ST5). Given a recording key and
 * the question (display number N, the call whose inside is open and the highest number the page
 * holds for it, the value numbers the page asks for), it invokes the store's read path and
 * returns the lines, the places of their build, and the value pieces. Rejected: browser HTTP to
 * the run store; SQL opened from product code.
 */
export async function call_run_store_binding_for_tier_1_read_after_n(
  env: RunStoreReadEnv,
  recording_key: string,
  question: Tier1ReadQuestion,
): Promise<Tier1ReadAnswer> {
  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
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
  };
}
