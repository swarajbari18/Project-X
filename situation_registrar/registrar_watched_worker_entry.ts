/**
 * Watched Worker entry for the Situation Registrar consumer.
 * May import workbench once to wrap fetch for watched-run wiring (PR11).
 * Product modules under write_checks / situation_save / save_path_freshness /
 * notice_delivery must not import workbench.
 */

import { wrap_worker_handler_for_watched_run } from "../workbench/dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";

export { SituationDurableObject } from "./situation_durable_object";

export type RegistrarWatchedWorkerEnv = {
  SITUATION: DurableObjectNamespace;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  whether_scratch_watches_are_allowed?: boolean;
};

async function handle_registrar_watched_request(
  request: Request,
  env: RegistrarWatchedWorkerEnv,
): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/health") {
    return Response.json({
      ok: true,
      consumer: "situation-registrar-watched-consumer",
      note: "Packaging entry for laptop watch; product Exact stays under registrar-gate.",
    });
  }

  const situation_id =
    url.searchParams.get("situation_id") ??
    (request.headers.get("x-situation-id") ?? "");

  if (
    request.method === "POST" &&
    (url.pathname === "/situation/accept_write" ||
      url.pathname === "/accept_write")
  ) {
    if (!situation_id) {
      const preview = (await request.clone().json().catch(() => null)) as {
        raw_write?: { situation_id?: string };
        situation_id?: string;
      } | null;
      const from_body =
        preview?.raw_write?.situation_id ?? preview?.situation_id ?? "";
      if (!from_body) {
        return new Response(
          "Accept write needs situation_id (query, header, or body) so the situation Durable Object can be addressed.",
          { status: 400 },
        );
      }
      const id = env.SITUATION.idFromName(String(from_body));
      const stub = env.SITUATION.get(id);
      return stub.fetch(
        new Request("https://situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: await request.text(),
        }),
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    const stub = env.SITUATION.get(id);
    return stub.fetch(
      new Request("https://situation/accept_write", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: await request.text(),
      }),
    );
  }

  if (
    request.method === "POST" &&
    url.pathname === "/situation/drain_pending"
  ) {
    if (!situation_id) {
      return new Response(
        "Drain pending needs situation_id so leftover notices can finish on that object.",
        { status: 400 },
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    const stub = env.SITUATION.get(id);
    return stub.fetch(
      new Request("https://situation/drain_pending", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ situation_id }),
      }),
    );
  }

  if (request.method === "GET" && url.pathname === "/situation/read_tip") {
    if (!situation_id) {
      return new Response("Read tip needs situation_id.", { status: 400 });
    }
    const id = env.SITUATION.idFromName(situation_id);
    const stub = env.SITUATION.get(id);
    return stub.fetch(
      `https://situation/read_tip?situation_id=${encodeURIComponent(situation_id)}`,
    );
  }

  if (
    request.method === "GET" &&
    url.pathname === "/situation/read_person_file_hold"
  ) {
    const person_id = url.searchParams.get("person_id") ?? "";
    if (!situation_id || !person_id) {
      return new Response(
        "Read person-file hold needs situation_id and person_id.",
        { status: 400 },
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    const stub = env.SITUATION.get(id);
    return stub.fetch(
      `https://situation/read_person_file_hold?situation_id=${encodeURIComponent(situation_id)}&person_id=${encodeURIComponent(person_id)}`,
    );
  }

  return new Response(
    "Situation Registrar watched consumer. Routes: /health, /situation/accept_write, /situation/drain_pending, /situation/read_tip, /situation/read_person_file_hold.",
    { status: 404 },
  );
}

const wrapped = wrap_worker_handler_for_watched_run(
  async (request, env, _ctx) =>
    handle_registrar_watched_request(
      request,
      env as unknown as RegistrarWatchedWorkerEnv,
    ),
);

export default {
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return wrapped(request, env as never, ctx);
  },
};
