import { append_tier_1_batch_to_run_store } from "../dev_log_service/append_tier_1_batch_to_run_store";
import { record_dev_log_moment } from "../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import {
  log_field_changed_on_situation,
  log_rule_refused_for_request,
} from "../dev_log_machinery/dev_log_call";
import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  start_tier_1_thing_again_from_workbench,
  type StartTier1AgainEnv,
} from "./start_tier_1_thing_again_from_workbench";
import { end_tier_1_watched_recording_with_outcome } from "../starters/end_tier_1_watched_recording_with_outcome";

/**
 * Laptop visual seed (piece 8): one finished tier-1 attempt with a made-up story run, so
 * Home → attempt → map → input and output → strip can be walked with the real product paint.
 * Uses starters begin/end (via start_tier_1_thing_again_from_workbench) + real
 * went-in / came-out moments. Not open item 9 / not a second whiteboard paint path.
 */

export const LAPTOP_HOME_VISUAL_SEED_THING_NAME =
  "laptop_home_visual_seed_story";

export type SeedOneFinishedTier1AttemptResult = {
  seeded: true;
  thing_name: string;
  recording_key: string;
  attempt_number_for_thing: number;
};

/**
 * When workbench-on-laptop has no DEV_LOG_SERVICE service binding, flush still
 * needs to land lines in the run store. Route /batch to the same append door
 * the real log service uses for tier 1.
 */
function run_store_append_dev_log_binding_for_laptop_visual_seed(
  env: { RUN_STORE: DurableObjectNamespace },
): { fetch: typeof fetch } {
  return {
    async fetch(
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      const request =
        input instanceof Request ? input : new Request(String(input), init);
      const envelope = (await request.json()) as DevLogBatchEnvelope;
      const recording_key =
        envelope.recording_context_snapshot.recording_key_for_tier_1;
      if (!recording_key) {
        return new Response(
          "Laptop visual seed flush needs a tier-1 recording key.",
          { status: 400 },
        );
      }
      const append = await append_tier_1_batch_to_run_store(
        env,
        recording_key,
        envelope.lines,
      );
      if (!append.ok) {
        return new Response(
          "Laptop visual seed could not append watched lines to the run store.",
          { status: 500 },
        );
      }
      return Response.json({ accepted_line_count: append.count });
    },
  };
}

/** One call: went in, the work inside it, came out — through the real runtime (call ids, callers, order). */
function seed_call(name: string, part: string, where: string, inside?: () => void): void {
  record_dev_log_moment("function_went_in", { name, part }, where);
  inside?.();
  record_dev_log_moment("function_came_out", { name, part }, where);
}

/**
 * A made-up story run, recorded the way real code records it, with what the run page draws:
 * three parts of the workbench's own seed code; the story part entered a second time (a second
 * area, screen §7.17); seven calls in a row to one function (a pile, §9.8) on odd attempts and
 * four separate calls on even ones; changes saved inside calls; and, on even attempts, a refusal.
 * The attempt number shapes the run, so two seeded attempts differ and compare has marks to show.
 */
function record_seed_story_run(attempt_number_for_thing: number): void {
  const odd = attempt_number_for_thing % 2 === 1;
  const customers = odd ? 7 : 4;
  seed_call("run_seed_story", "seed story", "12", () => {
    seed_call("create_seed_businesses", "seed businesses", "30", () => {
      for (let index = 0; index < customers; index += 1) {
        seed_call("create_one_seed_customer", "seed businesses", "48");
      }
      log_field_changed_on_situation("businesses_loaded", [], ["bloom", "bob"], "41");
    });
    seed_call("save_seed_situation", "seed records", "61", () => {
      log_field_changed_on_situation(
        "situation_status",
        "new",
        `open since attempt ${attempt_number_for_thing}`,
        "66",
      );
    });
    seed_call("read_seed_situation", "seed records", "75");
    seed_call("check_situation_belongs_to_business", "seed story", "90", () => {
      if (!odd) {
        log_rule_refused_for_request(
          "seed_reads_only_its_own_business",
          "Bloom cannot read Bob's situation.",
          "94",
        );
      }
    });
  });
}

/* ---------- the whiteboard tour: one story that shows every look the run page and compare have ---------- */

export const WHITEBOARD_TOUR_SEED_THING_NAME = "whiteboard_tour_seed_story";

type SeedRunEnding = { outcome: "finished" } | { outcome: "error"; error_message: string } | { outcome: "stopped" };

const went_in = (name: string, part: string, where: string) =>
  record_dev_log_moment("function_went_in", { name, part }, where);
const came_out = (name: string, part: string, where: string) =>
  record_dev_log_moment("function_came_out", { name, part }, where);
/* An error leaving a call: the "threw" line, then the call's frame closes as real code's
   finally block closes it; the map keeps the error (the came-out after a threw is not a second end). */
const threw = (name: string, part: string, where: string) => {
  record_dev_log_moment("threw", { name, part }, where);
  came_out(name, part, where);
};

/**
 * The whiteboard tour. Its attempts take turns at four shapes, by attempt number:
 * 1, 5, 9…  finishes: four columns deep; three parts; the story part entered again from inside
 *           "seed records" (a second area); eight calls in a row (a pile); changes; a refusal.
 * 2, 6, 10… finishes differently: three calls instead of eight (not a pile); one change saves a
 *           different value; one call is not made; one call is made only here. Compare marks each.
 * 3, 7, 11… a call deep inside throws; the error leaves every call above it; the run ends in error.
 * 4, 8, 12… a call waits and never comes out; the run is stopped while it waits.
 * Everything goes through the real recorder (call numbers, callers, order) and the real ceremony.
 */
function record_whiteboard_tour_attempt(attempt_number_for_thing: number): SeedRunEnding {
  const shape = ((attempt_number_for_thing - 1) % 4) + 1;
  const differs = shape === 2;
  went_in("run_tour_story", "seed story", "10");
  seed_call("load_tour_businesses", "seed businesses", "22", () => {
    const settings = differs ? 3 : 8;
    for (let index = 0; index < settings; index += 1) {
      seed_call("read_one_business_setting", "seed businesses", "31");
    }
    seed_call("check_business_is_open", "seed businesses", "40", () => {
      log_field_changed_on_situation("business_status", "closed", "open", "43");
    });
  });
  went_in("open_tour_situation", "seed records", "55");
  seed_call("create_situation_record", "seed records", "61", () => {
    log_field_changed_on_situation("situation_status", "none", differs ? "waiting" : "open", "64");
  });
  went_in("index_situation_for_search", "seed records", "72");
  went_in("tell_story_the_situation_is_ready", "seed story", "80");
  if (shape === 3) {
    threw("tell_story_the_situation_is_ready", "seed story", "80");
    threw("index_situation_for_search", "seed records", "72");
    threw("open_tour_situation", "seed records", "55");
    threw("run_tour_story", "seed story", "10");
    return { outcome: "error", error_message: "situation index is full: no room for situation S-7" };
  }
  came_out("tell_story_the_situation_is_ready", "seed story", "80");
  came_out("index_situation_for_search", "seed records", "72");
  came_out("open_tour_situation", "seed records", "55");
  if (differs) {
    seed_call("send_welcome_message", "seed story", "90");
  } else {
    seed_call("notify_owner", "seed story", "94");
  }
  seed_call("check_bloom_reads_only_bloom", "seed story", "101", () => {
    log_rule_refused_for_request(
      "seed_reads_only_its_own_business",
      "Bloom cannot read Bob's situation.",
      "104",
    );
  });
  if (shape === 4) {
    went_in("wait_for_owner_reply", "seed records", "112");
    return { outcome: "stopped" };
  }
  seed_call("close_tour_situation", "seed records", "120", () => {
    log_field_changed_on_situation("situation_status", differs ? "waiting" : "open", "closed", "123");
  });
  came_out("run_tour_story", "seed story", "10");
  return { outcome: "finished" };
}

/** The seed stories, and how one attempt of each is recorded. */
const SEED_STORY_RUNS: Record<string, (attempt_number_for_thing: number) => SeedRunEnding> = {
  [LAPTOP_HOME_VISUAL_SEED_THING_NAME]: (attempt_number_for_thing) => {
    record_seed_story_run(attempt_number_for_thing);
    return { outcome: "finished" };
  },
  [WHITEBOARD_TOUR_SEED_THING_NAME]: record_whiteboard_tour_attempt,
};

export function whether_thing_is_a_seed_story(thing_name: string): boolean {
  return Object.prototype.hasOwnProperty.call(SEED_STORY_RUNS, thing_name);
}

/**
 * One attempt of a seed story, through the starters' ceremony: begin (attempt number, recording
 * key, recording context), the story's calls through the real recorder, then `run ended` with the
 * story's ending, sent to the attempt's run store.
 */
export async function run_one_seed_story_attempt(
  env: StartTier1AgainEnv & { RUN_STORE: DurableObjectNamespace },
  thing_name: string,
  how_started: string,
  keep_going_after_reply?: (rest_of_the_run: Promise<unknown>) => void,
): Promise<SeedOneFinishedTier1AttemptResult> {
  const record_one_attempt = SEED_STORY_RUNS[thing_name];
  if (!record_one_attempt) {
    throw new Error(`${thing_name} is not a seed story.`);
  }
  const ceremony_env = {
    ...env,
    DEV_LOG_SERVICE:
      env.DEV_LOG_SERVICE ??
      run_store_append_dev_log_binding_for_laptop_visual_seed(env),
  };
  const started = await start_tier_1_thing_again_from_workbench(ceremony_env, {
    thing_name,
    how_started,
    keep_going_after_reply,
    work_body: async (ceremony) => {
      // A seed story that fails while recording still ends, as an error, so it never stays running.
      let ending: SeedRunEnding;
      try {
        ending = record_one_attempt(ceremony.attempt_number_for_thing);
      } catch (error) {
        ending = { outcome: "error", error_message: error instanceof Error ? error.message : String(error) };
      }
      await end_tier_1_watched_recording_with_outcome(ceremony_env, ending);
    },
  });
  return {
    seeded: true,
    thing_name: started.thing_name,
    recording_key: started.recording_key,
    attempt_number_for_thing: started.attempt_number_for_thing,
  };
}

/** The laptop seed route: one more attempt of the first seed story. */
export async function seed_one_finished_tier_1_attempt_for_laptop_home_visual(
  env: StartTier1AgainEnv & { RUN_STORE: DurableObjectNamespace },
): Promise<SeedOneFinishedTier1AttemptResult> {
  return run_one_seed_story_attempt(env, LAPTOP_HOME_VISUAL_SEED_THING_NAME, "laptop_home_visual_seed");
}
