import {
  watch_one_exported_class,
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { receive_dev_log_batch_from_watched_worker } from "../../dev_log_service/receive_dev_log_batch_from_watched_worker";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import workbench_program from "../../workbench_program/serve_workbench_program_worker";
import { locked_http_body_when_logging_probe_runs } from "./logging_must_not_change_http_answer_when_dev_log_fails";
import { LateAlarmStoryDurableObjectBeforeWrapping } from "./late_alarm_after_the_story_ended";

import { Tier1RunStoreDurableObject } from "../../run_store/tier_1_run_store_durable_object";

export { Tier1RunStoreDurableObject };
export { CodeOfOneBuildDurableObject } from "../../run_store/code_of_one_build_durable_object";
export { WorkbenchHomeCatalogDurableObject } from "../../workbench_program/workbench_home_catalog_durable_object";
export { ReceiveDevLogLines } from "../../dev_log_service/serve_dev_log_service_worker";
export { NamedClockAlarmProbeDurableObject } from "./gate_vitest_named_clock_alarm_probe_durable_object";
export { NamedClockAlarmScheduleLedgerDurableObject } from "../../clocks/named_clock_alarm_schedule_ledger_durable_object";

/**
 * The workbench program's own run store (binding table: OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM).
 * On the laptop it is a different Worker's store from the shared one the dev log service owns,
 * so it gets a class of its own: the gate pool keys a Durable Object namespace by worker and
 * class name, and two bindings of one class would be one namespace.
 */
export class OldRunStoreInTheWorkbenchProgramDurableObject extends Tier1RunStoreDurableObject {}

export const gate_watched_recording_settings: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["password", "secret", "token", "authorization", "cookie"],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

/**
 * The test-owned Durable Object of T23, exported under the name the gate's Wrangler file binds.
 * It is wrapped for the recording door, so the story's recording is open in its fetch; its alarm
 * handler's little watched work is wrapped by the same door once `alarm` entries are wrapped
 * (piece 10.7).
 */
export class LateAlarmStoryDurableObject extends watch_one_exported_class(
  LateAlarmStoryDurableObjectBeforeWrapping,
  gate_watched_recording_settings,
) {}

const lockedBody = locked_http_body_when_logging_probe_runs;

const wrapped_logging_probe = watch_one_fetch_handler(
  async () => {
    run_call_inside_its_frame(
      { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
      0,
      "gate_dl4_probe",
      undefined,
      false,
      () => [],
      () => undefined,
    );
    return new Response(lockedBody, {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  },
  gate_watched_recording_settings,
);

type GateEnv = {
  whether_scratch_watches_are_allowed?: boolean;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
};

function healthy_dev_log_binding(): GateEnv["DEV_LOG_SERVICE"] {
  return {
    fetch: async () =>
      Response.json({
        accepted_line_count: 1,
        which_watched_recording_tier: "tier_2",
        ephemeral_watch_key: "probe-watch",
      }),
  };
}

function down_dev_log_binding(): GateEnv["DEV_LOG_SERVICE"] {
  return {
    fetch: async () => new Response("simulated dev log outage", { status: 503 }),
  };
}

/** Minimal Worker entry so Vitest uses the Cloudflare Workers test pool (GT6). */
export default {
  async fetch(
    request: Request,
    env: GateEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/workbench/")) {
      return workbench_program.fetch(request, env);
    }

    if (
      request.method === "POST" &&
      (url.pathname === "/batch" || url.pathname === "/dev-log-batch")
    ) {
      const envelope = (await request.json()) as DevLogBatchEnvelope;
      return receive_dev_log_batch_from_watched_worker(env, envelope);
    }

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
