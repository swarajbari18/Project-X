/**
 * The watched entry at HEAD, kept as test code: the old entry the
 * settings-header row runs its entry half against, as the broken version the
 * law names for that row.
 *
 * It reads the situation id from the query, the x-situation-id header or the
 * body, addresses the situation object by that bare id (no shop), and forwards
 * the write as a fresh request carrying only its content type: no private
 * door settings are written, so the caller's header never arrives either.
 * Copied from `git show HEAD:situation_registrar/registrar_watched_worker_entry.ts`’s
 * accept-write branch; it imports nothing from the product entry.
 */

/** The env the entry at HEAD read: one situation binding and no settings vars. */
export type TheEnvTheEntryAtHEADReads = {
  SITUATION: DurableObjectNamespace;
};

/** Calls the situation Durable Object as the old entry did. */
function call_situation_object_at_HEAD(
  stub: DurableObjectStub,
  request_or_url: Request | string,
): Promise<Response> {
  return stub.fetch(
    typeof request_or_url === "string" ? new Request(request_or_url) : request_or_url,
  );
}

export async function handle_registrar_watched_request_at_HEAD(
  request: Request,
  env: TheEnvTheEntryAtHEADReads,
): Promise<Response> {
  const url = new URL(request.url);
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
      return call_situation_object_at_HEAD(
        env.SITUATION.get(id),
        new Request("https://situation/accept_write", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: await request.text(),
        }),
      );
    }
    const id = env.SITUATION.idFromName(situation_id);
    return call_situation_object_at_HEAD(
      env.SITUATION.get(id),
      new Request("https://situation/accept_write", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: await request.text(),
      }),
    );
  }

  return new Response(
    "Situation Registrar watched consumer. Routes: /health, /situation/accept_write, /situation/drain_pending, /situation/read_tip, /situation/read_person_file_hold.",
    { status: 404 },
  );
}
