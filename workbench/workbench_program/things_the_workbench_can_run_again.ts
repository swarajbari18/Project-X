import {
  run_one_seed_story_attempt,
  whether_thing_is_a_seed_story,
  type SeedOneFinishedTier1AttemptResult,
} from "./seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import {
  run_component_story_through_private_door,
  type PrivateStoryDoorBinding,
} from "./run_component_story_through_private_door";
import type { StartTier1AgainEnv } from "./start_tier_1_thing_again_from_workbench";

/**
 * Which things "Run again" can start, and starting one (screen §3.37, §3.42).
 * "A 'Run again' button that cannot run is never shown": the home row shows the button only for a
 * thing listed here, and the route refuses any other thing without opening an attempt.
 *
 * For each component, the record below holds the story ids the workbench can run again, and the
 * binding of that component's private story door is read from the workbench program's env by
 * `private_story_door_for_component`. `POST /workbench/run_component_story` checks the list
 * before it opens an attempt, so an unknown id opens no attempt, and Run again knows its stories
 * even when the registrar program is not running. The registrar's own door keeps its own list
 * (`registrar_story_entrypoint_for_workbench.ts`), and the gate row 10.3-story-ids-match keeps
 * the two equal.
 *
 * Rejected: opening an attempt with nothing to run (it would show "running" forever, with no calls).
 */

const THE_REGISTRAR_STORY_IDS: readonly string[] = [
  "bloom_write_story_checks_save_freshness_then_starts_delivery",
];

const ONE_ID_THE_DOOR_DOES_NOT_KNOW = "a_story_the_door_does_not_know";

export type RunAgainListFaultForOneGateRow = "none" | "one_id_the_door_does_not_know";

let run_again_list_fault_for_one_gate_row: RunAgainListFaultForOneGateRow = "none";

/**
 * The product fault one gate row switches on, and then off again: the workbench's list holds one
 * id the private door does not know. Only a gate row calls this.
 */
export function switch_the_run_again_list_fault_for_one_gate_row(
  fault: RunAgainListFaultForOneGateRow,
): void {
  run_again_list_fault_for_one_gate_row = fault;
}

function the_ids_of_one_component(component_name: string, its_ids: readonly string[]): readonly string[] {
  if (
    component_name === "situation_registrar" &&
    run_again_list_fault_for_one_gate_row === "one_id_the_door_does_not_know"
  ) {
    return [...its_ids, ONE_ID_THE_DOOR_DOES_NOT_KNOW];
  }
  return its_ids;
}

/**
 * The story ids the workbench can run again, by component. It is read fresh every time, so a
 * gate row's fault shows in the same record the product reads.
 */
export const story_ids_the_workbench_can_run_again: Readonly<Record<string, readonly string[]>> = {
  get situation_registrar(): readonly string[] {
    return the_ids_of_one_component("situation_registrar", THE_REGISTRAR_STORY_IDS);
  },
};

export function whether_the_workbench_can_run_story(
  component_name: string,
  story_id: string,
): boolean {
  return story_ids_the_workbench_can_run_again[component_name]?.includes(story_id) ?? false;
}

/** Every known story id in words, for an answer that refuses an unknown one. */
export function story_ids_by_component_in_words(): string {
  return Object.entries(story_ids_the_workbench_can_run_again)
    .map(([component_name, story_ids]) => `${component_name} (${story_ids.join(", ")})`)
    .join("; ");
}

/** The component whose list holds this thing name, if any: a story id is the thing name. */
export function component_that_runs_story(thing_name: string): string | undefined {
  for (const [component_name, story_ids] of Object.entries(story_ids_the_workbench_can_run_again)) {
    if (story_ids.includes(thing_name)) {
      return component_name;
    }
  }
  return undefined;
}

/**
 * The binding of one component's private story door, from the workbench program's env.
 * A component with no door in this program answers nothing.
 */
export function private_story_door_for_component(
  env: { SITUATION_REGISTRAR_STORIES?: PrivateStoryDoorBinding },
  component_name: string,
): PrivateStoryDoorBinding | undefined {
  if (component_name === "situation_registrar") {
    return env.SITUATION_REGISTRAR_STORIES;
  }
  return undefined;
}

export function whether_the_workbench_can_run_thing_again(thing_name: string): boolean {
  if (whether_thing_is_a_seed_story(thing_name)) {
    return true;
  }
  return component_that_runs_story(thing_name) !== undefined;
}

/**
 * Whether a thing can run with an edited input (screen §12). No thing can yet: the seed stories
 * take no input, and the story runner takes none. The route refuses; the input card stays as §12 draws it.
 */
export function whether_thing_can_run_with_an_edited_input(_thing_name: string): boolean {
  return false;
}

export type RunThingAgainStarted = {
  started: true;
  thing_name: string;
  recording_key: string;
  attempt_number_for_thing: number;
};

export async function run_thing_again_from_workbench(
  env: StartTier1AgainEnv & {
    RUN_STORE: DurableObjectNamespace;
    SITUATION_REGISTRAR_STORIES?: PrivateStoryDoorBinding;
  },
  thing_name: string,
  how_started: string,
  keep_going_after_reply?: (rest_of_the_run: Promise<unknown>) => void,
): Promise<SeedOneFinishedTier1AttemptResult | RunThingAgainStarted | null> {
  if (whether_thing_is_a_seed_story(thing_name)) {
    // Replies once the attempt is registered, so its running tab can appear (spec, start module).
    return run_one_seed_story_attempt(env, thing_name, how_started, keep_going_after_reply);
  }
  const component = component_that_runs_story(thing_name);
  if (component === undefined) {
    return null;
  }
  if (!env.DEV_LOG_SERVICE) {
    throw new Error(
      "Running a component story needs the dev log service binding, so the run's lines can be sent.",
    );
  }
  // The same story runner the terminal uses, with no terminal id; the run goes on after the
  // reply, so the route answers with the running attempt.
  const answer = await run_component_story_through_private_door(
    { ...env, DEV_LOG_SERVICE: env.DEV_LOG_SERVICE },
    {
      component,
      story_id: thing_name,
      how_started: "from_the_workbench",
      keep_going_after_reply,
    },
  );
  if (answer.outcome === "error" && answer.recording_key === undefined) {
    return null;
  }
  return {
    started: true,
    thing_name: answer.thing_name ?? thing_name,
    recording_key: answer.recording_key ?? "",
    attempt_number_for_thing: answer.attempt_number_for_thing ?? 0,
  };
}
