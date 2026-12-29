import { append_tier_1_batch_to_run_store } from "../dev_log_service/append_tier_1_batch_to_run_store";
import {
  run_call_inside_its_frame,
  run_generator_call_inside_its_frame,
} from "../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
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

/**
 * The fault a gate row switches on to prove its check: the seed's real ceremony with one thing
 * changed, either appending to the run store directly instead of sending through
 * DEV_LOG_SERVICE, or passing `stopped` to the starter. Only a gate row calls this.
 */
export type SeedFaultForOneGateRow =
  | "none"
  | "append_to_the_run_store_directly"
  | "pass_stopped_to_the_starter";

let seed_fault_for_one_gate_row: SeedFaultForOneGateRow = "none";

export function switch_the_seed_fault_for_one_gate_row(
  fault: SeedFaultForOneGateRow,
): void {
  seed_fault_for_one_gate_row = fault;
}

export type SeedOneFinishedTier1AttemptResult = {
  seeded: true;
  thing_name: string;
  recording_key: string;
  attempt_number_for_thing: number;
};

/**
 * Used only by a gate row's fault: route /batch to the same append door the real log
 * service uses for tier 1, so the row can prove that a seed which skips DEV_LOG_SERVICE is
 * caught. The seed's real path never falls back to the run store.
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
      const recording_key = envelope.recording.recording_key_for_tier_1;
      if (!recording_key) {
        return new Response(
          "Laptop visual seed flush needs a tier-1 recording key.",
          { status: 400 },
        );
      }
      const append = await append_tier_1_batch_to_run_store(env, envelope);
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

/**
 * One call: it goes in, the work inside it runs inside its frame, and it comes out. The call is
 * opened and closed only by the frame helper, so call numbers, callers and order are the ones
 * real watched code gets.
 */
function seed_call(name: string, part: string, _where: string, inside?: () => void): void {
  run_call_inside_its_frame(
    { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
    0,
    name,
    undefined,
    false,
    () => [["part", part]],
    () => {
      inside?.();
    },
  );
}

/* ---------- the watched sample: a small class of the seed's own, made and changed ---------- */

/**
 * A small class of the seed's own, written as the mark step writes a watched class: its door is
 * a static `create` that checks its input, with a private constructor (PR17, :136), the
 * constructor's body is opened and closed by the runtime's constructor helpers, and the getter
 * and the setter run inside the runtime's own read and write helpers. Every line about it is
 * therefore made by the runtime, as marked code's are, and the seed writes no moment by hand.
 */
class SeedSituationRecord {
  status = "new";

  private constructor(status: string) {
    const born = run_call_inside_its_frame.begin_a_constructor(
      0,
      [["status", status]],
      new.target,
      "SeedSituationRecord",
    );
    let left_by_error = false;
    try {
      run_call_inside_its_frame.note_a_field_write(
        0,
        this,
        "status",
        true,
        false,
        (receiver, field) => {
          (receiver as Record<string, unknown>)[String(field)] = status;
        },
      );
    } catch (error) {
      left_by_error = true;
      throw error;
    } finally {
      run_call_inside_its_frame.finish_a_constructor(born, left_by_error, () => this);
    }
  }

  static create(status: string): SeedSituationRecord {
    check_the_status_is_a_word(status);
    return run_call_inside_its_frame.make_a_new_object(
      "SeedSituationRecord.create",
      "check_the_status_is_a_word",
      () => new SeedSituationRecord(status),
    );
  }

  get is_open(): boolean {
    return run_call_inside_its_frame.note_a_getter_read(0, this, () => this.status === "open");
  }

  set status_word(word: string) {
    run_call_inside_its_frame.note_a_setter_write(0, this, [["word", word]], () => {
      run_call_inside_its_frame.note_a_field_write(
        0,
        this,
        "status",
        true,
        false,
        (receiver, field) => {
          (receiver as Record<string, unknown>)[String(field)] = word;
        },
      );
    });
  }
}

/** The check the create runs before it makes the object: the status is a word. */
function check_the_status_is_a_word(status: string): void {
  if (typeof status !== "string" || status.trim() === "") {
    throw new Error("A situation record needs a status that is not empty.");
  }
}

/**
 * The seed story's watched sample, inside the open call: one object of the seed's own class is
 * made by its create door, its getter read, its setter written, one of its fields changed and
 * one local changed. Each line is made by the runtime's own change helper, as marked code's
 * would be, so the row is not vacuous and the seed writes no moment by hand.
 */
function seed_watched_sample_makes_an_object_and_changes_it(
  declaring_call_name: string,
): void {
  const situation = SeedSituationRecord.create("open");
  const whether_open = situation.is_open;
  situation.status_word = whether_open ? "closed" : "open";
  run_call_inside_its_frame.note_a_field_write(
    0,
    situation,
    "status",
    true,
    false,
    (receiver, field) => {
      (receiver as Record<string, unknown>)[String(field)] = "done";
    },
  );
  let changes = run_call_inside_its_frame.note_a_declared_local(
    0,
    "seed:changes",
    "changes",
    declaring_call_name,
    0,
  );
  changes = run_call_inside_its_frame.note_a_local_write(
    0,
    "seed:changes",
    "changes",
    declaring_call_name,
    () => changes + 1,
    () => changes,
  );
  void changes;
}

/**
 * A made-up story run, recorded the way real code records it, with what the run page draws:
 * three parts of the workbench's own seed code; the story part entered a second time (a second
 * area, screen §7.17); seven calls in a row to one function (a pile, §9.8) on odd attempts and
 * four separate calls on even ones. The attempt number shapes the run, so two seeded attempts
 * differ and compare has marks to show.
 */
function record_seed_story_run(attempt_number_for_thing: number): void {
  const odd = attempt_number_for_thing % 2 === 1;
  const customers = odd ? 7 : 4;
  seed_call("run_seed_story", "seed story", "12", () => {
    seed_call("create_seed_businesses", "seed businesses", "30", () => {
      for (let index = 0; index < customers; index += 1) {
        seed_call("create_one_seed_customer", "seed businesses", "48");
      }
    });
    seed_call("save_seed_situation", "seed records", "61", () => {
      seed_watched_sample_makes_an_object_and_changes_it("save_seed_situation");
    });
    seed_call("read_seed_situation", "seed records", "75");
    seed_call("check_situation_belongs_to_business", "seed story", "90");
  });
}

/* ---------- the whiteboard tour: one story that shows every look the run page and compare have ---------- */

export const WHITEBOARD_TOUR_SEED_THING_NAME = "whiteboard_tour_seed_story";

/** The seed stories, in the order the seed route makes them. */
export const SEED_STORY_NAMES = [
  LAPTOP_HOME_VISUAL_SEED_THING_NAME,
  WHITEBOARD_TOUR_SEED_THING_NAME,
] as const;

type SeedRunEnding = { outcome: "finished" } | { outcome: "error"; error_message: string } | { outcome: "stopped" };

const THE_TOUR_ERROR_MESSAGE = "situation index is full: no room for situation S-7";

/**
 * The whiteboard tour. Its attempts take turns at four shapes, by attempt number:
 * 1, 5, 9…  finishes: four columns deep; three parts; the story part entered again from inside
 *           "seed records" (a second area); eight calls in a row (a pile).
 * 2, 6, 10… finishes differently: three calls instead of eight (not a pile); one call is not
 *           made; one call is made only here. Compare marks each.
 * 3, 7, 11… a call deep inside throws; the error leaves every call above it; the run ends in error.
 * 4, 8, 12… a call waits and never comes out; in this piece the run ends finished (the stopped
 *           shape belongs to piece 10.7 with S11).
 * Every call is opened and closed by the frame helper, so call numbers, callers and order are the
 * ones real watched code gets, and an error that leaves a call writes `threw` and then `came_out`
 * for every call it leaves. A call that never comes out is a generator call that is never
 * finished, which keeps no work open.
 */
function record_whiteboard_tour_attempt(attempt_number_for_thing: number): SeedRunEnding {
  const shape = ((attempt_number_for_thing - 1) % 4) + 1;
  if (shape === 4) {
    const the_story_that_waits = run_generator_call_inside_its_frame(
      { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
      0,
      "run_tour_story",
      undefined,
      false,
      () => [["part", "seed story"]],
      () => the_tour_story_that_waits_for_the_owner(),
    );
    the_story_that_waits.next();
    // The stopped shape belongs to piece 10.7 with S11, where a person stops it. The seed never
    // passes `stopped` to the starter in this piece, so the run ends finished with the waiting
    // call drawn as never came out.
    return { outcome: "finished" };
  }
  try {
    run_call_inside_its_frame(
      { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
      0,
      "run_tour_story",
      undefined,
      false,
      () => [["part", "seed story"]],
      () => run_the_steps_of_the_tour_story(shape),
    );
  } catch (error) {
    return { outcome: "error", error_message: error instanceof Error ? error.message : String(error) };
  }
  return { outcome: "finished" };
}

/** The tour story of shape 4: it runs its steps, then waits for the owner and is never resumed. */
function* the_tour_story_that_waits_for_the_owner(): Generator<string, void, undefined> {
  run_the_steps_of_the_tour_story(4);
  yield "waiting for the owner's reply";
}

/** A call that has gone in and is never resumed, so it never comes out. */
function* the_wait_that_is_never_resumed(): Generator<never, void, undefined> {
  // Nothing runs here: the generator is made, and never advanced.
}

/** What run_tour_story does, inside its own call. Shape 3 throws from the deepest call. */
function run_the_steps_of_the_tour_story(shape: number): void {
  const differs = shape === 2;
  seed_call("load_tour_businesses", "seed businesses", "22", () => {
    seed_watched_sample_makes_an_object_and_changes_it("load_tour_businesses");
    const settings = differs ? 3 : 8;
    for (let index = 0; index < settings; index += 1) {
      seed_call("read_one_business_setting", "seed businesses", "31");
    }
    seed_call("check_business_is_open", "seed businesses", "40");
  });
  seed_call("open_tour_situation", "seed records", "55", () => {
    seed_call("create_situation_record", "seed records", "61");
    seed_call("index_situation_for_search", "seed records", "72", () => {
      seed_call("tell_story_the_situation_is_ready", "seed story", "80", () => {
        if (shape === 3) {
          throw new Error(THE_TOUR_ERROR_MESSAGE);
        }
      });
    });
  });
  if (differs) {
    seed_call("send_welcome_message", "seed story", "90");
  } else {
    seed_call("notify_owner", "seed story", "94");
  }
  seed_call("check_bloom_reads_only_bloom", "seed story", "101");
  if (shape === 4) {
    run_generator_call_inside_its_frame(
      { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
      0,
      "wait_for_owner_reply",
      undefined,
      false,
      () => [["part", "seed records"]],
      () => the_wait_that_is_never_resumed(),
    );
    return;
  }
  seed_call("close_tour_situation", "seed records", "120");
}

/** The seed stories, and how one attempt of each is recorded. */
export const SEED_STORY_RUNS: Record<string, (attempt_number_for_thing: number) => SeedRunEnding> = {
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
  /* A seed story's lines travel through DEV_LOG_SERVICE like any watched program's: the seed
     never falls back to the run store. Only the gate row's fault puts the direct append back. */
  const ceremony_env = {
    ...env,
    ...(seed_fault_for_one_gate_row === "append_to_the_run_store_directly"
      ? { DEV_LOG_SERVICE: run_store_append_dev_log_binding_for_laptop_visual_seed(env) }
      : {}),
  } as StartTier1AgainEnv & { DEV_LOG_SERVICE: { fetch: typeof fetch } };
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
      await end_tier_1_watched_recording_with_outcome(
        ceremony_env,
        seed_fault_for_one_gate_row === "pass_stopped_to_the_starter"
          ? { outcome: "stopped" }
          : ending,
      );
    },
  });
  return {
    seeded: true,
    thing_name: started.thing_name,
    recording_key: started.recording_key,
    attempt_number_for_thing: started.attempt_number_for_thing,
  };
}

/**
 * The laptop seed route: one more attempt of each seed story, so Home shows attempt 1 of both.
 * Its answer is the first seed story's result, as the route has always answered.
 */
export async function seed_one_finished_tier_1_attempt_for_laptop_home_visual(
  env: StartTier1AgainEnv & { RUN_STORE: DurableObjectNamespace },
): Promise<SeedOneFinishedTier1AttemptResult> {
  let first: SeedOneFinishedTier1AttemptResult | undefined;
  for (const thing_name of SEED_STORY_NAMES) {
    const result = await run_one_seed_story_attempt(
      env,
      thing_name,
      "laptop_home_visual_seed",
    );
    first ??= result;
  }
  return first!;
}
