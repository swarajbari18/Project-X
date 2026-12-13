import {
  run_one_seed_story_attempt,
  whether_thing_is_a_seed_story,
  type SeedOneFinishedTier1AttemptResult,
} from "./seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import type { StartTier1AgainEnv } from "./start_tier_1_thing_again_from_workbench";

/**
 * Which things "Run again" can start, and starting one (screen §3.37, §3.42).
 * "A 'Run again' button that cannot run is never shown": the home row shows the button only for a
 * thing listed here, and the route refuses any other thing without opening an attempt.
 * Today the list is the seed stories, whose calls the workbench records itself. Real stories join
 * when the story runner is built (open item 9); until then they cannot be run from the workbench.
 * Rejected: opening an attempt with nothing to run (it would show "running" forever, with no calls).
 */
export function whether_the_workbench_can_run_thing_again(thing_name: string): boolean {
  return whether_thing_is_a_seed_story(thing_name);
}

/**
 * Whether a thing can run with an edited input (screen §12). No thing can yet: the seed stories
 * take no input, and the story runner is not built. The route refuses; the input card stays as §12 draws it.
 */
export function whether_thing_can_run_with_an_edited_input(_thing_name: string): boolean {
  return false;
}

export async function run_thing_again_from_workbench(
  env: StartTier1AgainEnv & { RUN_STORE: DurableObjectNamespace },
  thing_name: string,
  how_started: string,
  keep_going_after_reply?: (rest_of_the_run: Promise<unknown>) => void,
): Promise<SeedOneFinishedTier1AttemptResult | null> {
  if (!whether_the_workbench_can_run_thing_again(thing_name)) {
    return null;
  }
  // Replies once the attempt is registered, so its running tab can appear (spec, start module).
  return run_one_seed_story_attempt(env, thing_name, how_started, keep_going_after_reply);
}
