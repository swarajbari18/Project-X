import {
  assemble_poll_tick_response_for_browser,
  PollRefusedBecauseTheTimeZoneIsMissing,
} from "./assemble_poll_tick_response_for_browser";
import { expose_active_workbench_profile_to_page } from "./expose_active_workbench_profile_to_page";
import { call_dev_log_service_scratch_delete_bucket } from "./call_dev_log_service_binding_for_tier_2_read_or_delete";
import { seed_one_finished_tier_1_attempt_for_laptop_home_visual } from "./seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import { start_tier_1_thing_again_from_workbench } from "./start_tier_1_thing_again_from_workbench";
import {
  run_thing_again_from_workbench,
  whether_thing_can_run_with_an_edited_input,
} from "./things_the_workbench_can_run_again";
import {
  run_component_story_through_private_door,
  type PrivateStoryDoorBinding,
} from "./run_component_story_through_private_door";
import {
  WHITEBOARD_INDEX_HTML,
  WHITEBOARD_LAYOUT_CSS,
} from "../whiteboard/whiteboard_static_shell_bytes";
import { WHITEBOARD_CLIENT_BOOT_BUNDLE_JAVASCRIPT } from "../whiteboard/whiteboard_client_boot_bundle_bytes";

export type WorkbenchProgramEnv = {
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  RUN_STORE: DurableObjectNamespace;
  /** This program's own run-store class, for runs saved before the shared store. */
  OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM?: DurableObjectNamespace;
  DEV_LOG_SERVICE?: { fetch: typeof fetch };
  WORKBENCH_PROGRAM?: { fetch: typeof fetch };
  WORKBENCH_ACTIVE_PROFILE?: string;
  /** The registrar's private story door; never bound in beta or production. */
  SITUATION_REGISTRAR_STORIES?: PrivateStoryDoorBinding;
};

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

async function call_home_catalog(
  env: WorkbenchProgramEnv,
  body: Record<string, unknown>,
): Promise<Response> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function not_available_yet(reason: string): Response {
  return Response.json({
    outcome: "not_available_yet",
    reason_plain_text: reason,
  });
}

function serve_static(pathname: string): Response | null {
  if (
    pathname === "/" ||
    pathname === "/whiteboard/" ||
    pathname === "/whiteboard/index.html"
  ) {
    return new Response(WHITEBOARD_INDEX_HTML, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
  if (pathname === "/whiteboard/whiteboard_layout.css") {
    return new Response(WHITEBOARD_LAYOUT_CSS, {
      status: 200,
      headers: { "content-type": "text/css; charset=utf-8" },
    });
  }
  if (pathname === "/whiteboard/boot_whiteboard_client_on_first_load.js") {
    return new Response(WHITEBOARD_CLIENT_BOOT_BUNDLE_JAVASCRIPT, {
      status: 200,
      headers: { "content-type": "text/javascript; charset=utf-8" },
    });
  }
  return null;
}

/**
 * One Worker address for whiteboard static assets and JSON APIs (PR2, ST5).
 * Rejected: separate API origin; Vite dev server; browser calling run store or log service.
 */
export default {
  async fetch(
    request: Request,
    env: WorkbenchProgramEnv,
    ctx?: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method === "GET") {
      const staticResponse = serve_static(pathname);
      if (staticResponse) {
        return staticResponse;
      }
      if (pathname === "/workbench/active_profile") {
        const flags = expose_active_workbench_profile_to_page({
          env: { WORKBENCH_ACTIVE_PROFILE: env.WORKBENCH_ACTIVE_PROFILE },
          prefer_bundled_for_worker: true,
        });
        return Response.json(flags);
      }
    }

    if (request.method === "POST" && pathname === "/workbench/poll_tick") {
      const body = (await request.json()) as Parameters<
        typeof assemble_poll_tick_response_for_browser
      >[1];
      const envForPoll = {
        ...env,
        DEV_LOG_SERVICE: env.DEV_LOG_SERVICE ?? {
          fetch: async () =>
            new Response("dev log service binding missing", { status: 503 }),
        },
      };
      let tick;
      try {
        tick = await assemble_poll_tick_response_for_browser(envForPoll, body, {
          include_profile_flags: true,
        });
      } catch (error) {
        if (error instanceof PollRefusedBecauseTheTimeZoneIsMissing) {
          // Refused before anything is read or a day is drawn (10.2-day).
          return new Response(error.message, { status: 400 });
        }
        throw error;
      }
      return Response.json(tick);
    }

    if (
      request.method === "POST" &&
      pathname === "/workbench/scratch_delete_bucket"
    ) {
      const body = (await request.json()) as {
        ephemeral_watch_key_for_tier_2?: string;
      };
      if (!env.DEV_LOG_SERVICE) {
        return new Response("dev log service binding missing", { status: 503 });
      }
      await call_dev_log_service_scratch_delete_bucket(
        { DEV_LOG_SERVICE: env.DEV_LOG_SERVICE },
        String(body.ephemeral_watch_key_for_tier_2 ?? ""),
      );
      return Response.json({ deleted: true });
    }

    if (request.method === "POST" && pathname === "/workbench/run_again") {
      const body = (await request.json()) as { thing_name?: string };
      const thing_name = String(body.thing_name ?? "").trim();
      // Only a thing the workbench can run; never an attempt with nothing to run (§3.37).
      const result = await run_thing_again_from_workbench(
        env,
        thing_name,
        "run_again_from_whiteboard",
        ctx ? (rest_of_the_run) => ctx.waitUntil(rest_of_the_run) : undefined,
      );
      if (!result) {
        return Response.json(
          { started: false, thing_name, reason_plain_text: "The workbench cannot run this thing yet." },
          { status: 409 },
        );
      }
      return Response.json({
        started: true,
        thing_name: result.thing_name,
        recording_key: result.recording_key,
        attempt_number_for_thing: result.attempt_number_for_thing,
      });
    }

    if (request.method === "POST" && pathname === "/workbench/run_component_story") {
      const body = (await request.json()) as {
        component?: string;
        story_id?: string;
        terminal_start_id?: string;
      };
      if (!env.DEV_LOG_SERVICE) {
        return new Response("dev log service binding missing", { status: 503 });
      }
      // The list of ids is checked before any attempt opens; an unknown id answers error
      // naming the known ids and opens nothing (low_level_spec.md line 1165).
      const answer = await run_component_story_through_private_door(
        { ...env, DEV_LOG_SERVICE: env.DEV_LOG_SERVICE },
        {
          component: String(body.component ?? ""),
          story_id: String(body.story_id ?? ""),
          terminal_start_id:
            typeof body.terminal_start_id === "string" ? body.terminal_start_id : undefined,
        },
      );
      return Response.json(answer);
    }

    if (
      request.method === "POST" &&
      pathname ===
        "/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual"
    ) {
      const result =
        await seed_one_finished_tier_1_attempt_for_laptop_home_visual(env);
      return Response.json(result);
    }

    if (
      request.method === "POST" &&
      pathname === "/workbench/run_with_edited_input"
    ) {
      const body = (await request.json()) as {
        thing_name?: string;
        edited_input_json?: unknown;
      };
      const thing_name = String(body.thing_name ?? "").trim();
      if (!whether_thing_can_run_with_an_edited_input(thing_name)) {
        return Response.json(
          { started: false, thing_name, reason_plain_text: "The workbench cannot run this thing with an edited input yet." },
          { status: 409 },
        );
      }
      const result = await start_tier_1_thing_again_from_workbench(env, {
        thing_name,
        edited_input_json: body.edited_input_json,
      });
      return Response.json(result);
    }

    if (
      request.method === "POST" &&
      pathname === "/workbench/attempt_note_read"
    ) {
      const body = (await request.json()) as {
        recording_key_for_tier_1?: string;
      };
      return call_home_catalog(env, {
        operation: "read_attempt_note_plain_text",
        recording_key: body.recording_key_for_tier_1,
      });
    }

    if (
      request.method === "POST" &&
      pathname === "/workbench/attempt_note_save"
    ) {
      const body = (await request.json()) as {
        recording_key_for_tier_1?: string;
        note_plain_text?: string;
      };
      return call_home_catalog(env, {
        operation: "save_attempt_note_plain_text",
        recording_key: body.recording_key_for_tier_1,
        note_plain_text: body.note_plain_text,
      });
    }

    // WB19 simulation action stubs (open item 8) — controls may render; actions not live.
    if (
      request.method === "POST" &&
      (pathname === "/workbench/simulation_start" ||
        pathname === "/workbench/simulation_stop" ||
        pathname === "/workbench/simulation_step_in_as_builder" ||
        pathname === "/workbench/simulation_set_grouping")
    ) {
      return not_available_yet(
        "Simulation Start, Stop, step-in, and grouping are not available yet in plan 1.",
      );
    }

    if (
      request.method === "POST" &&
      pathname === "/workbench/give_next_attempt_number_for_thing"
    ) {
      const body = (await request.json()) as { thing_name?: string };
      return call_home_catalog(env, {
        operation: "give_next_attempt_number_for_thing",
        thing_name: body.thing_name,
      });
    }
    if (
      request.method === "POST" &&
      pathname === "/workbench/record_tier_1_attempt_metadata"
    ) {
      const body = (await request.json()) as {
        thing_name?: string;
        attempt_number_for_thing?: number;
        recording_key?: string;
        started_at?: string;
        how_started?: string;
      };
      return call_home_catalog(env, {
        operation: "record_tier_1_attempt_metadata_from_starter",
        ...body,
      });
    }
    return new Response("workbench program route not found", { status: 404 });
  },
};

export { WorkbenchHomeCatalogDurableObject } from "./workbench_home_catalog_durable_object";
export { Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";
