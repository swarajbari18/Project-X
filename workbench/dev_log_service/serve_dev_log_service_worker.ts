import { WorkerEntrypoint } from "cloudflare:workers";

import {
  receive_dev_log_batch_from_watched_worker,
  type DevLogServiceReceiveEnv,
} from "./receive_dev_log_batch_from_watched_worker";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { delete_ephemeral_scratch_bucket_by_watch_key } from "./ephemeral_scratch_buffer/delete_ephemeral_scratch_bucket_by_watch_key";
import {
  read_ephemeral_scratch_lines_after_display_number,
  type ScratchReadQuestion,
} from "./ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number";
import { list_new_ephemeral_watch_keys_for_poll_since_generation } from "./list_new_ephemeral_watch_keys_for_poll_since_generation";

/**
 * DL35: `ReceiveDevLogLines` is the named WorkerEntrypoint for batch deliveries and the three
 * workbench operations (read a temporary run's lines, delete its bucket, list the new keys since
 * a generation). The open address answers `GET /health` and 404 to everything else, because the
 * launcher waits for health before it starts the workbench program.
 *
 * The workbench operations are reached only through the service binding, behind this private
 * door. A JSON body with `operation` is a workbench operation. An unknown or malformed
 * operation answers 400 and never falls through to batch receive.
 */

const WORKBENCH_SCRATCH_OPERATIONS = new Set([
  "scratch_read_lines_after_display_number",
  "scratch_delete_bucket",
  "list_new_ephemeral_watch_keys_for_poll_since_generation",
]);

const WORKBENCH_LATE_ALARM_JOIN_OPERATIONS = new Set([
  "record_late_alarm_join",
  "forget_late_alarm_join",
  "claim_late_alarm_kept_run",
  "list_late_alarm_joins",
]);

const LATE_ALARM_JOIN_STORE_SINGLETON = "workbench_late_alarm_join_store_singleton";

/**
 * The alarm's join operations (DL42, :422), stored in the dev-log service's own SQLite join
 * store. A Worker without that binding (the gate environment, whose alarm joins live in the
 * home catalog) lists no joins and refuses the writes it cannot keep.
 */
async function answer_one_late_alarm_join_operation(
  env: DevLogServiceReceiveEnv,
  body: Record<string, unknown>,
): Promise<Response> {
  const operation = String(body.operation ?? "");
  const store = env.LATE_ALARM_JOIN_STORE;
  if (!store) {
    if (operation === "list_late_alarm_joins") {
      return Response.json({ late_alarm_joins: [] });
    }
    return new Response("late alarm join store binding missing", { status: 503 });
  }
  const id = store.idFromName(LATE_ALARM_JOIN_STORE_SINGLETON);
  const stub = store.get(id);
  return stub.fetch("https://workbench-late-alarm-join-store/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function whether_the_body_is_a_workbench_operation(body: unknown): body is Record<string, unknown> {
  return Boolean(
    body &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      "operation" in (body as Record<string, unknown>),
  );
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
    const question: ScratchReadQuestion = {
      after_display_number: after,
      ...(typeof body.call_id_whose_inside_is_open === "string"
        ? { call_id_whose_inside_is_open: body.call_id_whose_inside_is_open }
        : {}),
      ...(typeof body.highest_display_line_number_page_holds_inside_the_open_call === "number"
        ? {
            highest_display_line_number_page_holds_inside_the_open_call:
              body.highest_display_line_number_page_holds_inside_the_open_call,
          }
        : {}),
      ...(Array.isArray(body.value_numbers_the_page_does_not_hold)
        ? {
            value_numbers_the_page_does_not_hold:
              body.value_numbers_the_page_does_not_hold as ScratchReadQuestion["value_numbers_the_page_does_not_hold"],
          }
        : {}),
    };
    return Response.json(read_ephemeral_scratch_lines_after_display_number(watchKey, question));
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

export class ReceiveDevLogLines extends WorkerEntrypoint<DevLogServiceReceiveEnv> {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return new Response("not found", { status: 404 });
    }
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
      if (
        typeof json.operation === "string" &&
        WORKBENCH_LATE_ALARM_JOIN_OPERATIONS.has(json.operation)
      ) {
        return answer_one_late_alarm_join_operation(this.env, json);
      }
      return answer_one_workbench_scratch_operation(json);
    }
    if (!json || typeof json !== "object" || Array.isArray(json)) {
      return new Response("batch body must be an object", { status: 400 });
    }
    return receive_dev_log_batch_from_watched_worker(this.env, json as DevLogBatchEnvelope);
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "GET" && new URL(request.url).pathname === "/health") {
      return new Response("ok", { status: 200 });
    }
    return new Response("not found", { status: 404 });
  },
};

export { Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";
export { CodeOfOneBuildDurableObject } from "../run_store/code_of_one_build_durable_object";
export { LateAlarmJoinStoreDurableObject } from "./late_alarm_join_store_durable_object";
