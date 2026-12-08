import { receive_dev_log_batch_from_watched_worker } from "./receive_dev_log_batch_from_watched_worker";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { delete_ephemeral_scratch_bucket_by_watch_key } from "./ephemeral_scratch_buffer/delete_ephemeral_scratch_bucket_by_watch_key";
import { read_ephemeral_scratch_lines_after_display_number } from "./ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number";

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
    const asRecord = json as Record<string, unknown>;
    if (asRecord.operation === "scratch_read_lines_after_display_number") {
      const watchKey = String(asRecord.ephemeral_watch_key ?? "");
      const after = Number(asRecord.after_display_number ?? 0);
      if (!watchKey) {
        return new Response("malformed scratch read", { status: 400 });
      }
      const rows = read_ephemeral_scratch_lines_after_display_number(
        watchKey,
        after,
      );
      return Response.json({ lines: rows });
    }
    if (asRecord.operation === "scratch_delete_bucket") {
      const watchKey = String(asRecord.ephemeral_watch_key ?? "");
      if (!watchKey) {
        return new Response("malformed scratch delete", { status: 400 });
      }
      delete_ephemeral_scratch_bucket_by_watch_key(watchKey);
      return Response.json({ deleted: true });
    }
    return receive_dev_log_batch_from_watched_worker(
      env,
      json as DevLogBatchEnvelope,
    );
  }
    return new Response("not found", { status: 404 });
  },
};