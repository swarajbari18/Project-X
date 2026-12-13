import { begin_tier_1_watched_recording_for_thing } from "../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../starters/end_tier_1_watched_recording_with_outcome";
import type { BeginTier1Env } from "../starters/begin_tier_1_watched_recording_for_thing";
import type { EndTier1Env } from "../starters/end_tier_1_watched_recording_with_outcome";

/**
 * Run again / run with edited input: start tier 1 via starters ceremony (WR4, GT10).
 * Returns after attempt metadata is registered so a running tab can appear. Given
 * `keep_going_after_reply` (the Worker's waitUntil), the rest of the run goes on after the reply;
 * without it (the laptop seed route, tests) the call waits for the whole run.
 * Rejected: block until `run ended` when the caller can keep the run going after the reply.
 * Rejected: mint recording key here (WR3) — mint stays inside starters.
 */

export type StartTier1AgainEnv = Partial<BeginTier1Env> &
  Partial<EndTier1Env> & {
    WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
    WORKBENCH_PROGRAM?: { fetch: typeof fetch };
  };

export type StartTier1AgainResult = {
  started: true;
  thing_name: string;
  recording_key: string;
  attempt_number_for_thing: number;
};

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

/**
 * When the program Worker has no WORKBENCH_PROGRAM service binding, starters still
 * need the locked give_next / record_metadata routes. Route those pathnames to the
 * home catalog DO without minting in this module.
 */
function workbench_program_fetch_adapter_for_starters_inside_program_worker(
  env: StartTier1AgainEnv,
): { fetch: typeof fetch } {
  return {
    async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      const request =
        input instanceof Request ? input : new Request(String(input), init);
      const pathname = new URL(request.url).pathname;
      const body = (await request.clone().json()) as Record<string, unknown>;
      const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
      const stub = env.WORKBENCH_HOME_CATALOG.get(id);

      if (pathname === "/workbench/give_next_attempt_number_for_thing") {
        return stub.fetch("https://workbench-home-catalog/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            operation: "give_next_attempt_number_for_thing",
            thing_name: body.thing_name,
          }),
        });
      }
      if (pathname === "/workbench/record_tier_1_attempt_metadata") {
        return stub.fetch("https://workbench-home-catalog/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            operation: "record_tier_1_attempt_metadata_from_starter",
            ...body,
          }),
        });
      }
      return new Response(
        `Workbench program starter adapter does not serve ${pathname}`,
        { status: 404 },
      );
    },
  };
}

/**
 * Opens tier-1 ceremony only through starters (mint + metadata inside begin_tier_1).
 */
export async function start_tier_1_thing_again_from_workbench(
  env: StartTier1AgainEnv,
  args: {
    thing_name: string;
    edited_input_json?: unknown;
    how_started?: string;
    end_immediately_as_finished?: boolean;
    keep_going_after_reply?: (rest_of_the_run: Promise<unknown>) => void;
    work_body?: (ceremony: {
      recording_key: string;
      attempt_number_for_thing: number;
    }) => Promise<void> | void;
  },
): Promise<StartTier1AgainResult> {
  const thing_name = args.thing_name.trim();
  if (!thing_name) {
    throw new Error("Run again needs a non-empty thing name.");
  }
  const how_started =
    args.how_started ??
    (args.edited_input_json !== undefined
      ? "run_with_edited_input_from_whiteboard"
      : "run_again_from_whiteboard");

  const program_binding =
    env.WORKBENCH_PROGRAM ??
    workbench_program_fetch_adapter_for_starters_inside_program_worker(env);

  const ceremony_env = {
    ...env,
    WORKBENCH_PROGRAM: program_binding,
  } as BeginTier1Env & EndTier1Env;

  let recording_key = "";
  let attempt_number_for_thing = 0;
  let attempt_is_registered: () => void = () => {};
  const registered = new Promise<void>((resolve) => {
    attempt_is_registered = resolve;
  });
  // begin_tier_1 registers the attempt's metadata before it calls the work below.
  const whole_run = begin_tier_1_watched_recording_for_thing(
    ceremony_env,
    { thing_name, how_started },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      attempt_number_for_thing = ceremony.attempt_number_for_thing;
      attempt_is_registered();
      if (args.work_body) {
        await args.work_body(ceremony);
      }
      if (args.end_immediately_as_finished) {
        await end_tier_1_watched_recording_with_outcome(ceremony_env, {
          outcome: "finished",
        });
      }
    },
  );
  if (args.keep_going_after_reply) {
    args.keep_going_after_reply(whole_run);
    // A failure before the attempt is registered still reaches the caller.
    await Promise.race([registered, whole_run]);
  } else {
    await whole_run;
  }
  return {
    started: true,
    thing_name,
    recording_key,
    attempt_number_for_thing,
  };
}
