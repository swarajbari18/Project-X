/**
 * Watched Worker entry for the Situation Registrar consumer.
 *
 * This is plain product code: it imports nothing from the workbench. The build step writes the
 * marks into a copy of it (the entry wrap and the export wrap), and the mark on each outside call
 * carries the recording door value into the situation Durable Object by itself (WR7, PR11).
 *
 * Product modules under write_checks / situation_save / save_path_freshness / notice_delivery
 * import nothing from the workbench either.
 */

export { SituationDurableObject } from "./situation_durable_object";

export type RegistrarWatchedWorkerEnv = {
  SITUATION: DurableObjectNamespace;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  whether_scratch_watches_are_allowed?: boolean;
};

/** Calls the situation Durable Object as product code would: the mark on this call adds the door. */
function call_situation_object(
  stub: DurableObjectStub,
  request_or_url: Request | string,
): Promise<Response> {
  return stub.fetch(
    typeof request_or_url === "string" ? new Request(request_or_url) : request_or_url,
  );
}

export async function handle_registrar_watched_request(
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
    (url.pathname === "/situation/accept_write" || url.pathname === "/accept_write")
  ) {
    if (!situation_id) {
      const preview = (await request.clone().json().catch(() => null)) as {
        raw_write?: { situation_id?: string };
        situation_id?: string;
      } | null;
      const from_body = preview?.raw_write?.situation_id ?? preview?.situation_id ?? "";
      if (!from_body) {
        return new Response(
          "Accept write needs situation_id (query, header, or body) so the situation Durable Object can be addressed.",
          { status: 400 },
        );
      }
      const id = env.SITUATION.idFromName(String(from_body));
      return call_situation_object(
        env.SITUATION.get(id),
        new Request("https://situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: await request.text(),
        }),
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    return call_situation_object(
      env.SITUATION.get(id),
      new Request("https://situation/accept_write", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: await request.text(),
      }),
    );
  }

  if (request.method === "POST" && url.pathname === "/situation/drain_pending") {
    if (!situation_id) {
      return new Response(
        "Drain pending needs situation_id so leftover notices can finish on that object.",
        { status: 400 },
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    return call_situation_object(
      env.SITUATION.get(id),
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
    return call_situation_object(
      env.SITUATION.get(id),
      `https://situation/read_tip?situation_id=${encodeURIComponent(situation_id)}`,
    );
  }

  if (request.method === "GET" && url.pathname === "/situation/read_person_file_hold") {
    const person_id = url.searchParams.get("person_id") ?? "";
    if (!situation_id || !person_id) {
      return new Response("Read person-file hold needs situation_id and person_id.", {
        status: 400,
      });
    }
    const id = env.SITUATION.idFromName(situation_id);
    return call_situation_object(
      env.SITUATION.get(id),
      `https://situation/read_person_file_hold?situation_id=${encodeURIComponent(situation_id)}&person_id=${encodeURIComponent(person_id)}`,
    );
  }

  return new Response(
    "Situation Registrar watched consumer. Routes: /health, /situation/accept_write, /situation/drain_pending, /situation/read_tip, /situation/read_person_file_hold.",
    { status: 404 },
  );
}

export default {
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    _ctx: ExecutionContext,
  ): Promise<Response> {
    return handle_registrar_watched_request(request, env);
  },
};
