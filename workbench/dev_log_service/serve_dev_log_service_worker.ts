import { receive_dev_log_batch_from_watched_worker } from "./receive_dev_log_batch_from_watched_worker";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { delete_ephemeral_scratch_bucket_by_watch_key } from "./ephemeral_scratch_buffer/delete_ephemeral_scratch_bucket_by_watch_key";
import { read_ephemeral_scratch_lines_after_display_number } from "./ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number";
import { list_new_ephemeral_watch_keys_for_poll_since_generation } from "./list_new_ephemeral_watch_keys_for_poll_since_generation";

/**
 * The log service has two kinds of POST body.
 * A watched program sends a batch envelope, which has no `operation` field.
 * The workbench program sends a JSON body whose `operation` names one of three temporary-run
 * questions: read a bucket's lines, delete a bucket, or list the keys that are new since a
 * generation. An unknown or malformed workbench operation answers 400. It never falls through
 * to batch receive.
 */

const WORKBENCH_SCRATCH_OPERATIONS = new Set([
  "scratch_read_lines_after_display_number",
  "scratch_delete_bucket",
  "list_new_ephemeral_watch_keys_for_poll_since_generation",
]);

function whether_the_body_is_a_workbench_operation(body: unknown): body is Record<string, unknown> {
  return Boolean(body && typeof body === "object" && !Array.isArray(body) && "operation" in (body as Record<string, unknown>));
}

function answer_one_workbench_scratch_operation(body: Record<string, unknown>): Response {
  const operation = body.operation;
  if (typeof operation !== "string" || !WORKBENCH_SCRATCH_OPERATIONS.has(operation)) {
    return new Response("unknown workbench operation", { status: 400 });
  }
  if (operation === "scratch_read_lines_after_display_number") {
    const watchKey = typeof body.ephemeral_watch_key === "string" ? body.ephemeral_watch_key : "";
    const after = body.after_display_number === undefined ? 0 : body.after_display_number;
    if (!watchKey || typeof after !== "number" || !Number.isFinite(after) || after < 0) {
      return new Response("malformed scratch read", { status: 400 });
    }
    return Response.json({ lines: read_ephemeral_scratch_lines_after_display_number(watchKey, after) });
  }
  if (operation === "scratch_delete_bucket") {
    const watchKey = typeof body.ephemeral_watch_key === "string" ? body.ephemeral_watch_key : "";
    if (!watchKey) {
      return new Response("malformed scratch delete", { status: 400 });
    }
    delete_ephemeral_scratch_bucket_by_watch_key(watchKey);
    return Response.json({ deleted: true });
  }
  const last_generation = body.last_generation === undefined ? 0 : body.last_generation;
  if (typeof last_generation !== "number" || !Number.isInteger(last_generation) || last_generation < 0) {
    return new Response("malformed list of new scratch keys", { status: 400 });
  }
  return Response.json(
    list_new_ephemeral_watch_keys_for_poll_since_generation({
      last_generation,
      last_start_id: typeof body.last_start_id === "string" ? body.last_start_id : undefined,
    }),
  );
}

export { default as DevLogServiceCoordinator } from "./dev_log_service_coordinator";
export { default as Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";

export default {
  async fetch(
    request: Request,
    env: Parameters<typeof receive_dev_log_batch_from_watched_worker>[0],
  ): Promise<Response> {
    if (request.method === "GET") {
      const url = new URL(request.url);
      if (url.pathname === "/health") {
        return new Response("ok", { status: 200 });
      }
    }
    if (request.method === "POST") {
      const text = await request.text();
      if (!text.trim()) {
        return new Response("empty batch body", { status: 400 });
      }
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return new Response("invalid json", { status: 400 });
      }
      if (whether_the_body_is_a_workbench_operation(json)) {
        return answer_one_workbench_scratch_operation(json);
      }
      if (!json || typeof json !== "object" || Array.isArray(json)) {
        return new Response("batch body must be an object", { status: 400 });
      }
      return receive_dev_log_batch_from_watched_worker(
        env,
        json as DevLogBatchEnvelope,
      );
    }
    return new Response("not found", { status: 404 });
  },
};
