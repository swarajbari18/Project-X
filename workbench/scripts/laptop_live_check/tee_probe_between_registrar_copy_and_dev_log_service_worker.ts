/**
 * The tee probe: a small Worker used only by the live check, only in front of the temporary
 * registrar copy. It forwards every batch to the real dev log service unchanged, returns the
 * real answer unchanged, and remembers what it saw. It also reads scratch lines back through
 * the dev log service's own read operation, because the acceptance answer (which carries the
 * scratch key) goes only to the sender and the dev log service has no operation that lists keys.
 * It changes nothing in the dev log service and alters no batch.
 */

import { WorkerEntrypoint } from "cloudflare:workers";

type ProbeEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

type BatchSeenByProbe = {
  seen_at_milliseconds: number;
  which_watched_recording_tier: string;
  recording_key_for_tier_1: string;
  ephemeral_watch_key: string;
  line_count_in_batch: number;
  accepted_line_count: number | null;
  answer_status: number;
};

const seen_batches: BatchSeenByProbe[] =
  ((globalThis as unknown as { __probe_seen_batches?: BatchSeenByProbe[] })
    .__probe_seen_batches ??= []);

async function read_one_batch_and_forward_it(request: Request, env: ProbeEnv): Promise<Response> {
  const body_text = await request.text();
  const real_answer = await env.DEV_LOG_SERVICE.fetch(
    new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: body_text,
    }),
  );
  const answer_text = await real_answer.text();
  let tier = "";
  let tier_1_key = "";
  let scratch_key = "";
  let line_count_in_batch = 0;
  let accepted_line_count: number | null = null;
  try {
    const envelope = JSON.parse(body_text) as {
      lines?: unknown[];
      recording?: { which_watched_recording_tier?: string };
    };
    line_count_in_batch = envelope.lines?.length ?? 0;
    tier = envelope.recording?.which_watched_recording_tier ?? "";
  } catch {
    // an unreadable batch is still forwarded and still answered as the service answered it
  }
  try {
    const acceptance = JSON.parse(answer_text) as {
      accepted_line_count?: number;
      recording_key_for_tier_1?: string;
      ephemeral_watch_key?: string;
      which_watched_recording_tier?: string;
    };
    accepted_line_count =
      typeof acceptance.accepted_line_count === "number" ? acceptance.accepted_line_count : null;
    tier_1_key = acceptance.recording_key_for_tier_1 ?? "";
    scratch_key = acceptance.ephemeral_watch_key ?? "";
    tier = acceptance.which_watched_recording_tier ?? tier;
  } catch {
    // not an acceptance body; remembered with no key
  }
  seen_batches.push({
    seen_at_milliseconds: Date.now(),
    which_watched_recording_tier: tier,
    recording_key_for_tier_1: tier_1_key,
    ephemeral_watch_key: scratch_key,
    line_count_in_batch,
    accepted_line_count,
    answer_status: real_answer.status,
  });
  return new Response(answer_text, { status: real_answer.status, headers: real_answer.headers });
}

/** The named entrypoint the registrar's DEV_LOG_SERVICE binding reaches (DL35). */
export class ReceiveDevLogLines extends WorkerEntrypoint<ProbeEnv> {
  async fetch(request: Request): Promise<Response> {
    return read_one_batch_and_forward_it(request, this.env);
  }
}

export default {
  async fetch(request: Request, env: ProbeEnv): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/probe/health") {
      return new Response("probe ok", { status: 200 });
    }
    if (request.method === "GET" && url.pathname === "/probe/batches") {
      return Response.json({ batches_seen: seen_batches });
    }
    if (request.method === "GET" && url.pathname === "/probe/lines") {
      const key = url.searchParams.get("key") ?? "";
      const after = Number(url.searchParams.get("after") ?? "0");
      const answer = await env.DEV_LOG_SERVICE.fetch(
        new Request("https://dev-log-service.internal/read", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            operation: "scratch_read_lines_after_display_number",
            ephemeral_watch_key: key,
            after_display_number: after,
          }),
        }),
      );
      return new Response(await answer.text(), {
        status: answer.status,
        headers: { "content-type": "application/json" },
      });
    }
    if (request.method === "POST") {
      return read_one_batch_and_forward_it(request, env);
    }
    return new Response("probe: not found", { status: 404 });
  },
};
