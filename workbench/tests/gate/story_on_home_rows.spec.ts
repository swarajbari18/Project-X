/**
 * 10.3-seed-runs-end, 10.3-ending-not-known, T16 and 10.3-files-filter: a story's ending on
 * Home, and the filter line above the rows.
 *
 * Law, low_level_spec.md:
 *  - DL18 (:254): "`run ended` closes a tier 1 run with `finished`, `error` or `stopped`; a
 *    `run ended` whose outcome is none of the three is kept, ends the run, and shows
 *    `ending not known`. ... The first ending stands, and a later one is ignored. ... An
 *    attempt whose run has no `run ended` line stays `running` after any restart ... An
 *    attempt already listed as `finished` stays so, and nothing stored is rewritten."
 *  - screen 3.27 (:1599): a finished attempt shows no word about its ending; another ending
 *    shows one word in an outlined label: "error", "stopped", "no ending record" or
 *    "ending not known".
 *  - screen 6.1 item 1 (:1674): the run strip's one state word; a finished run shows
 *    "finished".
 *  - screen 3.1 (:1556): "There are three choices, written side by side: 'what ran today',
 *    'all stories' and 'other tests'. ... Until piece 10.3 the line also offers 'files' ...
 *    piece 10.3 removes it, and 10.3-files-filter fails until then."
 *  - T16 (:1413): "End a story twice | Read the stored `run ended` | The first outcome stays
 *    | Yes | The second overwrites it".
 *  - RS10 (:438): "The run store accepts one `run ended` for each run. The first one stored
 *    stands. A second one is answered 'already ended', with the stored outcome, and changes
 *    nothing. After it, later lines are answered 200 with `run_closed: true`, are not kept,
 *    and are counted."
 *  - "Which runs are kept" (:1919-1924): "A seed story attempt ... is ordinary watched code:
 *    its lines travel through `DEV_LOG_SERVICE` like any watched program's ... it never
 *    passes `stopped` to the starter, and it ends with `run ended` ... In piece 10.3 the seed
 *    makes attempt 1 of each seed story, ending `finished`".
 *
 * Piece rows: implementation_pieces.md :890 (10.3-seed-runs-end) and :896 (10.3-files-filter).
 *
 * Every fault switch is looked up at run time, so a row whose switch is not written yet fails
 * with its own words, never with a module-load crash.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import * as the_run_store_append_module from "../../run_store/append_tier_1_line_rows_to_sqlite";
import * as the_home_rows_module from "../../workbench_program/filter_home_rows_for_shown_calendar_day_and_row_filter";
import * as the_seed_module from "../../workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import * as the_screen_payload_module from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import workbenchProgram from "../../workbench_program/serve_workbench_program_worker";
import type { HomeTileForPage } from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import { a_line } from "./harness_for_run_store_rows";
import {
  a_fault_switch_named,
  append_lines_to_run_store,
  draw_home_html,
  poll_home,
  poll_the_run_tab,
  read_one_attempt_row,
  read_run_store_lines,
  record_an_attempt_row,
  the_broken_version_must_fail_by_the_rows_own_words,
  the_latest_tile_of_thing,
  the_tile_of_attempt,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";

const gate_env = env as unknown as GateEnvForStoryOnHomeRows;

const SEED_ROUTE =
  "http://bench.test/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual";

/** The two seed stories, named as the law names them (:1924). */
const SEED_STORIES = [
  "laptop_home_visual_seed_story",
  "whiteboard_tour_seed_story",
] as const;

/** The seed story whose attempt shape is finished on every attempt, for the broken versions. */
const ALWAYS_FINISHED_SEED_STORY = "laptop_home_visual_seed_story";

/** Calls the seed route through the workbench program's own handler. */
async function call_the_seed_route(seed_env: unknown): Promise<void> {
  let response: Response;
  try {
    response = await workbenchProgram.fetch(
      new Request(SEED_ROUTE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
      seed_env as never,
    );
  } catch (error) {
    throw new Error(
      `10.3-seed-runs-end: the seed route did not answer: ${error instanceof Error ? error.message : String(error)}.`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `10.3-seed-runs-end: the seed route failed (${response.status}: ${await response.text()}).`,
    );
  }
}

/** The newest attempt of each seed story, read from Home. */
async function the_newest_seed_attempts(options: {
  expect_attempt_1: boolean;
  stories?: readonly string[];
}): Promise<Array<{ story: string; tile: HomeTileForPage }>> {
  const answer = await poll_home(gate_env);
  const attempts: Array<{ story: string; tile: HomeTileForPage }> = [];
  for (const story of options.stories ?? SEED_STORIES) {
    const tile = the_latest_tile_of_thing(answer, story, "10.3-seed-runs-end");
    if (options.expect_attempt_1 && tile.attempt_number_for_thing !== 1) {
      throw new Error(
        `10.3-seed-runs-end: the seed route must make attempt 1 of ${story}; Home shows attempt ${tile.attempt_number_for_thing}.`,
      );
    }
    attempts.push({ story, tile });
  }
  return attempts;
}

/**
 * The pieces row's check: each attempt shows its ending (never running), the stored run's last
 * line is `run ended` with outcome `finished`, its lines came through `DEV_LOG_SERVICE`, and
 * the starter was never given `stopped`.
 */
async function each_seed_attempt_shows_its_ending(
  deliveries: readonly string[],
  options: { expect_attempt_1: boolean; stories?: readonly string[] },
): Promise<void> {
  for (const { story, tile } of await the_newest_seed_attempts(options)) {
    const attempt = tile.attempt_number_for_thing;
    if (tile.whether_running) {
      throw new Error(
        `10.3-seed-runs-end: the attempt shows running (${story}, attempt ${attempt}); a seed story ends with \`run ended\`, so Home must show its ending, never running.`,
      );
    }
    if (tile.outcome_word !== null) {
      throw new Error(
        `10.3-seed-runs-end: the attempt's ending word is ${JSON.stringify(tile.outcome_word)} (${story}, attempt ${attempt}); attempt 1 of each seed story ends finished, and a finished attempt shows no word about its ending (screen 3.27).`,
      );
    }
    const lines = await read_run_store_lines(gate_env, tile.recording_key);
    const last = lines[lines.length - 1];
    if (!last) {
      throw new Error(
        `10.3-seed-runs-end: the stored run is empty (${story}, attempt ${attempt}, recording key ${tile.recording_key}); it must end with \`run ended\`.`,
      );
    }
    if (last.moment !== "run ended") {
      throw new Error(
        `10.3-seed-runs-end: the stored run's last line is ${JSON.stringify(String(last.moment))} (${story}, attempt ${attempt}); it must be \`run ended\`.`,
      );
    }
    const outcome = (last.data as Record<string, unknown> | undefined)?.outcome;
    if (outcome !== "finished") {
      throw new Error(
        `10.3-seed-runs-end: the stored run ended outcome is ${JSON.stringify(outcome ?? null)} (${story}, attempt ${attempt}); it must be finished, because the starter was never given stopped.`,
      );
    }
    if (!deliveries.includes(tile.recording_key)) {
      throw new Error(
        `10.3-seed-runs-end: the lines did not come through DEV_LOG_SERVICE (${story}, attempt ${attempt}, recording key ${tile.recording_key}); no delivery carried its recording key, and a seed story's lines travel through DEV_LOG_SERVICE like any watched program's.`,
      );
    }
    const strip = (await poll_the_run_tab(gate_env, tile.recording_key))
      .run_strip_screen_slice;
    if (!strip) {
      throw new Error(
        `10.3-seed-runs-end: the run tab drew no strip (${story}, attempt ${attempt}); screen 6.1 has one state word for the run.`,
      );
    }
    if (strip.state_word !== "finished") {
      throw new Error(
        `10.3-seed-runs-end: the run tab shows ${JSON.stringify(strip.state_word)} (${story}, attempt ${attempt}); a finished run shows finished (screen 6.1).`,
      );
    }
  }
}

describe("a story's ending on Home, and the filter line above the rows", () => {
  it("10.3-seed-runs-end: each seed story's attempt 1 shows its ending, finished, through DEV_LOG_SERVICE, never stopped", async () => {
    // The lines the seed sends, by recording key: the seed's own deliveries, not the poll's.
    const deliveries: string[] = [];
    const seed_env = {
      ...gate_env,
      DEV_LOG_SERVICE: {
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          const request =
            input instanceof Request ? input : new Request(String(input), init);
          const for_reading = request.clone();
          try {
            const envelope = (await for_reading.json()) as {
              recording?: { recording_key_for_tier_1?: string };
            };
            deliveries.push(
              String(envelope.recording?.recording_key_for_tier_1 ?? ""),
            );
          } catch {
            deliveries.push("");
          }
          return gate_env.DEV_LOG_SERVICE.fetch(request);
        },
      },
    };

    await call_the_seed_route(seed_env);
    await each_seed_attempt_shows_its_ending(deliveries, {
      expect_attempt_1: true,
    });

    const switch_the_seed_fault = a_fault_switch_named(
      the_seed_module,
      "switch_the_seed_fault_for_one_gate_row",
      "10.3-seed-runs-end",
    );
    const broken_versions = [
      {
        the_fault: "append_to_the_run_store_directly",
        in_words: "the seed appending to the run store directly",
      },
      {
        the_fault: "pass_stopped_to_the_starter",
        in_words: "the seed passing stopped to the starter",
      },
    ] as const;
    for (const broken_version of broken_versions) {
      await the_broken_version_must_fail_by_the_rows_own_words({
        row_id: "10.3-seed-runs-end",
        switch_the_fault: switch_the_seed_fault,
        the_fault: broken_version.the_fault,
        the_broken_version_in_words: broken_version.in_words,
        holds: async () => {
          await call_the_seed_route(seed_env);
          // The whiteboard tour's later attempts take other shapes (error, stopped), so the
          // broken version is proved on the seed story that finishes on every attempt.
          await each_seed_attempt_shows_its_ending(deliveries, {
            expect_attempt_1: false,
            stories: [ALWAYS_FINISHED_SEED_STORY],
          });
        },
        first_words_of_the_rows_own_failures: [
          "10.3-seed-runs-end: the seed route",
          "10.3-seed-runs-end: Home must show an attempt",
          "10.3-seed-runs-end: the attempt shows running",
          "10.3-seed-runs-end: the attempt's ending word",
          "10.3-seed-runs-end: the stored run is empty",
          "10.3-seed-runs-end: the stored run's last line",
          "10.3-seed-runs-end: the stored run ended outcome",
          "10.3-seed-runs-end: the lines did not come through DEV_LOG_SERVICE",
          "10.3-seed-runs-end: the run tab",
        ],
      });
    }
  });

  it("10.3-ending-not-known: an unknown ending says ending not known, a missing ending stays running, a finished row stays finished", async () => {
    const day = "2026-12-22";

    /* (a) A stored ending whose outcome is none of the three. */
    const unknown_thing = "10.3-ending-not-known-unknown-ending";
    const unknown_key = "ending-not-known-unknown-ending";
    await record_an_attempt_row(gate_env, {
      thing_name: unknown_thing,
      recording_key: unknown_key,
      started_at: `${day}T00:00:00.000Z`,
    });
    const unknown_append = await append_lines_to_run_store(
      gate_env,
      unknown_key,
      [
        a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
        a_line({
          number: 2,
          moment: "run ended",
          call: "0",
          position: "0",
          data: { outcome: "vanished" },
        }),
      ],
    );
    if (!unknown_append.ok) {
      throw new Error("10.3-ending-not-known: seeding the unknown ending failed.");
    }
    const check_the_unknown_ending = async (): Promise<void> => {
      const answer = await poll_home(gate_env, { calendar_day_key: day });
      const tile = the_tile_of_attempt(
        answer,
        unknown_thing,
        unknown_key,
        "10.3-ending-not-known",
      );
      if (tile.whether_running) {
        throw new Error(
          "10.3-ending-not-known: the row is shown running although its stored ending came; a run ended line ends the run (DL18).",
        );
      }
      if (tile.outcome_word !== "ending not known") {
        throw new Error(
          `10.3-ending-not-known: the Home tile must show "ending not known" for a stored outcome that is none of finished, error or stopped; it shows ${JSON.stringify(tile.outcome_word)}${tile.outcome_word === "finished" ? " (never finished)" : ""}.`,
        );
      }
      const html = draw_home_html(
        answer.home_screen_slice!,
        day,
        "what_ran_this_day",
      );
      if (
        !html.includes(
          '<span class="state-word is-outlined">ending not known</span>',
        )
      ) {
        throw new Error(
          '10.3-ending-not-known: the drawn Home tile must show "ending not known" in an outlined word (screen 3.27); the drawn page has no such word.',
        );
      }
    };
    await check_the_unknown_ending();

    /* (b) An attempt row with no ending line. */
    const running_thing = "10.3-ending-not-known-no-ending-line";
    const running_key = "ending-not-known-no-ending-line";
    await record_an_attempt_row(gate_env, {
      thing_name: running_thing,
      recording_key: running_key,
      started_at: `${day}T00:00:01.000Z`,
    });
    // The run-store object exists (some of the run was kept), but no `run ended` line does.
    const running_append = await append_lines_to_run_store(
      gate_env,
      running_key,
      [a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" })],
    );
    if (!running_append.ok) {
      throw new Error("10.3-ending-not-known: seeding the run without an ending failed.");
    }
    const check_the_row_with_no_ending_line = async (): Promise<void> => {
      for (const poll_round of [1, 2]) {
        const answer = await poll_home(gate_env, { calendar_day_key: day });
        const tile = the_tile_of_attempt(
          answer,
          running_thing,
          running_key,
          "10.3-ending-not-known",
        );
        if (!tile.whether_running) {
          throw new Error(
            `10.3-ending-not-known: the row is shown ended on poll ${poll_round}${tile.outcome_word ? ` as ${JSON.stringify(tile.outcome_word)}` : ""} although its run has no run ended line; it stays running after any restart (DL18), and a person can still stop it.`,
          );
        }
      }
    };
    await check_the_row_with_no_ending_line();

    /* (c) An attempt row already stored as finished. */
    const finished_thing = "10.3-ending-not-known-finished-row";
    const finished_key = "ending-not-known-finished-row";
    await record_an_attempt_row(gate_env, {
      thing_name: finished_thing,
      recording_key: finished_key,
      started_at: `${day}T00:00:02.000Z`,
    });
    const finished_append = await append_lines_to_run_store(
      gate_env,
      finished_key,
      [
        a_line({
          number: 1,
          moment: "run ended",
          call: "0",
          position: "0",
          data: { outcome: "finished" },
        }),
      ],
    );
    if (!finished_append.ok) {
      throw new Error("10.3-ending-not-known: seeding the finished row failed.");
    }
    const check_the_finished_row_stays_finished = async (): Promise<void> => {
      for (const poll_round of [1, 2]) {
        const answer = await poll_home(gate_env, { calendar_day_key: day });
        const tile = the_tile_of_attempt(
          answer,
          finished_thing,
          finished_key,
          "10.3-ending-not-known",
        );
        if (tile.whether_running || tile.outcome_word !== null) {
          throw new Error(
            `10.3-ending-not-known: a row already finished must stay finished and show no word about its ending; poll ${poll_round} shows running ${tile.whether_running} with word ${JSON.stringify(tile.outcome_word)}.`,
          );
        }
        const stored = await read_one_attempt_row(gate_env, finished_key);
        if (stored?.outcome !== "finished") {
          throw new Error(
            `10.3-ending-not-known: nothing stored is rewritten; the catalog row's outcome is ${JSON.stringify(stored?.outcome ?? null)} after poll ${poll_round}, not finished.`,
          );
        }
      }
    };
    await check_the_finished_row_stays_finished();


    const switch_the_ending_word_fault = a_fault_switch_named(
      the_home_rows_module,
      "switch_the_ending_word_fault_for_one_gate_row",
      "10.3-ending-not-known",
    );
    const broken_versions = [
      {
        the_fault: "unknown_shows_finished",
        in_words: "an unknown ending shown as finished",
        holds: check_the_unknown_ending,
        first_words: [
          "10.3-ending-not-known: Home must show",
          "10.3-ending-not-known: the Home tile must show",
          "10.3-ending-not-known: the drawn Home tile",
        ],
      },
      {
        the_fault: "no_ending_line_ends_the_run",
        in_words: "a row with no ending line shown as ended",
        holds: check_the_row_with_no_ending_line,
        first_words: [
          "10.3-ending-not-known: the row is shown ended",
        ],
      },
    ] as const;
    for (const broken_version of broken_versions) {
      await the_broken_version_must_fail_by_the_rows_own_words({
        row_id: "10.3-ending-not-known",
        switch_the_fault: switch_the_ending_word_fault,
        the_fault: broken_version.the_fault,
        the_broken_version_in_words: broken_version.in_words,
        holds: broken_version.holds,
        first_words_of_the_rows_own_failures: broken_version.first_words,
      });
    }
  });

  it("T16: ending a story twice keeps the first ending, and the second is answered already ended", async () => {
    const end_the_story_twice = async (run_name: string): Promise<void> => {
      const stub = gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(run_name));
      const first = await stub.fetch("https://run-store/append", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recording_key: run_name,
          program: "gate-program-",
          part: "Gate",
          build: "gate-build",
          places: [],
          hangs_under: { call: "0", position: 0 },
          lines: [
            a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
            a_line({
              number: 2,
              moment: "run ended",
              call: "0",
              position: "0",
              data: { outcome: "finished" },
            }),
          ],
          values: [],
        }),
      });
      if (!first.ok) {
        throw new Error(`T16: the first delivery was refused (${first.status}).`);
      }
      const first_answer = (await first.json()) as { run_closed?: boolean };
      if (first_answer.run_closed === true) {
        throw new Error(
          "T16: the first run ended must be stored, not answered already ended.",
        );
      }
      const second = await stub.fetch("https://run-store/append", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recording_key: run_name,
          program: "gate-program-",
          part: "Gate",
          build: "gate-build",
          places: [],
          hangs_under: { call: "0", position: 0 },
          lines: [
            a_line({
              number: 3,
              moment: "run ended",
              call: "0",
              position: "0",
              data: { outcome: "stopped" },
            }),
          ],
          values: [],
        }),
      });
      if (!second.ok) {
        throw new Error(
          `T16: the second ending must be answered 200, with already ended; it was answered ${second.status}.`,
        );
      }
      const second_answer = (await second.json()) as {
        run_closed?: boolean;
        stored_outcome?: string;
        later_lines_not_kept?: number;
      };

      const stored = await read_run_store_lines(gate_env, run_name);
      const ending_outcomes = stored
        .filter((line) => String(line.moment) === "run ended")
        .map((line) =>
          String((line.data as Record<string, unknown> | undefined)?.outcome ?? ""),
        );
      if (ending_outcomes.join(",") !== "finished") {
        throw new Error(
          `T16: the first outcome stays, so the stored run ended rows must hold only finished; they hold ${JSON.stringify(ending_outcomes)}.`,
        );
      }
      if (second_answer.run_closed !== true) {
        throw new Error(
          `T16: the second ending must be answered already ended (run_closed true); the answer is ${JSON.stringify(second_answer)}.`,
        );
      }
      if (second_answer.stored_outcome !== "finished") {
        throw new Error(
          `T16: the second ending's answer must carry the stored outcome finished; it says ${JSON.stringify(second_answer.stored_outcome ?? null)}.`,
        );
      }
      if (second_answer.later_lines_not_kept !== 1) {
        throw new Error(
          `T16: the lines after the ending are not kept and are counted (RS10); the answer counts ${JSON.stringify(second_answer.later_lines_not_kept ?? null)}, not 1.`,
        );
      }
    };

    await end_the_story_twice("T16-the-first-ending-stands");
    const switch_the_run_store_ending_fault = a_fault_switch_named(
      the_run_store_append_module,
      "switch_the_run_store_ending_fault_for_one_gate_row",
      "T16",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "T16",
      switch_the_fault: switch_the_run_store_ending_fault,
      the_fault: "keep_the_second_ending",
      the_broken_version_in_words: "the second ending overwriting the first",
      holds: () => end_the_story_twice("T16-the-first-ending-stands-broken"),
      first_words_of_the_rows_own_failures: [
        "T16: the first outcome stays",
        "T16: the second ending must be answered already ended",
        "T16: the second ending's answer must carry the stored outcome",
        "T16: the lines after the ending are not kept",
      ],
    });
  });

  it("10.3-files-filter: Home's filter line offers exactly what ran today, all stories and other tests", async () => {
    const read_the_filter_line = async (): Promise<void> => {
      // Home as it opens: today's day line, the filter in use.
      const answer = await poll_home(gate_env);
      const choices = answer.home_screen_slice?.filter_choices;
      if (!choices) {
        throw new Error(
          "10.3-files-filter: Home's answer must carry the filter line; it carries none.",
        );
      }
      const words = choices.map((choice) => choice.words);
      const expected = ["what ran today", "all stories", "other tests"];
      if (words.length !== 3 || words.join("|") !== expected.join("|")) {
        throw new Error(
          `10.3-files-filter: the filter line must offer exactly ${expected.map((word) => JSON.stringify(word)).join(", ")}; it offers ${JSON.stringify(words)}.`,
        );
      }
      if (choices.some((choice) => choice.filter_key === "files" || choice.words === "files")) {
        throw new Error(
          '10.3-files-filter: the filter line must not offer a files choice; screen 3.1 says piece 10.3 removes it, because it can never show a row.',
        );
      }
      const html = draw_home_html(
        answer.home_screen_slice!,
        answer.home_screen_slice!.shown_day_key,
        "what_ran_this_day",
      );
      if (html.includes('data-filter-key="files"')) {
        throw new Error(
          "10.3-files-filter: the drawn filter line still has a files choice.",
        );
      }
    };
    await read_the_filter_line();
    const switch_the_home_filter_fault = a_fault_switch_named(
      the_screen_payload_module,
      "switch_the_home_filter_fault_for_one_gate_row",
      "10.3-files-filter",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "10.3-files-filter",
      switch_the_fault: switch_the_home_filter_fault,
      the_fault: "draw_the_files_choice",
      the_broken_version_in_words: "the files choice drawn",
      holds: read_the_filter_line,
      first_words_of_the_rows_own_failures: [
        "10.3-files-filter: the filter line must offer exactly",
        "10.3-files-filter: the filter line must not offer a files choice",
        "10.3-files-filter: the drawn filter line",
      ],
    });
  });
});
