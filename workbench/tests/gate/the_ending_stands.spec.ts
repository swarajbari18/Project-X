/**
 * S4 (low_level_spec.md :1424): the ending stands, when `finished` and `stopped` are sent at the
 * same moment, 50 times.
 *
 * Law, low_level_spec.md:
 *  - RS10 (:438): "The run store accepts one `run ended` for each run. The first one stored
 *    stands. A second one is answered "already ended", with the stored outcome, and changes
 *    nothing. After it, later lines are answered 200 with `run_closed: true`, are not kept, and
 *    are counted."
 *  - S4 (:1424): "Send `finished` and `stopped` at the same moment, 50 times | Read the store,
 *    the page and the terminal | Exactly one ending each time; page, terminal and store agree |
 *    Yes | The last one wins".
 *  - DL18 (:254): "The first ending stands, and a later one is ignored. ... An attempt already
 *    listed as `finished` stays so, and nothing stored is rewritten."
 *
 * Each round is one run: an attempt row, one open call, then at the same moment the runner's
 * `run ended: finished` (the run store's own append path) and the page's Stop press (the stop
 * route, which writes `run ended: stopped` itself). Then the store, the strip's state word and
 * the stop answer are read and must agree on the one ending.
 *
 * The broken version is made in memory by the gate's broken-version runner, from the helper's
 * own list: it switches the run store's existing gate fault `keep_the_second_ending` on, so the
 * second ending replaces the first. This spec reads `wanted` from the binding and runs each row
 * through `run_one_row_with_its_broken_version`, as the other broken-version rows do.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { a_line } from "./harness_for_run_store_rows";
import {
  append_lines_to_run_store,
  poll_the_run_tab,
  record_an_attempt_row,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";
import { press_stop, the_stored_endings } from "./stopping_a_stuck_story";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import {
  assert_one_ending_stands,
  HOW_MANY_ROUNDS_OF_THE_RACE_AT_ONCE,
  HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE,
  type OneRoundOfTwoEndings,
} from "./the_ending_stands_and_later_lines";

const gate_env = env as unknown as GateEnvForStoryOnHomeRows;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/** One round: seed a running attempt, then race the two endings of one run at the same moment. */
async function send_the_two_endings_at_once(
  round: number,
): Promise<OneRoundOfTwoEndings> {
  const recording_key = `S4-the-ending-stands-${round}`;
  await record_an_attempt_row(gate_env, {
    thing_name: `S4-the-ending-stands-${round}`,
    recording_key,
    started_at: new Date(Date.UTC(2026, 11, 22, 0, round)).toISOString(),
  });
  const seeded = await append_lines_to_run_store(gate_env, recording_key, [
    a_line({ number: 1, moment: "function_went_in", call: "1", called_by: "0", position: "0" }),
  ]);
  if (!seeded.ok) {
    throw new Error(
      `S4: seeding the open call of round ${round} failed (${seeded.status}: ${await seeded.text()}).`,
    );
  }

  // At the same moment: the runner's finished ending and the person's Stop.
  const [finished_delivery, stop_press] = await Promise.all([
    append_lines_to_run_store(gate_env, recording_key, [
      a_line({
        number: 2,
        moment: "run ended",
        call: "0",
        called_by: "0",
        position: "0",
        data: { outcome: "finished" },
      }),
    ]),
    press_stop(gate_env, { recording_key }),
  ]);
  if (!finished_delivery.ok) {
    throw new Error(
      `S4: the finished ending of round ${round} was refused (${finished_delivery.status}: ${await finished_delivery.text()}).`,
    );
  }
  if (!stop_press.ok) {
    throw new Error(
      `S4: the Stop of round ${round} was refused (${stop_press.status}: ${await stop_press.text()}).`,
    );
  }
  const finished_answer = (await finished_delivery.json()) as {
    run_closed?: boolean;
    stored_outcome?: string;
  };
  const stop_answer = (await stop_press.json()) as {
    stopped?: boolean;
    outcome?: string;
  };
  const strip = (await poll_the_run_tab(gate_env, recording_key))
    .run_strip_screen_slice;
  return {
    round,
    recording_key,
    stored_endings: await the_stored_endings(gate_env, recording_key),
    finished_answer: {
      run_closed: finished_answer.run_closed === true,
      stored_outcome:
        typeof finished_answer.stored_outcome === "string"
          ? finished_answer.stored_outcome
          : null,
    },
    stop_answer: {
      stopped: stop_answer.stopped === true,
      outcome: typeof stop_answer.outcome === "string" ? stop_answer.outcome : null,
    },
    strip_state_word: strip?.state_word ?? null,
  };
}

/** The law's 50 races, a few at a time; every round has its own run. */
async function send_all_fifty_races(): Promise<OneRoundOfTwoEndings[]> {
  const rounds: OneRoundOfTwoEndings[] = [];
  for (
    let first = 0;
    first < HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE;
    first += HOW_MANY_ROUNDS_OF_THE_RACE_AT_ONCE
  ) {
    const batch = Array.from(
      {
        length: Math.min(
          HOW_MANY_ROUNDS_OF_THE_RACE_AT_ONCE,
          HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE - first,
        ),
      },
      (_, offset) => first + offset,
    );
    rounds.push(
      ...(await Promise.all(batch.map((round) => send_the_two_endings_at_once(round)))),
    );
  }
  return rounds;
}

describe("the ending stands", () => {
  it(
    "S4: fifty times, finished and stopped at the same moment leave exactly one ending, and the store, the page and the terminal agree",
    async () => {
      let rounds: OneRoundOfTwoEndings[] = [];
      await run_one_row_with_its_broken_version(wanted, {
        prepare: async () => {
          rounds = await send_all_fifty_races();
        },
        expect_the_row: async () => {
          if (rounds.length !== HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE) {
            throw new Error(
              `S4: the row sends the two endings ${HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE} times, but ${rounds.length} round(s) were read.`,
            );
          }
          for (const round of rounds) {
            assert_one_ending_stands(round);
          }
        },
      });
    },
    300_000,
  );
});
