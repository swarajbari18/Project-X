/**
 * Vitest story Worker: workbench program + dev-log receive routes, plus the
 * Situation Registrar Durable Object. Not the laptop wrangler.toml main.
 */

import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../../workbench/dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import type { DevLogBatchEnvelope } from "../../../workbench/dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { receive_dev_log_batch_from_watched_worker } from "../../../workbench/dev_log_service/receive_dev_log_batch_from_watched_worker";
import workbench_program from "../../../workbench/workbench_program/serve_workbench_program_worker";

export { Tier1RunStoreDurableObject } from "../../../workbench/run_store/tier_1_run_store_durable_object";
export { WorkbenchHomeCatalogDurableObject } from "../../../workbench/workbench_program/workbench_home_catalog_durable_object";
export { ReceiveDevLogLines } from "../../../workbench/dev_log_service/serve_dev_log_service_worker";
export {
  AddressEntryStoreDurableObject,
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  SituationDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";

type StoryEnv = {
  whether_scratch_watches_are_allowed?: boolean;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  SITUATION_STORE: DurableObjectNamespace;
  PERSON_FILE_STORE: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE: DurableObjectNamespace;
  TEND_SHOP: string;
  TEND_AUTHOR: string;
  TEND_STAGE?: string;
};

const settings_for_the_registrar_stories: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["password", "secret", "token", "authorization", "cookie"],
  names_that_are_not_secrets: ["token"],
  paths_never_watched: ["/health"],
};

const wrapped = watch_one_fetch_handler(
  async (request, env, _ctx) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/workbench/")) {
      return workbench_program.fetch(request, env as never);
    }
    if (
      request.method === "POST" &&
      (url.pathname === "/batch" || url.pathname === "/dev-log-batch")
    ) {
      const envelope = (await request.json()) as DevLogBatchEnvelope;
      return receive_dev_log_batch_from_watched_worker(env as never, envelope);
    }
    return new Response("situation registrar stories worker ok", { status: 200 });
  },
  settings_for_the_registrar_stories,
);

export default {
  async fetch(
    request: Request,
    env: StoryEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return wrapped(request, env as never, ctx);
  },
};
