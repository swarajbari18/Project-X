import { write_the_recording_door_value } from "../dev_log_machinery/dev_log_runtime/recording_door";
import { send_the_held_lines_once_and_close_the_recording } from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import type { DevLogServiceBindingEnv } from "../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { end_tier_1_watched_recording_with_outcome } from "../starters/end_tier_1_watched_recording_with_outcome";
import {
  call_run_store_binding_for_tier_1_read_after_n,
  type RunStoreReadEnv,
} from "./call_run_store_binding_for_tier_1_read_after_n";
import {
  start_tier_1_thing_again_from_workbench,
  type StartTier1AgainEnv,
} from "./start_tier_1_thing_again_from_workbench";
import {
  private_story_door_for_component,
  whether_the_workbench_can_run_story,
  story_ids_by_component_in_words,
} from "./things_the_workbench_can_run_again";

/**
 * Run one component story live (laptop live watch H, module table 820): open the tier 1
 * recording, call the component's private door inside it, wait for the answer, then close the
 * recording. It holds no story content; the story lives in the registrar.
 *
 * Rejected: closing the recording before the registrar is called; opening an attempt and
 * leaving it running when a program is missing; Vitest as a way to run this story.
 */

/** The answer the registrar's private story door gives the workbench. */
export type RegistrarStoryAnswerForWorkbench = {
  outcome: "finished" | "error";
  error_message?: string;
  situation_id?: string;
};

/** One private door, reached by a service binding: its method is the story run. */
export type PrivateStoryDoorBinding = {
  run_story: (args: {
    story_id: string;
    recording_door_wire?: string;
  }) => Promise<RegistrarStoryAnswerForWorkbench>;
};

export type RunComponentStoryEnv = StartTier1AgainEnv &
  DevLogServiceBindingEnv &
  RunStoreReadEnv & {
    SITUATION_REGISTRAR_STORIES?: PrivateStoryDoorBinding;
  };

export type RunComponentStoryAnswer = {
  thing_name?: string;
  attempt_number_for_thing?: number;
  recording_key?: string;
  /**
   * `running` is the answer when the run is handed to the caller's waitUntil: the attempt is
   * registered and the ending is not known yet. `stopped` is the answer when the run's ending
   * was already stored (a stop from the terminal or the page) while this request waited.
   */
  outcome: "finished" | "error" | "running" | "stopped";
  error_message?: string;
};

/** The ending stored for the run, as the run store holds it (RS10: the first one stands). */
type StoredEnding = { outcome: string; error_message?: string };

/** What the waiting story request found: the door's own answer, or an ending already stored. */
type WhatTheWaitFound =
  | { kind: "door answered"; answer: RegistrarStoryAnswerForWorkbench }
  | { kind: "stored ending"; ending: StoredEnding };

/**
 * How often the waiting story request looks for a stored ending. The law allows one second
 * between a stop storing the ending and this request returning (:408), so the look is well
 * inside it, and the read of one run store object is cheap.
 */
const MILLISECONDS_BETWEEN_ENDING_LOOKS = 250;

/**
 * The ending stored for one run, or undefined while it has none. A run store that cannot be
 * read answers nothing (the wait goes on for the door's own answer).
 */
async function read_the_stored_ending(
  env: RunStoreReadEnv,
  recording_key: string,
): Promise<StoredEnding | undefined> {
  try {
    const read = await call_run_store_binding_for_tier_1_read_after_n(
      env.RUN_STORE,
      recording_key,
      { display_number_n: 0 },
    );
    const ending_line = read.lines.find(
      (line) => line.moment === "run ended" || line.moment === "run_ended",
    );
    if (!ending_line) {
      return undefined;
    }
    const data = (ending_line.data ?? {}) as Record<string, unknown>;
    const outcome = typeof data.outcome === "string" ? data.outcome : "";
    const error_message =
      typeof data.error_message === "string" && data.error_message !== ""
        ? data.error_message
        : undefined;
    return error_message === undefined ? { outcome } : { outcome, error_message };
  } catch {
    return undefined;
  }
}

/**
 * WR12 (:408, :413): the waiting story request notices within one second that an ending was
 * stored for its run and returns; the product code it called keeps running, because nothing can
 * switch it off (:419). Rejected: going on waiting for the registrar when the run is ended; a
 * clock that ends the run (only a person does, DL18).
 */
async function wait_for_the_door_answer_or_a_stored_ending(
  env: RunStoreReadEnv,
  recording_key: string,
  the_door_answer: Promise<RegistrarStoryAnswerForWorkbench>,
): Promise<WhatTheWaitFound> {
  const settled_door_answer = the_door_answer.then((answer) => ({
    kind: "door answered" as const,
    answer,
  }));
  for (;;) {
    const ending = await read_the_stored_ending(env, recording_key);
    if (ending) {
      return { kind: "stored ending", ending };
    }
    const found = await Promise.race([
      settled_door_answer,
      new Promise<undefined>((resolve) =>
        setTimeout(() => resolve(undefined), MILLISECONDS_BETWEEN_ENDING_LOOKS),
      ),
    ]);
    if (found) {
      return found;
    }
  }
}

/** The ending already stored, in the words this request answers with. */
function the_answer_ending_of_a_stored_ending(ending: StoredEnding): {
  outcome: "finished" | "error" | "stopped";
  error_message?: string;
} {
  if (ending.outcome === "finished") {
    return { outcome: "finished" };
  }
  if (ending.outcome === "stopped") {
    return { outcome: "stopped" };
  }
  return ending.error_message === undefined
    ? { outcome: "error" }
    : { outcome: "error", error_message: ending.error_message };
}

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

/** One binding-only call to the home catalog, from inside the workbench program. */
async function ask_the_home_catalog(
  env: RunComponentStoryEnv,
  body: Record<string, unknown>,
): Promise<Response> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  return env.WORKBENCH_HOME_CATALOG.get(id).fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * One story run. An unknown component or story id opens no attempt and answers error naming the
 * known ids. A known one opens the recording (thing name = story id, started `from_a_terminal`),
 * stores the terminal's start id on the attempt row, calls the door with the recording door wire,
 * ends the recording with the door's outcome, applies it to the catalog row, and answers.
 *
 * While the door runs, the request watches the run store: when an ending is already stored (a
 * stop from the terminal or the page), it stops recording and returns within one second, and the
 * product code keeps running (:408, :419).
 */
export async function run_component_story_through_private_door(
  env: RunComponentStoryEnv,
  args: {
    component: string;
    story_id: string;
    terminal_start_id?: string;
    /** `from_a_terminal` for the terminal sender; `from_the_workbench` for Run again. */
    how_started?: string;
    keep_going_after_reply?: (rest_of_the_run: Promise<unknown>) => void;
  },
): Promise<RunComponentStoryAnswer> {
  const component = args.component.trim();
  const story_id = args.story_id.trim();
  if (!whether_the_workbench_can_run_story(component, story_id)) {
    return {
      outcome: "error",
      error_message: `The workbench cannot run the story ${JSON.stringify(story_id)} of the component ${JSON.stringify(component)}. The stories it knows: ${story_ids_by_component_in_words()}.`,
    };
  }
  const door = private_story_door_for_component(env, component);
  if (!door) {
    return {
      outcome: "error",
      error_message: `The private story door of ${component} is not bound in this workbench program, so the story cannot run.`,
    };
  }

  let ending: { outcome: "finished" | "error" | "stopped"; error_message?: string } = {
    outcome: "error",
    error_message: "The story did not answer.",
  };

  const started = await start_tier_1_thing_again_from_workbench(env, {
    thing_name: story_id,
    how_started: args.how_started ?? "from_a_terminal",
    keep_going_after_reply: args.keep_going_after_reply,
    work_body: async (ceremony) => {
      try {
        if (args.terminal_start_id) {
          // The terminal's start id, on the attempt row the recording just opened (WR12). The
          // catalog operation is `store_terminal_start_id_for_attempt`.
          const stored = await ask_the_home_catalog(env, {
            operation: "store_terminal_start_id_for_attempt",
            recording_key: ceremony.recording_key,
            terminal_start_id: args.terminal_start_id,
          });
          if (!stored.ok) {
            throw new Error(
              `The home catalog did not store the terminal start id: ${await stored.text()}`,
            );
          }
        }
        // The wire is written while the recording is open: it carries this recording and where
        // the registrar's first call hangs under the workbench's.
        const recording_door_wire = write_the_recording_door_value();
        const the_door_answer = (async (): Promise<RegistrarStoryAnswerForWorkbench> => {
          try {
            return await door.run_story({ story_id, recording_door_wire });
          } catch (error) {
            return {
              outcome: "error",
              error_message: `${error instanceof Error ? error.message : String(error)} Start the registrar with npm run registrar-on-laptop.`,
            };
          }
        })();
        const what_the_wait_found = await wait_for_the_door_answer_or_a_stored_ending(
          env,
          ceremony.recording_key,
          the_door_answer,
        );
        if (what_the_wait_found.kind === "stored ending") {
          // The run is already ended (a stop from the terminal or the page): the first ending
          // stands, so this request does not write one. It sends what is held once - the store
          // answers run_closed and counts the lines it does not keep - then stops recording
          // (:419). The product code keeps running; nothing can switch it off.
          ending = the_answer_ending_of_a_stored_ending(what_the_wait_found.ending);
          try {
            await send_the_held_lines_once_and_close_the_recording(env);
          } catch {
            // A failed send never changes the answer.
          }
          return;
        }
        const door_answer = what_the_wait_found.answer;
        ending =
          door_answer.outcome === "finished"
            ? { outcome: "finished" }
            : {
                outcome: "error",
                error_message:
                  door_answer.error_message ?? "The story door answered error without words.",
              };
      } catch (error) {
        ending = {
          outcome: "error",
          error_message: error instanceof Error ? error.message : String(error),
        };
      }
      // Still inside the recording: `run ended` is the last line, sent before the recording closes.
      try {
        await end_tier_1_watched_recording_with_outcome(env, ending);
      } finally {
        // After the recording closed, the ending goes on the attempt row (DL18, WR6).
        await ask_the_home_catalog(env, {
          operation: "apply_run_ended_outcome_to_attempt_metadata",
          recording_key: ceremony.recording_key,
          outcome: ending.outcome,
          outcome_error_message: ending.error_message ?? null,
        });
      }
    },
  });

  const answer: RunComponentStoryAnswer = {
    thing_name: started.thing_name,
    attempt_number_for_thing: started.attempt_number_for_thing,
    recording_key: started.recording_key,
    // With the run handed to waitUntil, the route answers with the running attempt.
    outcome: args.keep_going_after_reply ? "running" : ending.outcome,
  };
  if (answer.outcome === "error" && ending.error_message !== undefined) {
    answer.error_message = ending.error_message;
  }
  return answer;
}
