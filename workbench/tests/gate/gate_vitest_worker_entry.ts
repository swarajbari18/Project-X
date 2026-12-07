import { wrap_worker_handler_for_watched_run } from "../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import { record_dev_log_moment } from "../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import { locked_http_body_when_logging_probe_runs } from "./logging_must_not_change_http_answer_when_dev_log_fails";

const lockedBody = locked_http_body_when_logging_probe_runs;

const wrapped_logging_probe = wrap_worker_handler_for_watched_run(
  async () => {
    record_dev_log_moment("function_went_in", { name: "gate_dl4_probe" }, "1");
    return new Response(lockedBody, {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  },
);

type ProbeEnv = {
  whether_scratch_watches_are_allowed?: boolean;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

function healthy_dev_log_binding(): ProbeEnv["DEV_LOG_SERVICE"] {
  return {
    fetch: async () =>
      Response.json({
        accepted_line_count: 1,
        which_watched_recording_tier: "tier_2",
        ephemeral_watch_key: "probe-watch",
      }),
  };
}

function down_dev_log_binding(): ProbeEnv["DEV_LOG_SERVICE"] {
  return {
    fetch: async () => new Response("simulated dev log outage", { status: 503 }),
  };
}

/** Minimal Worker entry so Vitest uses the Cloudflare Workers test pool (GT6). */
export default {
  async fetch(
    request: Request,
    env: ProbeEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/dl4-logging-probe-with-healthy-dev-log-service") {
      return wrapped_logging_probe(
        request,
        {
          ...env,
          whether_scratch_watches_are_allowed: true,
          DEV_LOG_SERVICE: healthy_dev_log_binding(),
        },
        ctx,
      );
    }
    if (url.pathname === "/dl4-logging-probe-with-dev-log-service-outage") {
      return wrapped_logging_probe(
        request,
        {
          ...env,
          whether_scratch_watches_are_allowed: true,
          DEV_LOG_SERVICE: down_dev_log_binding(),
        },
        ctx,
      );
    }
    return new Response("workbench gate vitest worker ok", { status: 200 });
  },
};