import type { Tier1StoredDevLogLine } from "../run_store/read_tier_1_lines_after_display_number";

export type RunStoreReadEnv = {
  RUN_STORE: DurableObjectNamespace;
};

/**
 * Binding adapter: ask the run-store object for lines after display number N.
 */
export async function call_run_store_binding_for_tier_1_read_after_n(
  env: RunStoreReadEnv,
  recording_key: string,
  display_number_n: number,
): Promise<Tier1StoredDevLogLine[]> {
  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
  const response = await stub.fetch(
    "https://run-store/read_after_display_number",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Run store read after display number ${display_number_n} failed for recording key ${recording_key}.`,
    );
  }
  const body = (await response.json()) as { lines?: Tier1StoredDevLogLine[] };
  return Array.isArray(body.lines) ? body.lines : [];
}
