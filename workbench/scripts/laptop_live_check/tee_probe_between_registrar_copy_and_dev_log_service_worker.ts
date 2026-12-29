/**
 * The tee probe: a small Worker used only by the live check, only in front of the temporary
 * registrar copy. It forwards every batch to the real dev log service unchanged, returns the
 * real answer unchanged, and remembers what it saw. It also reads scratch lines back through
 * the dev log service's own read operation, because the acceptance answer (which carries the
 * scratch key) goes only to the sender and the dev log service has no operation that lists keys.
 * By default it changes nothing in the dev log service and alters no batch. A live row may arm
 * one controlled omission (`POST /probe/lose_one_line_in_a_consecutive_batch`): the next batch
 * whose lines are one program's consecutive numbers is forwarded with its middle line removed,
 * so the real dev log service, run store, poll and page see a real gap and name it (DL39).
 */

import { WorkerEntrypoint } from "cloudflare:workers";

type ProbeEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

type BatchSeenByProbe = {
  seen_at_milliseconds: number;
  /** "batch" for a dev-log delivery, "operation" for a workbench operation (such as an alarm join), "unreadable" when the body is neither. */
  request_kind: "batch" | "operation" | "unreadable";
  operation_name: string;
  which_watched_recording_tier: string;
  recording_key_for_tier_1: string;
  ephemeral_watch_key: string;
  trigger_words_for_temporary_run: string;
  how_this_run_was_started_when_known: string;
  thing_name_for_home_row: string;
  attempt_number_for_thing: number;
  line_count_in_batch: number;
  accepted_line_count: number | null;
  answer_status: number;
};

const seen_batches: BatchSeenByProbe[] =
  ((globalThis as unknown as { __probe_seen_batches?: BatchSeenByProbe[] })
    .__probe_seen_batches ??= []);

const probeControl = ((globalThis as unknown as {
  __probe_control?: {
    armed: boolean;
    lost_line: { program: string; number: number; lines_in_batch: number } | null;
  };
}).__probe_control ??= { armed: false, lost_line: null });

async function read_one_batch_and_forward_it(request: Request, env: ProbeEnv): Promise<Response> {
  const body_text = await request.text();
  let body_to_forward = body_text;
  if (probeControl.armed) {
    try {
      const parsed = JSON.parse(body_text) as { lines?: Array<{ program?: string; number?: number }> };
      const lines = parsed.lines;
      if (Array.isArray(lines) && lines.length >= 3) {
        const program = String(lines[0]?.program ?? "");
        const one_program_consecutive = lines.every(
          (line, index) =>
            String(line.program ?? "") === program &&
            (index === 0 || Number(line.number) === Number(lines[index - 1]?.number ?? NaN) + 1),
        );
        if (one_program_consecutive) {
          const middle = Math.floor(lines.length / 2);
          const [lost] = lines.splice(middle, 1);
          probeControl.lost_line = {
            program,
            number: Number(lost?.number ?? 0),
            lines_in_batch: lines.length + 1,
          };
          probeControl.armed = false;
          body_to_forward = JSON.stringify(parsed);
        }
      }
    } catch {
      // not a batch envelope; forwarded unchanged and the control stays armed
    }
  }
  const real_answer = await env.DEV_LOG_SERVICE.fetch(
    new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: body_to_forward,
    }),
  );
  const answer_text = await real_answer.text();
  let request_kind: BatchSeenByProbe["request_kind"] = "unreadable";
  let operation_name = "";
  let tier = "";
  let tier_1_key = "";
  let scratch_key = "";
  let trigger_words = "";
  let how_started = "";
  let thing_name = "";
  let attempt_number = 0;
  let line_count_in_batch = 0;
  let accepted_line_count: number | null = null;
  try {
    const envelope = JSON.parse(body_text) as {
      operation?: unknown;
      lines?: unknown[];
      recording?: {
        which_watched_recording_tier?: string;
        recording_key_for_tier_1?: string;
        ephemeral_watch_key_for_tier_2?: string;
        trigger_words_for_temporary_run?: string;
        how_this_run_was_started_when_known?: string;
        thing_name_for_home_row?: string;
        attempt_number_for_thing?: number;
      };
    };
    if (typeof envelope.operation === "string") {
      request_kind = "operation";
      operation_name = envelope.operation;
    } else if (Array.isArray(envelope.lines) && envelope.recording) {
      request_kind = "batch";
      line_count_in_batch = envelope.lines.length;
      tier = envelope.recording.which_watched_recording_tier ?? "";
      tier_1_key = envelope.recording.recording_key_for_tier_1 ?? "";
      scratch_key = envelope.recording.ephemeral_watch_key_for_tier_2 ?? "";
      trigger_words = envelope.recording.trigger_words_for_temporary_run ?? "";
      how_started = envelope.recording.how_this_run_was_started_when_known ?? "";
      thing_name = envelope.recording.thing_name_for_home_row ?? "";
      attempt_number =
        typeof envelope.recording.attempt_number_for_thing === "number"
          ? envelope.recording.attempt_number_for_thing
          : 0;
    }
  } catch {
    // an unreadable batch is still forwarded and still answered as the service answered it
  }
  if (request_kind === "batch") {
    try {
      const acceptance = JSON.parse(answer_text) as {
        accepted_line_count?: number;
        recording_key_for_tier_1?: string;
        ephemeral_watch_key?: string;
        which_watched_recording_tier?: string;
      };
      accepted_line_count =
        typeof acceptance.accepted_line_count === "number" ? acceptance.accepted_line_count : null;
      if (typeof acceptance.recording_key_for_tier_1 === "string" && acceptance.recording_key_for_tier_1) {
        tier_1_key = acceptance.recording_key_for_tier_1;
      }
      if (typeof acceptance.ephemeral_watch_key === "string" && acceptance.ephemeral_watch_key) {
        scratch_key = acceptance.ephemeral_watch_key;
      }
      if (typeof acceptance.which_watched_recording_tier === "string" && acceptance.which_watched_recording_tier) {
        tier = acceptance.which_watched_recording_tier;
      }
    } catch {
      // not an acceptance body; remembered with the fields the envelope carried
    }
  }
  seen_batches.push({
    seen_at_milliseconds: Date.now(),
    request_kind,
    operation_name,
    which_watched_recording_tier: tier,
    recording_key_for_tier_1: tier_1_key,
    ephemeral_watch_key: scratch_key,
    trigger_words_for_temporary_run: trigger_words,
    how_this_run_was_started_when_known: how_started,
    thing_name_for_home_row: thing_name,
    attempt_number_for_thing: attempt_number,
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
    if (request.method === "POST" && url.pathname === "/probe/lose_one_line_in_a_consecutive_batch") {
      probeControl.armed = true;
      probeControl.lost_line = null;
      return Response.json({ armed: true });
    }
    if (request.method === "GET" && url.pathname === "/probe/lost_line") {
      return Response.json({ ...probeControl });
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
