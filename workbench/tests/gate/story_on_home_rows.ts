/**
 * Machinery shared by the rows of story_on_home_rows.spec.ts: one attempt row in the Home
 * catalog, the Home and run-tab polls, the run store's rows, the drawn Home HTML, and the
 * broken-version runner.
 *
 * Every fault switch is looked up by name at run time (a_fault_switch_named), so while the
 * product does not export it yet the row fails with its own words, never at module load.
 */
import {
  assemble_poll_tick_response_for_browser,
  type PollTickResponseBody,
} from "../../workbench_program/assemble_poll_tick_response_for_browser";
import type {
  HomeScreenSlice,
  HomeTileForPage,
} from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { HomeRowFilterOnWhiteboard } from "../../workbench_program/home_day_line_for_poll_and_home_screen";
import {
  create_empty_whiteboard_client_session,
  set_home_row_filter_on_whiteboard_session,
  set_shown_calendar_day_on_whiteboard_session,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  home_screen_html,
  render_home_rows_from_tick_payload,
} from "../../whiteboard/render_home_rows_from_tick_payload";
import {
  a_delivery,
  append_a_delivery,
  read_lines_after,
} from "./harness_for_run_store_rows";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

/** The bindings these rows use from the gate pool's workbench env. */
export type GateEnvForStoryOnHomeRows = {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  WORKBENCH_PROGRAM?: { fetch: typeof fetch };
  WORKBENCH_ACTIVE_PROFILE?: string;
};

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

async function ask_the_home_catalog(
  env: GateEnvForStoryOnHomeRows,
  body: Record<string, unknown>,
): Promise<Response> {
  const namespace = env.WORKBENCH_HOME_CATALOG;
  const stub = namespace.get(namespace.idFromName(HOME_CATALOG_SINGLETON));
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * One attempt row recorded through the catalog's own operations, as a starter records it: the
 * row carries `run_kept_in = "shared run store"`, so its run is read from `RUN_STORE`
 * (low_level_spec point E, :1950).
 */
export async function record_an_attempt_row(
  env: GateEnvForStoryOnHomeRows,
  args: { thing_name: string; recording_key: string; started_at: string },
): Promise<void> {
  const number_answer = await ask_the_home_catalog(env, {
    operation: "give_next_attempt_number_for_thing",
    thing_name: args.thing_name,
  });
  if (!number_answer.ok) {
    throw new Error(`The catalog refused an attempt number: ${await number_answer.text()}`);
  }
  const { attempt_number_for_thing } = (await number_answer.json()) as {
    attempt_number_for_thing: number;
  };
  const record_answer = await ask_the_home_catalog(env, {
    operation: "record_tier_1_attempt_metadata_from_starter",
    thing_name: args.thing_name,
    attempt_number_for_thing,
    recording_key: args.recording_key,
    started_at: args.started_at,
    how_started: "from the workbench",
  });
  if (!record_answer.ok) {
    throw new Error(`The catalog refused an attempt row: ${await record_answer.text()}`);
  }
}

/** One attempt row as the catalog keeps it, through the same door the program reads. */
export async function read_one_attempt_row(
  env: GateEnvForStoryOnHomeRows,
  recording_key: string,
): Promise<{
  attempt_number_for_thing: number;
  outcome: string | null;
  run_kept_in: string;
} | null> {
  const answer = await ask_the_home_catalog(env, {
    operation: "read_attempt_row_for_recording_key",
    recording_key,
  });
  if (answer.status === 404) {
    return null;
  }
  if (!answer.ok) {
    throw new Error(
      `The catalog refused to read the attempt row ${recording_key}: ${await answer.text()}`,
    );
  }
  const row = (await answer.json()) as Record<string, unknown>;
  return {
    attempt_number_for_thing: Number(row.attempt_number_for_thing ?? 0),
    outcome: row.outcome == null ? null : String(row.outcome),
    run_kept_in: String(row.run_kept_in ?? ""),
  };
}

/** Append lines to one run-store object, as a delivery of the watched program would. */
export async function append_lines_to_run_store(
  env: GateEnvForStoryOnHomeRows,
  recording_key: string,
  lines: DevLogLineRow[],
): Promise<Response> {
  return append_a_delivery(
    env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key)),
    a_delivery(lines, { recording_key }),
  );
}

/** The lines one run-store object holds, in display order, with their data parsed. */
export async function read_run_store_lines(
  env: GateEnvForStoryOnHomeRows,
  recording_key: string,
): Promise<Array<Record<string, unknown>>> {
  const answer = await read_lines_after(
    env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key)),
    0,
  );
  return answer.lines;
}

/**
 * One real poll of the Home screen through the workbench program's own assemble job.
 * `calendar_day_key` left out means Home's own day line: today.
 */
export async function poll_home(
  env: GateEnvForStoryOnHomeRows,
  over: {
    which_home_row_filter_is_on?: HomeRowFilterOnWhiteboard;
    calendar_day_key?: string;
  } = {},
): Promise<PollTickResponseBody> {
  const calendar_day_key = over.calendar_day_key;
  return assemble_poll_tick_response_for_browser(env as never, {
    poll_client_request_version: 1,
    which_screen_is_visible: "home",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [],
    laptop_time_zone_for_civil_day: "UTC",
    ...(calendar_day_key === undefined
      ? {}
      : {
          home_day_line_when_visible: {
            which_home_row_filter_is_on:
              over.which_home_row_filter_is_on ?? "what_ran_this_day",
            calendar_day_key_being_shown: calendar_day_key,
            calendar_month_key_being_shown: calendar_day_key.slice(0, 7),
            whether_calendar_panel_is_open: false,
          },
        }),
  });
}

/** One real poll with one run tab open, for the run strip's state word (screen §6.1). */
export async function poll_the_run_tab(
  env: GateEnvForStoryOnHomeRows,
  recording_key: string,
): Promise<PollTickResponseBody> {
  return assemble_poll_tick_response_for_browser(env as never, {
    poll_client_request_version: 1,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    laptop_time_zone_for_civil_day: "UTC",
    open_watch_tabs: [
      {
        which_watched_recording_tier: "tier_1",
        recording_key_for_tier_1: recording_key,
        display_line_number_after_which_to_read: 0,
        client_known_line_identities: [],
      },
    ],
  });
}

/** The latest attempt's tile of one thing on Home, or the row's own failure. */
export function the_latest_tile_of_thing(
  answer: PollTickResponseBody,
  thing_name: string,
  row_id: string,
): HomeTileForPage {
  const row = answer.home_screen_slice?.rows.find(
    (candidate) => candidate.thing_name === thing_name,
  );
  if (!row || !row.latest_tile) {
    throw new Error(
      `${row_id}: Home must show an attempt of ${thing_name}; no attempt is there.`,
    );
  }
  return row.latest_tile;
}

/** One attempt's tile of one thing on Home, or the row's own failure. */
export function the_tile_of_attempt(
  answer: PollTickResponseBody,
  thing_name: string,
  recording_key: string,
  row_id: string,
): HomeTileForPage {
  const row = answer.home_screen_slice?.rows.find(
    (candidate) => candidate.thing_name === thing_name,
  );
  const tiles = row
    ? [row.latest_tile, ...row.small_tiles].filter(
        (tile): tile is HomeTileForPage => tile !== null,
      )
    : [];
  const tile = tiles.find(
    (candidate) => candidate.recording_key === recording_key,
  );
  if (!tile) {
    throw new Error(
      `${row_id}: Home must show a tile for ${thing_name} (recording key ${recording_key}); it is not there.`,
    );
  }
  return tile;
}

/** The Home screen drawn from one Home slice, as the page paints it (no browser). */
export function draw_home_html(
  slice: HomeScreenSlice,
  calendar_day_key: string,
  which_home_row_filter_is_on: HomeRowFilterOnWhiteboard,
): string {
  create_empty_whiteboard_client_session();
  set_shown_calendar_day_on_whiteboard_session(calendar_day_key);
  set_home_row_filter_on_whiteboard_session(which_home_row_filter_is_on);
  const document_stand_in = create_minimal_whiteboard_document();
  render_home_rows_from_tick_payload(document_stand_in, slice);
  return home_screen_html();
}

/**
 * A fault switch the product exports for one gate row. Read by name at run time: while the
 * product does not export it yet, the row says so in its own words and fails.
 */
export function a_fault_switch_named(
  module_of_the_product: object,
  switch_name: string,
  row_id: string,
): (fault: string) => void {
  const found = (module_of_the_product as Record<string, unknown>)[switch_name];
  if (typeof found !== "function") {
    throw new Error(
      `${row_id}: the product has no fault switch ${switch_name} yet, so the row's broken version cannot be proved.`,
    );
  }
  return found as (fault: string) => void;
}

/**
 * GT3: the check is run with the product switched into one fault, and it must fail by the
 * row's own words. Any other error is thrown again raw, never counted as proof.
 */
export async function the_broken_version_must_fail_by_the_rows_own_words(args: {
  row_id: string;
  switch_the_fault: (fault: string) => void;
  the_fault: string;
  the_broken_version_in_words: string;
  holds: () => Promise<void>;
  first_words_of_the_rows_own_failures: readonly string[];
}): Promise<void> {
  args.switch_the_fault(args.the_fault);
  let the_broken_version_failed = false;
  try {
    await args.holds();
  } catch (error) {
    count_the_broken_version_failed_only_by_the_rows_own_words(
      error,
      args.first_words_of_the_rows_own_failures,
    );
    the_broken_version_failed = true;
  } finally {
    args.switch_the_fault("none");
  }
  if (!the_broken_version_failed) {
    throw new Error(
      `${args.row_id}: the broken version, ${args.the_broken_version_in_words}, passed, so the fault ${args.the_fault} is missing or does nothing and the check proves nothing.`,
    );
  }
}
