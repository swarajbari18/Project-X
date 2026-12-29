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
import {
  call_home_catalog_for_one_attempt_row_by_recording_key,
  type AttemptRowFromHomeCatalog,
} from "./call_home_catalog_for_home_and_running_bar";
import { call_run_store_binding_for_tier_1_read_after_n } from "./call_run_store_binding_for_tier_1_read_after_n";
import { find_the_last_open_call_function_name } from "./find_the_last_open_call_function_name";
import { RUN_KEPT_IN_SHARED_RUN_STORE } from "./initialize_workbench_home_catalog_sqlite_schema";
import { program_prefix_of_this_isolate } from "../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { WatchedRecordingContext } from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { make_the_data_of_a_run_that_ended } from "../dev_log_machinery/moment_kinds/run_ended/make_this_line";
import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { switch_the_no_ending_record_fault_for_one_gate_row } from "./workbench_home_catalog_durable_object";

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

/* ---------- stopping a stuck story (WR12) ---------- */

/**
 * The fault a gate row switches on to prove its check: the stop is the real one, with one law
 * broken on purpose. Only a gate row calls this; a real press never does.
 */
export type StopFaultForOneGateRow =
  | "none"
  | "no_ending_written"
  | "second_press_opens_a_new_ending"
  | "both_down_one_sentence"
  | "no_ending_record_at_start";

let stop_fault_for_one_gate_row: string = "none";
/** The numbers of the stop lines this program made, so two stops never share (program, number). */
let stop_lines_made_in_this_program = 0;

export function switch_the_stop_fault_for_one_gate_row(fault: StopFaultForOneGateRow): void {
  stop_fault_for_one_gate_row = fault;
  // The ending-word fault is read where the Home tile's word is decided, so it is switched there.
  switch_the_no_ending_record_fault_for_one_gate_row(
    fault === "no_ending_record_at_start" ? "no_ending_record_at_start" : "none",
  );
}

/** WR12 (:416), the log service down, word for word. */
const THE_LOG_SERVICE_IS_NOT_RUNNING_WORDS =
  "Could not stop: the log service is not running. Start it with `npm run workbench-on-laptop`.";

/** The broken version's one sentence for both stores down, though only the log service is (:416). */
const BOTH_STORES_DOWN_ONE_SENTENCE_WORDS =
  "Could not stop: the log service and the run store are not running. Start them with `npm run workbench-on-laptop`.";

/** How long the program waits before it writes the ending, so lines already held can arrive (:406). */
const MILLISECONDS_BEFORE_THE_STOP_WRITES_THE_ENDING = 1000;

/**
 * How long a stop for a terminal start id waits for its attempt to open (S9, :412: "If Ctrl+C
 * comes before the attempt exists, the attempt ends as `stopped` as soon as it opens"). The
 * terminal's start request may be held by the world on purpose, so the wait is generous; the
 * number is the same 15 seconds the live rows give Home to show a new attempt.
 */
const MILLISECONDS_A_STOP_WAITS_FOR_ITS_ATTEMPT = 15_000;

/** How often the stop looks for the attempt while it waits. */
const MILLISECONDS_BETWEEN_ATTEMPT_LOOKS = 200;

/**
 * The stop route's answer (the plan's settled decisions 1 and 2): whether this press is the
 * one whose ending stands, the words it is answered with, and the attempt's number with the
 * function the story was waiting in, so the terminal can print
 * `stopped · attempt 3 · waiting in <function>` (:412).
 */
export type StopStoryRunAnswer = {
  stopped: boolean;
  outcome?: string;
  answer_words?: string;
  attempt_number_for_thing?: number;
  waiting_in_function_name?: string;
  /** Why nothing was stopped, in the law's own words when it has them (:416). */
  reason_plain_text?: string;
};

/** What the stop found when it looked for the attempt of a terminal start id. */
type TheAttemptOfATerminalStart =
  | { kind: "found"; recording_key: string }
  | { kind: "not_opened_yet" }
  | { kind: "could_not_read" };

/**
 * The attempt started by one terminal start id, waiting while none exists yet (S9). The wait is
 * the point: the attempt is ended as stopped as soon as it opens, and the terminal can print its
 * number and the function it waits in. A catalog that cannot be read is not a missing attempt.
 */
async function wait_for_the_attempt_of_a_terminal_start_id(
  env: WorkbenchProgramEnv,
  terminal_start_id: string,
): Promise<TheAttemptOfATerminalStart> {
  const give_up_at = Date.now() + MILLISECONDS_A_STOP_WAITS_FOR_ITS_ATTEMPT;
  for (;;) {
    const found = await call_home_catalog(env, {
      operation: "read_attempt_row_for_terminal_start_id",
      terminal_start_id,
    });
    if (found.ok) {
      const row = (await found.json()) as { recording_key?: string };
      return { kind: "found", recording_key: String(row.recording_key ?? "") };
    }
    if (found.status !== 404) {
      return { kind: "could_not_read" };
    }
    if (Date.now() >= give_up_at) {
      return { kind: "not_opened_yet" };
    }
    await new Promise((resolve) =>
      setTimeout(resolve, MILLISECONDS_BETWEEN_ATTEMPT_LOOKS),
    );
  }
}

/**
 * The function the story is waiting in, read when it stops: the last open call in the stored
 * lines, with its name from its place row (WR12, :412). The attempt row's mark chooses the run
 * store, as the page's read does. A run store that cannot be read leaves the name unknown; the
 * stop itself still works.
 */
async function read_the_function_the_story_is_waiting_in(
  env: WorkbenchProgramEnv,
  attempt: AttemptRowFromHomeCatalog,
): Promise<string | undefined> {
  const run_store_binding =
    attempt.run_kept_in === RUN_KEPT_IN_SHARED_RUN_STORE
      ? env.RUN_STORE
      : env.OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM;
  if (!run_store_binding) {
    return undefined;
  }
  try {
    const read = await call_run_store_binding_for_tier_1_read_after_n(
      run_store_binding,
      attempt.recording_key,
      { display_number_n: 0 },
    );
    return find_the_last_open_call_function_name(read.lines, read.places);
  } catch {
    return undefined;
  }
}

/** What the run store said when the ending was handed to it. */
type StopEndingAnswer = {
  ok: boolean;
  run_closed: boolean;
  stored_outcome?: string;
};

/**
 * Hands `run ended: stopped` to the dev log service, which appends it to the run store object
 * named by the recording key (DL19, RS1). The store keeps the first ending and answers a later
 * one with `run_closed` and the stored outcome (RS10). A delivery with no log service, or one
 * that cannot be reached, is not accepted: nothing is stored.
 */
async function send_the_stop_ending_to_the_run(
  env: WorkbenchProgramEnv,
  attempt: AttemptRowFromHomeCatalog,
): Promise<StopEndingAnswer> {
  if (!env.DEV_LOG_SERVICE) {
    return { ok: false, run_closed: false };
  }
  stop_lines_made_in_this_program += 1;
  const program = program_prefix_of_this_isolate();
  const ending_line: DevLogLineRow = {
    program,
    number: stop_lines_made_in_this_program,
    moment: "run ended",
    place: 0,
    call: "0",
    called_by: "0",
    position: "0",
    time: Date.now(),
    data: make_the_data_of_a_run_that_ended({ outcome: "stopped" }),
  };
  const recording = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: attempt.recording_key,
    ephemeral_watch_key_for_tier_2: "",
    thing_name_for_home_row: attempt.thing_name,
    attempt_number_for_thing: attempt.attempt_number_for_thing,
    how_this_run_was_started_when_known: attempt.how_started ?? "",
    trigger_words_for_temporary_run: "",
  }).toSnapshot();
  const envelope: DevLogBatchEnvelope = {
    wire_version: 2,
    recording,
    build: "",
    part: "",
    program,
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [ending_line],
    values: [],
    last: { lines_made: stop_lines_made_in_this_program },
  };
  try {
    const answer = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(envelope),
      }),
    );
    if (!answer.ok) {
      return { ok: false, run_closed: false };
    }
    const body = (await answer.json()) as {
      run_closed?: boolean;
      stored_outcome?: string;
    };
    return {
      ok: true,
      run_closed: body.run_closed === true,
      ...(typeof body.stored_outcome === "string"
        ? { stored_outcome: body.stored_outcome }
        : {}),
    };
  } catch {
    return { ok: false, run_closed: false };
  }
}

/** Puts the ending the run store kept on the attempt row; the catalog keeps the first one (DL18). */
async function apply_the_kept_ending_to_the_attempt_row(
  env: WorkbenchProgramEnv,
  recording_key: string,
  outcome: string,
): Promise<void> {
  await call_home_catalog(env, {
    operation: "apply_run_ended_outcome_to_attempt_metadata",
    recording_key,
    outcome,
  });
}

/**
 * `POST /workbench/stop_story_run` (WR12, :402-419): the page shows "Stopping…", the program
 * waits one second, writes `run ended: stopped` itself (no registrar and no starting request is
 * needed), and answers. The first ending stored stands: a later press gets the stored outcome.
 * When the log service cannot be reached, nothing is stored and the run stays running.
 *
 * A stop for a terminal start id whose attempt does not exist yet waits for it to open and ends
 * it then (S9). The answer carries the attempt's number and the function it waits in, so the
 * terminal can print `stopped · attempt 3 · waiting in <function>` (:412).
 */
async function stop_one_story_run(
  env: WorkbenchProgramEnv,
  body: { recording_key?: string; terminal_start_id?: string },
): Promise<Response> {
  let recording_key = String(body.recording_key ?? "").trim();
  if (!recording_key) {
    const terminal_start_id = String(body.terminal_start_id ?? "").trim();
    if (!terminal_start_id) {
      return new Response(
        "Stopping a story needs its recording key or the terminal start id.",
        { status: 400 },
      );
    }
    const attempt_of_the_terminal =
      await wait_for_the_attempt_of_a_terminal_start_id(env, terminal_start_id);
    if (attempt_of_the_terminal.kind === "could_not_read") {
      return new Response(
        `The home catalog could not read the attempt of ${terminal_start_id}.`,
        { status: 502 },
      );
    }
    if (attempt_of_the_terminal.kind === "not_opened_yet") {
      return Response.json(
        {
          stopped: false,
          reason_plain_text: `No attempt was started by the terminal start id ${terminal_start_id} within ${MILLISECONDS_A_STOP_WAITS_FOR_ITS_ATTEMPT / 1000} seconds, so nothing was stopped.`,
        } satisfies StopStoryRunAnswer,
        { status: 404 },
      );
    }
    recording_key = attempt_of_the_terminal.recording_key;
  }
  const attempt =
    await call_home_catalog_for_one_attempt_row_by_recording_key(env, recording_key);
  if (!attempt) {
    return new Response(
      `The attempt ${recording_key} is not in the home catalog, so there is no run to stop.`,
      { status: 404 },
    );
  }

  // 2. The workbench program waits one second, so lines already held can arrive.
  await new Promise((resolve) =>
    setTimeout(resolve, MILLISECONDS_BEFORE_THE_STOP_WRITES_THE_ENDING),
  );

  // Read when it stops: the last open call in the stored lines, for the terminal's line (:412).
  const waiting_in_function_name = await read_the_function_the_story_is_waiting_in(
    env,
    attempt,
  );
  const attempt_number_for_thing = attempt.attempt_number_for_thing;

  if (stop_fault_for_one_gate_row === "no_ending_written") {
    // The gate row's broken version: the stop answers without writing the ending (:407).
    return Response.json({
      stopped: true,
      outcome: "stopped",
      answer_words: "stopped",
      attempt_number_for_thing,
      waiting_in_function_name,
    } satisfies StopStoryRunAnswer);
  }

  // 3. It writes `run ended: stopped` itself. It does not need the registrar, or the request
  // that started the story.
  const ending = await send_the_stop_ending_to_the_run(env, attempt);
  if (!ending.ok) {
    return Response.json(
      {
        stopped: false,
        reason_plain_text:
          stop_fault_for_one_gate_row === "both_down_one_sentence"
            ? BOTH_STORES_DOWN_ONE_SENTENCE_WORDS
            : THE_LOG_SERVICE_IS_NOT_RUNNING_WORDS,
      } satisfies StopStoryRunAnswer,
      { status: 503 },
    );
  }

  if (ending.run_closed) {
    // RS10: one ending is stored; the later press gets the stored outcome.
    const stored_outcome = ending.stored_outcome ?? "";
    await apply_the_kept_ending_to_the_attempt_row(env, recording_key, stored_outcome);
    if (stop_fault_for_one_gate_row === "second_press_opens_a_new_ending") {
      // The gate row's broken version: the second press answers as if it opened a new ending.
      return Response.json({
        stopped: true,
        outcome: "stopped",
        answer_words: "stopped",
        attempt_number_for_thing,
        waiting_in_function_name,
      } satisfies StopStoryRunAnswer);
    }
    return Response.json({
      stopped: false,
      outcome: stored_outcome,
      answer_words:
        stored_outcome === "finished"
          ? "The story had already finished."
          : `already ended: ${stored_outcome || "unknown"}`,
      attempt_number_for_thing,
      waiting_in_function_name,
    } satisfies StopStoryRunAnswer);
  }
  await apply_the_kept_ending_to_the_attempt_row(env, recording_key, "stopped");
  return Response.json({
    stopped: true,
    outcome: "stopped",
    answer_words: "stopped",
    attempt_number_for_thing,
    waiting_in_function_name,
  } satisfies StopStoryRunAnswer);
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

    if (request.method === "POST" && pathname === "/workbench/stop_story_run") {
      const body = (await request.json()) as {
        recording_key?: string;
        terminal_start_id?: string;
      };
      return stop_one_story_run(env, body);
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
