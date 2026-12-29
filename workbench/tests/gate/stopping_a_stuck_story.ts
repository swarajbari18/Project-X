/**
 * Machinery shared by the rows of stopping_a_stuck_story.spec.ts: one running attempt in the
 * Home catalog with an open call in the run store, the stop route through the workbench
 * program's own handler, the page's own press of the Stop button, and the drawn strip.
 *
 * Every fault switch and page function is looked up by name at run time, so while the product
 * does not export it yet the row fails with its own words, never at module load.
 */
import workbenchProgram from "../../workbench_program/serve_workbench_program_worker";
import { a_line } from "./harness_for_run_store_rows";
import {
  append_lines_to_run_store,
  read_run_store_lines,
  record_an_attempt_row,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";

/** The gate pool's env as these rows use it (the catalog, the run store, the log service, the registrar door). */
export type GateEnvForStopping = GateEnvForStoryOnHomeRows & {
  SITUATION_REGISTRAR_STORIES?: {
    run_story: (args: { story_id: string; recording_door_wire?: string }) => Promise<{
      outcome: "finished" | "error";
      error_message?: string;
      situation_id?: string;
    }>;
  };
};

/**
 * The stop route, through the workbench program's own handler (WR12, :402):
 * `POST /workbench/stop_story_run`, with `recording_key` or `terminal_start_id` (:1150).
 */
export async function press_stop(
  env: GateEnvForStopping,
  body: { recording_key?: string; terminal_start_id?: string },
): Promise<Response> {
  return workbenchProgram.fetch(
    new Request("http://bench.test/workbench/stop_story_run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env as never,
  );
}

/**
 * The page's fetch: every path goes to the workbench program, because the page talks only to it
 * (ST5). Used with the strip's own press, which takes the fetch it is given.
 */
export function the_page_fetch(
  env: GateEnvForStopping,
): (input: string, init?: RequestInit) => Promise<Response> {
  return (input, init) =>
    workbenchProgram.fetch(new Request(new URL(input, "http://bench.test"), init), env as never);
}

/**
 * A function the product exports for one gate row, read by name at run time: while the product
 * does not export it yet, the row says so in its own words and fails, never at module load.
 */
export function a_function_named(
  module_of_the_product: object,
  function_name: string,
  row_id: string,
): (...args: never[]) => unknown {
  const found = (module_of_the_product as Record<string, unknown>)[function_name];
  if (typeof found !== "function") {
    throw new Error(
      `${row_id}: the product has no ${function_name} yet, so the check cannot be made.`,
    );
  }
  return found as (...args: never[]) => unknown;
}

/** One running attempt: its catalog row, and one open call in its run store. */
export async function seed_a_running_attempt(
  env: GateEnvForStopping,
  args: { thing_name: string; recording_key: string; started_at: string },
): Promise<void> {
  await record_an_attempt_row(env, args);
  const append = await append_lines_to_run_store(env, args.recording_key, [
    a_line({ number: 1, moment: "function_went_in", call: "1", called_by: "0", position: "0" }),
  ]);
  if (!append.ok) {
    throw new Error(`Seeding ${args.recording_key}'s open call failed (${append.status}).`);
  }
}

/** The outcomes of the stored `run ended` rows, in display order (RS10). */
export async function the_stored_endings(
  env: GateEnvForStopping,
  recording_key: string,
): Promise<string[]> {
  const lines = await read_run_store_lines(env, recording_key);
  return lines
    .filter((line) => String(line.moment) === "run ended")
    .map((line) =>
      String((line.data as Record<string, unknown> | undefined)?.outcome ?? ""),
    );
}

/**
 * Sets one attempt row's outcome through the home catalog's own operation, the one the runner
 * calls after the component's door has answered (DL18, WR6). Nothing of the run is kept by it.
 */
export async function set_the_attempt_rows_outcome(
  env: GateEnvForStopping,
  args: {
    recording_key: string;
    outcome: string;
    outcome_error_message?: string | null;
  },
): Promise<void> {
  const namespace = env.WORKBENCH_HOME_CATALOG;
  const stub = namespace.get(namespace.idFromName("workbench_home_catalog_singleton"));
  const answer = await stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      operation: "apply_run_ended_outcome_to_attempt_metadata",
      recording_key: args.recording_key,
      outcome: args.outcome,
      outcome_error_message: args.outcome_error_message ?? null,
    }),
  });
  if (!answer.ok) {
    throw new Error(`The catalog refused the attempt row's outcome: ${await answer.text()}`);
  }
}

/** One button of the drawn strip whose whole text is `words`, with where it starts. */
export function the_button_in_the_strip(
  html: string,
  words: string,
): { starts_at: number; tag: string } | null {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<button[^>]*>\\s*${escaped}\\s*</button>`).exec(html);
  return match ? { starts_at: match.index, tag: match[0] } : null;
}

/**
 * WR12 (:413): "A running story's strip has a **Stop** button, left of 'Notes'."
 * Screen §6.1 item 7 (:1680) says it for a running story, and no Stop for a temporary run.
 */
export function the_strip_must_show_stop_left_of_notes(html: string, row_id: string): void {
  const stop = the_button_in_the_strip(html, "Stop");
  const notes = the_button_in_the_strip(html, "Notes");
  if (!stop || !notes || stop.starts_at > notes.starts_at) {
    throw new Error(
      `${row_id}: a running story's strip must have a Stop button, left of "Notes" (WR12, screen §6.1 item 7); the drawn strip is ${JSON.stringify(html)}.`,
    );
  }
}

/** A binding whose every call throws, as a log service (or another Worker) that is down. */
export function a_binding_that_cannot_be_reached(): { fetch: typeof fetch } {
  return {
    fetch: async () => {
      throw new Error("this binding cannot be reached in this row");
    },
  };
}

/**
 * The registrar's private story door while the registrar process is down: it throws if it is
 * called, because Stop must not need it at all (WR12, :407 and :415).
 */
export function a_registrar_door_that_is_down(): {
  run_story: (args: { story_id: string }) => Promise<never>;
} {
  return {
    run_story: async () => {
      throw new Error(
        "the registrar is down; Stop must not call its story door (WR12)",
      );
    },
  };
}
