import type { DevLogLineRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export type RunStoreBindingEnv = {
  RUN_STORE: DurableObjectNamespace;
};

export async function append_tier_1_batch_to_run_store(
  env: RunStoreBindingEnv,
  recording_key: string,
  lines: DevLogLineRow[],
): Promise<{ ok: true; count: number } | { ok: false }> {
  if (lines.length === 0) {
    return { ok: true, count: 0 };
  }
  const id = env.RUN_STORE.idFromName(recording_key);
  const stub = env.RUN_STORE.get(id);
  const response = await stub.fetch("https://run-store/append", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lines }),
  });
  if (!response.ok) {
    return { ok: false };
  }
  const body = (await response.json()) as { stored_line_count?: number };
  return { ok: true, count: body.stored_line_count ?? lines.length };
}