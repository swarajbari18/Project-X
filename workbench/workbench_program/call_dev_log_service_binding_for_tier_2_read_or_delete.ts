/**
 * Binding adapter to the dev log service Worker for tier-2 scratch read-after-N and delete (WR11, ST5).
 * Rejected: browser calling the log service; HTTP batch append from the workbench program.
 */

export type DevLogServiceBindingEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

export async function call_dev_log_service_scratch_read_lines_after_display_number(
  env: DevLogServiceBindingEnv,
  ephemeral_watch_key: string,
  display_number_n: number,
): Promise<Record<string, unknown>[]> {
  if (!ephemeral_watch_key) {
    throw new Error(
      "Scratch read needs a non-empty ephemeral watch key for the open tier-2 tab.",
    );
  }
  const response = await env.DEV_LOG_SERVICE.fetch(
    new Request("https://dev-log-service/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operation: "scratch_read_lines_after_display_number",
        ephemeral_watch_key,
        after_display_number: display_number_n,
      }),
    }),
  );
  if (!response.ok) {
    throw new Error(
      `Dev log service scratch read failed for ephemeral watch key ${ephemeral_watch_key}.`,
    );
  }
  const body = (await response.json()) as { lines?: Record<string, unknown>[] };
  return Array.isArray(body.lines) ? body.lines : [];
}

export async function call_dev_log_service_scratch_delete_bucket(
  env: DevLogServiceBindingEnv,
  ephemeral_watch_key: string,
): Promise<void> {
  if (!ephemeral_watch_key) {
    throw new Error(
      "Scratch delete needs a non-empty ephemeral watch key for the closed tier-2 tab.",
    );
  }
  const response = await env.DEV_LOG_SERVICE.fetch(
    new Request("https://dev-log-service/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operation: "scratch_delete_bucket",
        ephemeral_watch_key,
      }),
    }),
  );
  if (!response.ok) {
    throw new Error(
      `Dev log service scratch delete failed for ephemeral watch key ${ephemeral_watch_key}.`,
    );
  }
}
