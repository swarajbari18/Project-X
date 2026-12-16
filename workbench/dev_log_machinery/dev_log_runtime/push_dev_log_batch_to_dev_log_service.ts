import type {
  BatchAcceptanceBody,
  DevLogBatchEnvelope,
} from "./types_for_dev_log_line_and_envelope";

export type DevLogServiceBindingEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

function whether_response_is_logging_accept(response: Response): boolean {
  if (response.status < 200 || response.status >= 300) {
    return false;
  }
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json");
}

async function post_once(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<boolean> {
  const request = new Request("https://dev-log-service.internal/batch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const response = await env.DEV_LOG_SERVICE.fetch(request);
  if (!whether_response_is_logging_accept(response)) {
    return false;
  }
  try {
    const body = (await response.json()) as BatchAcceptanceBody;
    return typeof body.accepted_line_count === "number";
  } catch {
    return false;
  }
}

function whether_error_is_durable_object_invalidation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("invalidating this Durable Object");
}

export async function push_dev_log_batch_to_dev_log_service(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<boolean> {
  if (!envelope.lines.length) {
    return true;
  }
  try {
    if (await post_once(env, envelope)) {
      return true;
    }
  } catch (error) {
    if (!whether_error_is_durable_object_invalidation(error)) {
      throw error;
    }
  }
  return post_once(env, envelope);
}