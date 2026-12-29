/**
 * S3, S7, S6, S5, S11 and 10.7-no-ending-record: stopping a stuck story from the page, and the
 * two ending words that must never be confused.
 *
 * Law, low_level_spec.md:
 *  - WR12 (:402, :472): "A story can be stopped from the terminal and from the page. Both use
 *    `POST /workbench/stop_story_run`, with the recording key or the id the terminal made for
 *    this start."
 *  - the stop order (:404-408): "1. The page shows "Stopping…". 2. The workbench program waits
 *    one second, so lines already held can arrive. 3. It writes `run ended: stopped` itself. It
 *    does not need the registrar, or the request that started the story. 4. The waiting story
 *    request notices the ending within one second and returns."
 *  - from the page (:413): "A running story's strip has a **Stop** button, left of "Notes". It
 *    reads "Stopping…" and cannot be pressed until the next answer. The run page then says
 *    "stopped", and the open call shows "never came out"."
 *  - the registrar is down (:415): "Stop still works."
 *  - the log service is down (:416): "Nothing can be stored. Stop answers "Could not stop: the
 *    log service is not running. Start it with `npm run workbench-on-laptop`." The run stays
 *    "running", and the button works again."
 *  - the workbench program was restarted (:417): "An old run still shown as running can be
 *    stopped in the same way."
 *  - pressed twice (:418): "One ending is stored. The second press gets the stored outcome."
 *  - RS10 (:438): "The run store accepts one `run ended` for each run. The first one stored
 *    stands. A second one is answered "already ended", with the stored outcome, and changes
 *    nothing."
 *  - S7 (:1427): "One ending; the second answer is "already ended: stopped"".
 *  - DL18 (:254): "No clock and no restart ever ends a run; only a person does, with the Stop
 *    button or from the terminal. ... An attempt whose run has no `run ended` line stays
 *    `running` after any restart, and a person can still stop it. Home shows `no ending record`
 *    only for an attempt row whose recording key has no run-store object at all once the
 *    component's door has answered: nothing of the run was ever kept. An attempt already
 *    listed as `finished` stays so, and nothing stored is rewritten."
 *  - screen §6.1 item 7 (:1680): "a running story's strip has a **Stop** button, left of
 *    "Notes". It reads "Stopping…" and cannot be pressed until the next answer (WR12). A
 *    temporary run has no Stop button."
 *  - screen §3.27 (:1599): an attempt that ended another way shows one word in an outlined
 *    label: "error", "stopped", "no ending record", or "ending not known".
 * Piece rows: implementation_pieces.md :1027-1057; 10.7-no-ending-record is the table row at
 * :1047.
 *
 * Every fault switch and page function is looked up at run time, so a row whose product text is
 * not written yet fails with its own words, never with a module-load crash.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import * as the_strip_module from "../../whiteboard/render_run_strip_from_tick_payload";
import { run_strip_html } from "../../whiteboard/render_run_strip_from_tick_payload";
import * as the_workbench_program_module from "../../workbench_program/serve_workbench_program_worker";
import {
  a_fault_switch_named,
  poll_home,
  poll_the_run_tab,
  read_one_attempt_row,
  record_an_attempt_row,
  the_broken_version_must_fail_by_the_rows_own_words,
  the_tile_of_attempt,
} from "./story_on_home_rows";
import {
  a_binding_that_cannot_be_reached,
  a_function_named,
  a_registrar_door_that_is_down,
  press_stop,
  seed_a_running_attempt,
  set_the_attempt_rows_outcome,
  the_button_in_the_strip,
  the_page_fetch,
  the_stored_endings,
  the_strip_must_show_stop_left_of_notes,
  type GateEnvForStopping,
} from "./stopping_a_stuck_story";

const gate_env = env as unknown as GateEnvForStopping;

/** The day every seeded attempt runs on, so Home shows its row. */
const DAY = "2026-12-22";

/** WR12 (:416), the log service down, word for word. */
const LOG_SERVICE_DOWN_WORDS =
  "Could not stop: the log service is not running. Start it with `npm run workbench-on-laptop`.";

/** The page's own press of the strip's Stop button: it keeps "Stopping…" until the answer. */
type PressStopOnTheStrip = (
  recording_key_for_tier_1: string,
  fetch_impl: (input: string, init?: RequestInit) => Promise<Response>,
) => Promise<Response>;

/** One running attempt of a row, with its own second of the day, so rows never share a key. */
async function seed_running_attempt(
  thing_name: string,
  recording_key: string,
  second: number,
): Promise<void> {
  await seed_a_running_attempt(gate_env, {
    thing_name,
    recording_key,
    started_at: `${DAY}T00:00:${String(second).padStart(2, "0")}.000Z`,
  });
}

/** The one stored ending, or the row's own words saying what the run store holds instead. */
async function the_one_stored_ending_must_be(
  recording_key: string,
  outcome: string,
  row_id: string,
  when: string,
): Promise<void> {
  const endings = await the_stored_endings(gate_env, recording_key);
  if (endings.join(",") !== outcome) {
    throw new Error(
      `${row_id}: ${when}, exactly one \`run ended: ${outcome}\` must be stored (RS10); the run store holds ${JSON.stringify(endings)}.`,
    );
  }
}

/** The open call of the seeded attempt, drawn as never came out after the ending. */
function the_open_call_must_show_never_came_out(
  answer: Awaited<ReturnType<typeof poll_the_run_tab>>,
  row_id: string,
): void {
  const open_call = answer.run_map_layout_slice?.layout.boxes.find(
    (box) => box.box_id === "1",
  );
  if (open_call?.ending?.kind !== "never_came_out") {
    throw new Error(
      `${row_id}: the open call must show "never came out" after the stop (WR12, :413; the drawn words of a call that never came out); its ending is ${JSON.stringify(open_call?.ending ?? null)}.`,
    );
  }
}

/**
 * WR12 (:413), from the page: the strip has Stop left of Notes; while the stop answer is
 * awaited the button reads "Stopping…" and cannot be pressed; the stop stores one
 * `run ended: stopped`; the run page says "stopped"; the open call shows "never came out".
 */
async function the_page_press_must_stop_the_run(
  recording_key: string,
): Promise<void> {
  const strip = (await poll_the_run_tab(gate_env, recording_key))
    .run_strip_screen_slice;
  if (!strip) {
    throw new Error(
      `S3: the run tab of ${recording_key} must draw a strip; it drew none.`,
    );
  }
  the_strip_must_show_stop_left_of_notes(run_strip_html(strip, ""), "S3");

  const press_stop_on_the_strip = a_function_named(
    the_strip_module,
    "press_stop_for_run_on_the_strip",
    "S3",
  ) as unknown as PressStopOnTheStrip;

  // The stop answer is held open: the page must say "Stopping…" while it is awaited.
  let release_the_stop_answer: () => void = () => {};
  const the_stop_answer_is_held = new Promise<void>((resolve) => {
    release_the_stop_answer = resolve;
  });
  const fetch_that_holds_the_stop_answer = async (
    input: string,
    init?: RequestInit,
  ): Promise<Response> => {
    await the_stop_answer_is_held;
    return the_page_fetch(gate_env)(input, init);
  };
  const the_press = press_stop_on_the_strip(
    recording_key,
    fetch_that_holds_the_stop_answer,
  );
  const while_awaited = run_strip_html(strip, "");
  const stopping = the_button_in_the_strip(while_awaited, "Stopping…");
  if (!stopping || !stopping.tag.includes("disabled")) {
    throw new Error(
      `S3: while the stop answer is awaited the Stop button must read "Stopping…" and cannot be pressed (disabled) (WR12, :405 and :413); the drawn strip is ${JSON.stringify(while_awaited)}.`,
    );
  }
  release_the_stop_answer();
  const stop_answer = await the_press;
  if (!stop_answer.ok) {
    throw new Error(
      `S3: pressing Stop must be accepted; the route answered ${stop_answer.status}: ${await stop_answer.text()}.`,
    );
  }
  await the_one_stored_ending_must_be(
    recording_key,
    "stopped",
    "S3",
    "after the page's Stop",
  );
  const after = await poll_the_run_tab(gate_env, recording_key);
  if (after.run_strip_screen_slice?.state_word !== "stopped") {
    throw new Error(
      `S3: the run page must then say "stopped" (WR12, :413); its strip says ${JSON.stringify(after.run_strip_screen_slice?.state_word ?? null)}.`,
    );
  }
  the_open_call_must_show_never_came_out(after, "S3");
}

/**
 * S7 (:1427, RS10): the first press stores the ending; the second press stores nothing and is
 * answered with the stored outcome, "already ended: stopped".
 */
async function pressed_twice_stores_one_ending(
  thing_name: string,
  recording_key: string,
  second: number,
): Promise<void> {
  await seed_running_attempt(thing_name, recording_key, second);
  const first = await press_stop(gate_env, { recording_key });
  if (!first.ok) {
    throw new Error(
      `S7: the first press of Stop must be accepted; the route answered ${first.status}: ${await first.text()}.`,
    );
  }
  const second_press = await press_stop(gate_env, { recording_key });
  const second_words = await second_press.text();
  await the_one_stored_ending_must_be(
    recording_key,
    "stopped",
    "S7",
    "after two presses within a moment",
  );
  if (!second_words.includes("already ended: stopped")) {
    throw new Error(
      `S7: the second press must get the stored outcome, "already ended: stopped" (:1427; RS10); it answered ${JSON.stringify(second_words)}.`,
    );
  }
}

/**
 * WR12 (:416), the log service down: the answer is the locked sentence, the run stays
 * "running", and the button works again once the log service is back.
 */
async function the_log_service_down_press(
  thing_name: string,
  recording_key: string,
  second: number,
): Promise<void> {
  await seed_running_attempt(thing_name, recording_key, second);
  const failed = await press_stop(
    { ...gate_env, DEV_LOG_SERVICE: a_binding_that_cannot_be_reached() },
    { recording_key },
  );
  const failed_words = await failed.text();
  if (!failed_words.includes(LOG_SERVICE_DOWN_WORDS)) {
    throw new Error(
      `S6: with the log service down, Stop must answer exactly ${JSON.stringify(LOG_SERVICE_DOWN_WORDS)} (WR12, :416); it answered ${JSON.stringify(failed_words)}.`,
    );
  }
  const strip = (await poll_the_run_tab(gate_env, recording_key))
    .run_strip_screen_slice;
  if (strip?.state_word !== "running") {
    throw new Error(
      `S6: the run must stay "running" when nothing could be stored (WR12, :416); the strip says ${JSON.stringify(strip?.state_word ?? null)}.`,
    );
  }
  const row = await read_one_attempt_row(gate_env, recording_key);
  if (row?.outcome !== null) {
    throw new Error(
      `S6: the attempt row must not be marked ended when nothing could be stored (WR12, :416); its outcome is ${JSON.stringify(row?.outcome ?? null)}.`,
    );
  }
  const endings = await the_stored_endings(gate_env, recording_key);
  if (endings.length !== 0) {
    throw new Error(
      `S6: nothing can be stored while the log service is down; the run store holds ${JSON.stringify(endings)}.`,
    );
  }
  const html = run_strip_html(strip, "");
  the_strip_must_show_stop_left_of_notes(html, "S6");
  if (the_button_in_the_strip(html, "Stop")?.tag.includes("disabled")) {
    throw new Error(
      `S6: after the failed stop the button must work again (WR12, :416); it is drawn disabled: ${JSON.stringify(html)}.`,
    );
  }
  // The page's own press, with the log service back: it must store the ending.
  const press_stop_on_the_strip = a_function_named(
    the_strip_module,
    "press_stop_for_run_on_the_strip",
    "S6",
  ) as unknown as PressStopOnTheStrip;
  const second_press = await press_stop_on_the_strip(
    recording_key,
    the_page_fetch(gate_env),
  );
  if (!second_press.ok) {
    throw new Error(
      `S6: after the log service is back, Stop must work; the route answered ${second_press.status}: ${await second_press.text()}.`,
    );
  }
  await the_one_stored_ending_must_be(
    recording_key,
    "stopped",
    "S6",
    "after the log service is back",
  );
}

/** WR12 (:415), the registrar down: Stop still works, without its story door. */
async function the_registrar_down_press(
  thing_name: string,
  recording_key: string,
  second: number,
): Promise<void> {
  await seed_running_attempt(thing_name, recording_key, second);
  const answer = await press_stop(
    { ...gate_env, SITUATION_REGISTRAR_STORIES: a_registrar_door_that_is_down() },
    { recording_key },
  );
  if (!answer.ok) {
    throw new Error(
      `S5: Stop must still work when the registrar is down (WR12, :415); the route answered ${answer.status}: ${await answer.text()}.`,
    );
  }
  await the_one_stored_ending_must_be(
    recording_key,
    "stopped",
    "S5",
    "with the registrar down",
  );
}

/**
 * WR12 (:417) and DL18 (:254): after a restart the old attempt still shows `running` - its row
 * and its kept lines are durable state, and nothing of it is in the program's memory - and it
 * can be stopped in the same way.
 */
async function the_restarted_program_stops_the_old_attempt(
  thing_name: string,
  recording_key: string,
  second: number,
): Promise<void> {
  await seed_running_attempt(thing_name, recording_key, second);
  const home = await poll_home(gate_env, { calendar_day_key: DAY });
  const tile = the_tile_of_attempt(home, thing_name, recording_key, "S11");
  if (!tile.whether_running) {
    throw new Error(
      `S11: after the restart the attempt must still show "running" (DL18); it shows ${JSON.stringify(tile.outcome_word)}.`,
    );
  }
  const answer = await press_stop(gate_env, { recording_key });
  if (!answer.ok) {
    throw new Error(
      `S11: the old run still shown as running must be stoppable in the same way (WR12, :417); the route answered ${answer.status}: ${await answer.text()}.`,
    );
  }
  await the_one_stored_ending_must_be(
    recording_key,
    "stopped",
    "S11",
    "after the Stop on the restarted program",
  );
  const after = await poll_the_run_tab(gate_env, recording_key);
  if (after.run_strip_screen_slice?.state_word !== "stopped") {
    throw new Error(
      `S11: the page must say "stopped" after the Stop (WR12, :417, :413); its strip says ${JSON.stringify(after.run_strip_screen_slice?.state_word ?? null)}.`,
    );
  }
  the_open_call_must_show_never_came_out(after, "S11");
}

describe("stopping a stuck story, and the ending words that must never be confused", () => {
  it("S3: from the page, Stop is left of Notes, reads Stopping… until the answer, then the run page says stopped and the open call never came out", async () => {
    await seed_running_attempt("S3-from-the-page", "S3-from-the-page", 0);
    await the_page_press_must_stop_the_run("S3-from-the-page");

    const switch_the_stop_fault = a_fault_switch_named(
      the_workbench_program_module,
      "switch_the_stop_fault_for_one_gate_row",
      "S3",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "S3",
      switch_the_fault: switch_the_stop_fault,
      the_fault: "no_ending_written",
      the_broken_version_in_words: "the stop answering without writing the ending",
      holds: async () => {
        await seed_running_attempt("S3-from-the-page-broken", "S3-from-the-page-broken", 1);
        await the_page_press_must_stop_the_run("S3-from-the-page-broken");
      },
      first_words_of_the_rows_own_failures: [
        "S3: pressing Stop must be accepted",
        "S3: after the page's Stop",
      ],
    });
  });

  it("S7: pressed twice within a moment, one ending is stored and the second answer is the stored outcome", async () => {
    await pressed_twice_stores_one_ending("S7-pressed-twice", "S7-pressed-twice", 2);

    const switch_the_stop_fault = a_fault_switch_named(
      the_workbench_program_module,
      "switch_the_stop_fault_for_one_gate_row",
      "S7",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "S7",
      switch_the_fault: switch_the_stop_fault,
      the_fault: "second_press_opens_a_new_ending",
      the_broken_version_in_words: "the second press storing a second ending",
      holds: () =>
        pressed_twice_stores_one_ending("S7-pressed-twice-broken", "S7-pressed-twice-broken", 3),
      first_words_of_the_rows_own_failures: [
        "S7: the first press of Stop must be accepted",
        "S7: after two presses within a moment",
        "S7: the second press must get the stored outcome",
      ],
    });
  });

  it("S6: with the log service down Stop says exactly why, the run stays running, and the button works again", async () => {
    await the_log_service_down_press("S6-log-service-down", "S6-log-service-down", 4);

    const switch_the_stop_fault = a_fault_switch_named(
      the_workbench_program_module,
      "switch_the_stop_fault_for_one_gate_row",
      "S6",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "S6",
      switch_the_fault: switch_the_stop_fault,
      the_fault: "both_down_one_sentence",
      the_broken_version_in_words: "one sentence for both stores down, though only the log service is",
      holds: () =>
        the_log_service_down_press("S6-log-service-down-broken", "S6-log-service-down-broken", 5),
      first_words_of_the_rows_own_failures: [
        "S6: with the log service down, Stop must answer exactly",
      ],
    });
  });

  it("S5: Stop still works when the registrar is down", async () => {
    await the_registrar_down_press("S5-registrar-down", "S5-registrar-down", 6);
  });

  it("S11: a restarted program's old running attempt still shows running, and Stop stores one run ended: stopped", async () => {
    await the_restarted_program_stops_the_old_attempt("S11-restarted-program", "S11-restarted-program", 7);

    const switch_the_stop_fault = a_fault_switch_named(
      the_workbench_program_module,
      "switch_the_stop_fault_for_one_gate_row",
      "S11",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "S11",
      switch_the_fault: switch_the_stop_fault,
      the_fault: "no_ending_record_at_start",
      the_broken_version_in_words: "the restarted program writing no ending record at its start",
      holds: () =>
        the_restarted_program_stops_the_old_attempt("S11-restarted-program-broken", "S11-restarted-program-broken", 8),
      first_words_of_the_rows_own_failures: [
        "S11: after the restart the attempt must still show",
      ],
    });
  });

  it("10.7-no-ending-record: a door that answered with nothing kept shows no ending record, while a fresh attempt and a restarted attempt with a kept run stay running", async () => {
    // (a) The door has answered and nothing was kept: the runner set the attempt row's outcome
    // after the door answered, and the run store holds no line at all for that key (DL18).
    const nothing_kept_thing = "10.7-no-ending-record-nothing-kept";
    const nothing_kept_key = "no-ending-record-nothing-kept";
    await record_an_attempt_row(gate_env, {
      thing_name: nothing_kept_thing,
      recording_key: nothing_kept_key,
      started_at: `${DAY}T00:00:09.000Z`,
    });
    await set_the_attempt_rows_outcome(gate_env, {
      recording_key: nothing_kept_key,
      outcome: "error",
      outcome_error_message: "the story ended and nothing of its run was kept",
    });
    const home = await poll_home(gate_env, { calendar_day_key: DAY });
    const tile = the_tile_of_attempt(
      home,
      nothing_kept_thing,
      nothing_kept_key,
      "10.7-no-ending-record",
    );
    if (tile.whether_running || tile.outcome_word !== "no ending record") {
      throw new Error(
        `10.7-no-ending-record: an attempt whose recording key has no run-store object at all after the door answered must show "no ending record", never its catalog outcome and never running (DL18, screen §3.27); the tile shows ${JSON.stringify(tile.outcome_word)}${tile.whether_running ? " (running)" : ""}.`,
      );
    }

    // A fresh attempt whose door has not answered (no outcome) and whose first line is not kept
    // yet stays running: the word is not shown just because the run store holds nothing.
    const fresh_thing = "10.7-no-ending-record-fresh-attempt";
    const fresh_key = "no-ending-record-fresh-attempt";
    await record_an_attempt_row(gate_env, {
      thing_name: fresh_thing,
      recording_key: fresh_key,
      started_at: `${DAY}T00:00:11.000Z`,
    });
    const fresh_home = await poll_home(gate_env, { calendar_day_key: DAY });
    const fresh_tile = the_tile_of_attempt(
      fresh_home,
      fresh_thing,
      fresh_key,
      "10.7-no-ending-record",
    );
    if (!fresh_tile.whether_running || fresh_tile.outcome_word !== null) {
      throw new Error(
        `10.7-no-ending-record: a fresh attempt whose door has not answered and whose run store holds no line must stay running (DL18); the tile shows ${JSON.stringify(fresh_tile.outcome_word)}${fresh_tile.whether_running ? "" : " (not running)"}.`,
      );
    }

    const restarted_thing = "10.7-no-ending-record-restarted-attempt";
    const restarted_key = "no-ending-record-restarted-attempt";
    await seed_running_attempt(restarted_thing, restarted_key, 10);
    const the_restarted_attempt_must_stay_running = async (): Promise<void> => {
      const restarted = await poll_home(gate_env, { calendar_day_key: DAY });
      const restarted_tile = the_tile_of_attempt(
        restarted,
        restarted_thing,
        restarted_key,
        "10.7-no-ending-record",
      );
      if (!restarted_tile.whether_running || restarted_tile.outcome_word !== null) {
        throw new Error(
          `10.7-no-ending-record: an attempt whose run has no run ended line stays running after any restart (DL18); the tile shows ${JSON.stringify(restarted_tile.outcome_word)}${restarted_tile.whether_running ? "" : " (not running)"}.`,
        );
      }
    };
    await the_restarted_attempt_must_stay_running();

    const switch_the_stop_fault = a_fault_switch_named(
      the_workbench_program_module,
      "switch_the_stop_fault_for_one_gate_row",
      "10.7-no-ending-record",
    );
    await the_broken_version_must_fail_by_the_rows_own_words({
      row_id: "10.7-no-ending-record",
      switch_the_fault: switch_the_stop_fault,
      the_fault: "no_ending_record_at_start",
      the_broken_version_in_words: "the program writing no ending record at its start",
      holds: the_restarted_attempt_must_stay_running,
      first_words_of_the_rows_own_failures: [
        "10.7-no-ending-record: an attempt whose run has no run ended line stays running",
      ],
    });
  });
});
