import {
  error_message_on_run_ended_row,
  read_tier_1_or_tier_2_watch_lines_for_page,
  type OpenWatchTabReadRequest,
  type WatchLinesReadEnv,
} from "./read_tier_1_or_tier_2_watch_lines_for_page";
import {
  build_home_bar_run_and_compare_screen_payloads,
  type AttemptFromCatalogForScreens,
} from "./build_home_bar_run_and_compare_screen_payloads";
import {
  expose_active_workbench_profile_to_page,
  type WhiteboardProfileFlagsForPage,
} from "./expose_active_workbench_profile_to_page";
import type { DevLogLineForLayout } from "./build_call_tree_layout_from_dev_log_lines";
import { call_home_catalog_for_home_and_running_bar } from "./call_home_catalog_for_home_and_running_bar";
import { fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service } from "./fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service";
import { filter_dev_log_lines_for_whiteboard_view_depth } from "./filter_dev_log_lines_for_whiteboard_view_depth";
import {
  parse_home_day_line_when_visible_from_poll_body,
  use_laptop_time_zone_for_civil_day,
  type HomeDayLineWhenVisibleOnPoll,
} from "./home_day_line_for_poll_and_home_screen";
import { filter_home_rows_for_shown_calendar_day_and_row_filter } from "./filter_home_rows_for_shown_calendar_day_and_row_filter";
import type { ForeverKeptAttemptRowFromCatalog } from "./read_forever_kept_attempts_and_running_from_home_catalog";

/**
 * ~2×/s poll: merge per-tab watch lines, screen slices, reachability (WB7, screen §3.41).
 * Order: for each watching tab → read lines; then the screen payloads from those lines.
 */

export type PollTickRequestBody = {
  poll_client_request_version: 1;
  which_screen_is_visible: string;
  whether_home_rows_are_frozen: boolean;
  open_watch_tabs: OpenWatchTabReadRequest[];
  compare_selection_when_visible?: {
    list_of_recording_keys_in_flip_order: string[];
    which_recording_key_is_baseline: string;
  };
  walk_ui_state_when_finished_run?: {
    walk_step_index: number;
    total_walk_step_count: number;
  };
  /** Screen §3 day line — Exact poll-table row still open in law; piece 8 repair lock. */
  home_day_line_when_visible?: HomeDayLineWhenVisibleOnPoll;
  /** Keys of striped tabs the person closed this browser session; never offered again. */
  ephemeral_watch_keys_closed_by_user_this_session?: string[];
  /** The generation of the last answer the page applied; left out on the first poll. */
  last_poll_generation_seen_for_scratch_discovery?: number;
  /** The log service's start id from the last answer the page applied. */
  last_dev_log_service_start_id_seen?: string;
  /** The laptop's IANA time zone, so today and a kept run's day follow the laptop civil day. */
  laptop_time_zone_for_civil_day?: string;
};

type ScreenSlices = ReturnType<typeof build_home_bar_run_and_compare_screen_payloads>;

export type PollTickResponseBody = {
  poll_server_response_version: 1;
  reachability: {
    whether_run_store_binding_reachable: boolean;
    whether_dev_log_service_binding_reachable: boolean;
    reachability_message_for_page?: string;
  };
  per_tab_new_watch_lines: Record<
    string,
    {
      new_dev_log_lines: Record<string, unknown>[];
      highest_display_line_number_in_batch?: number;
      /** Lines that were cut and have not fully arrived, each as one row whose payload says so in plain words. Never part of `new_dev_log_lines`. */
      lines_still_arriving?: Record<string, unknown>[];
    }
  >;
  bar_screen_slice?: ScreenSlices["bar_screen_slice"];
  home_screen_slice?: ScreenSlices["home_screen_slice"];
  run_strip_screen_slice?: ScreenSlices["run_strip_screen_slice"];
  run_map_layout_slice?: ScreenSlices["run_map_layout_slice"];
  compare_flip_screen_slice?: ScreenSlices["compare_flip_screen_slice"];
  profile_flags_slice?: WhiteboardProfileFlagsForPage;
  /** Temporary run keys that are new to the page, without the ones it closed. */
  new_ephemeral_watch_keys_to_open_tabs_for: string[];
  /** The generation the page sends back on its next poll. */
  poll_generation_for_scratch_discovery: number;
  /** The log service's start id, sent back on the next poll. */
  dev_log_service_start_id: string;
};

function payload_object(row: Record<string, unknown>): Record<string, unknown> | null {
  const raw = row.payload ?? row.payload_json;
  if (raw && typeof raw === "object") {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function rows_as_layout_lines(rows: Record<string, unknown>[]): DevLogLineForLayout[] {
  return rows.map((row) => ({
    call: String(row.call ?? ""),
    called_by: String(row.called_by ?? ""),
    position: String(row.position ?? ""),
    part: String(row.part ?? ""),
    where: String(row.where ?? ""),
    moment: String(row.moment ?? ""),
    display_line_number: Number(row.display_line_number ?? 0),
    logical_line_id: String(row.logical_line_id ?? ""),
    outcome: row.outcome == null ? null : String(row.outcome),
    outcome_error_message: error_message_on_run_ended_row(row),
    payload: payload_object(row),
  }));
}

function attempt_for_screens(row: ForeverKeptAttemptRowFromCatalog): AttemptFromCatalogForScreens {
  return {
    recording_key: row.recording_key,
    thing_name: row.thing_name,
    attempt_number_for_thing: row.attempt_number_for_thing,
    started_at: row.started_at,
    how_started: row.how_started ?? null,
    outcome: row.outcome ?? null,
    outcome_error_message: row.outcome_error_message ?? null,
    note_plain_text: row.note_plain_text ?? "",
  };
}

export async function assemble_poll_tick_response_for_browser(
  env: WatchLinesReadEnv & { WORKBENCH_ACTIVE_PROFILE?: string },
  body: PollTickRequestBody,
  options?: { include_profile_flags?: boolean },
): Promise<PollTickResponseBody> {
  const per_tab_new_watch_lines: PollTickResponseBody["per_tab_new_watch_lines"] = {};
  let run_store_ok = true;
  let dev_log_ok = true;
  use_laptop_time_zone_for_civil_day(
    typeof body.laptop_time_zone_for_civil_day === "string" ? body.laptop_time_zone_for_civil_day : undefined,
  );

  /* New temporary runs are asked about first, before anything works out whether the log service can
     be reached: when it cannot, this is the answer that says so, and the page's own numbers go back
     unchanged. */
  const new_temporary_run_keys = await fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service(env, {
    last_generation:
      Number.isInteger(body.last_poll_generation_seen_for_scratch_discovery) && (body.last_poll_generation_seen_for_scratch_discovery as number) >= 0
        ? body.last_poll_generation_seen_for_scratch_discovery
        : undefined,
    last_start_id: typeof body.last_dev_log_service_start_id_seen === "string" ? body.last_dev_log_service_start_id_seen : undefined,
    keys_closed_by_the_person_this_session: Array.isArray(body.ephemeral_watch_keys_closed_by_user_this_session)
      ? body.ephemeral_watch_keys_closed_by_user_this_session.map(String)
      : [],
  });
  if (!new_temporary_run_keys.dev_log_service_reachable) {
    dev_log_ok = false;
  }

  for (const tab of body.open_watch_tabs ?? []) {
    const result = await read_tier_1_or_tier_2_watch_lines_for_page(env, tab);
    if (!result.run_store_reachable) {
      run_store_ok = false;
    }
    if (!result.dev_log_service_reachable) {
      dev_log_ok = false;
    }
    if (result.watch_key) {
      per_tab_new_watch_lines[result.watch_key] = {
        new_dev_log_lines: result.new_dev_log_lines,
        highest_display_line_number_in_batch: result.highest_display_line_number_in_batch,
        ...(result.lines_still_arriving.length > 0 ? { lines_still_arriving: result.lines_still_arriving } : {}),
      };
    }
  }

  const profile = expose_active_workbench_profile_to_page({
    env: { WORKBENCH_ACTIVE_PROFILE: env.WORKBENCH_ACTIVE_PROFILE },
    prefer_bundled_for_worker: true,
  });
  const view_depth = profile.which_view_depth_on_whiteboard;

  let catalog = await call_home_catalog_for_home_and_running_bar(env);
  let forever_kept = catalog.forever_kept_attempts as ForeverKeptAttemptRowFromCatalog[];
  const still_running = new Set(
    forever_kept.filter((row) => row.outcome == null).map((row) => row.recording_key),
  );
  /* Reading a record can teach the catalog that a run ended (DL18): the read applies the
     `run ended` line's outcome. Then the catalog is read again, so this tick already shows it. */
  let whether_a_run_ended_during_this_tick = false;

  /* The whole record of one attempt: the map and tiny pictures need every line (DL11),
     not only the new lines the page's cursor asks for. View depth filters what is drawn (DL28). */
  const whole_lines_by_key: Record<string, DevLogLineForLayout[]> = {};
  /** Reads one whole record from display number 0: a kept run from the run store, a temporary run from its bucket. */
  const read_whole_record = async (
    recording_key: string,
    which_watched_recording_tier: "tier_1" | "tier_2" = "tier_1",
  ): Promise<DevLogLineForLayout[]> => {
    const known = whole_lines_by_key[recording_key];
    if (known) {
      return known;
    }
    const full = await read_tier_1_or_tier_2_watch_lines_for_page(
      env,
      which_watched_recording_tier === "tier_1"
        ? {
            which_watched_recording_tier,
            recording_key_for_tier_1: recording_key,
            display_line_number_after_which_to_read: 0,
            client_known_logical_line_fragment_pairs: [],
          }
        : {
            which_watched_recording_tier,
            ephemeral_watch_key_for_tier_2: recording_key,
            display_line_number_after_which_to_read: 0,
            client_known_logical_line_fragment_pairs: [],
          },
    );
    if (!full.run_store_reachable) {
      run_store_ok = false;
    }
    if (!full.dev_log_service_reachable) {
      dev_log_ok = false;
    }
    /* A line that was cut and has not fully arrived is not a step yet: the map and the strip read only
       whole lines, so a half-arrived "came out" never ends a call and a half-arrived "changed" never
       draws a blank change. The words that it is still arriving travel in the tab's own answer
       (`lines_still_arriving`), and the line joins the map on the tick after its last piece is stored. */
    const all_lines = rows_as_layout_lines(full.new_dev_log_lines);
    if (
      still_running.has(recording_key) &&
      all_lines.some((line) => line.moment === "run ended" || line.moment === "run_ended")
    ) {
      whether_a_run_ended_during_this_tick = true;
    }
    const lines = filter_dev_log_lines_for_whiteboard_view_depth(all_lines, view_depth);
    whole_lines_by_key[recording_key] = lines;
    return lines;
  };

  /* The page sends the tab being looked at first, whatever its tier, and the program draws the first tab it is sent. */
  const tab_being_looked_at = (body.open_watch_tabs ?? [])[0];
  const active_key = tab_being_looked_at
    ? tab_being_looked_at.which_watched_recording_tier === "tier_1"
      ? tab_being_looked_at.recording_key_for_tier_1
      : tab_being_looked_at.ephemeral_watch_key_for_tier_2
    : undefined;
  let active_run:
    | {
        recording_key: string;
        which_watched_recording_tier: "tier_1" | "tier_2";
        lines: DevLogLineForLayout[];
        whether_temporary_run_lines_are_gone?: boolean;
      }
    | undefined;
  if (tab_being_looked_at && active_key && body.which_screen_is_visible === "run_tab") {
    const lines = await read_whole_record(active_key, tab_being_looked_at.which_watched_recording_tier);
    let whether_temporary_run_lines_are_gone = false;
    if (tab_being_looked_at.which_watched_recording_tier === "tier_2") {
      const whole_from_zero = await read_tier_1_or_tier_2_watch_lines_for_page(env, {
        which_watched_recording_tier: "tier_2",
        ephemeral_watch_key_for_tier_2: active_key,
        display_line_number_after_which_to_read: 0,
        client_known_logical_line_fragment_pairs: [],
      });
      if (!whole_from_zero.dev_log_service_reachable) {
        dev_log_ok = false;
      }
      whether_temporary_run_lines_are_gone =
        whole_from_zero.dev_log_service_reachable &&
        whole_from_zero.new_dev_log_lines.length === 0 &&
        whole_from_zero.lines_still_arriving.length === 0;
    }
    active_run = {
      recording_key: active_key,
      which_watched_recording_tier: tab_being_looked_at.which_watched_recording_tier,
      lines,
      ...(whether_temporary_run_lines_are_gone ? { whether_temporary_run_lines_are_gone: true } : {}),
    };
  }

  let compare:
    | {
        list_of_recording_keys_in_flip_order: string[];
        which_recording_key_is_baseline: string;
        lines_by_recording_key: Record<string, DevLogLineForLayout[]>;
      }
    | undefined;
  if (body.compare_selection_when_visible && body.which_screen_is_visible === "compare_tab") {
    const lines_by_recording_key: Record<string, DevLogLineForLayout[]> = {};
    for (const key of body.compare_selection_when_visible.list_of_recording_keys_in_flip_order) {
      lines_by_recording_key[key] = await read_whole_record(key);
    }
    compare = {
      list_of_recording_keys_in_flip_order:
        body.compare_selection_when_visible.list_of_recording_keys_in_flip_order,
      which_recording_key_is_baseline:
        body.compare_selection_when_visible.which_recording_key_is_baseline,
      lines_by_recording_key,
    };
  }

  const day_line = parse_home_day_line_when_visible_from_poll_body(body.home_day_line_when_visible);
  const home_visible =
    body.which_screen_is_visible === "home" || body.which_screen_is_visible === "compare_choosing";
  let home = home_visible
    ? filter_home_rows_for_shown_calendar_day_and_row_filter(forever_kept, day_line)
    : undefined;
  if (home) {
    // Each tile's tiny picture and call count come from that attempt's whole record (§3.25).
    for (const row of home.rows) {
      for (const tile of row.attempts_on_shown_day) {
        await read_whole_record(tile.recording_key);
      }
    }
  }
  /* The bar counts an attempt as running until its `run ended` line is seen (§2.11, §2.16, §2.17).
     Every attempt the catalog still holds as running is read here, so one that ended out of
     sight (no tile on the shown day, no open tab) stops counting on this tick. */
  for (const recording_key of still_running) {
    await read_whole_record(recording_key);
  }
  if (whether_a_run_ended_during_this_tick) {
    catalog = await call_home_catalog_for_home_and_running_bar(env);
    forever_kept = catalog.forever_kept_attempts as ForeverKeptAttemptRowFromCatalog[];
    if (home) {
      home = filter_home_rows_for_shown_calendar_day_and_row_filter(forever_kept, day_line);
    }
  }
  const all_attempts = forever_kept.map(attempt_for_screens);

  const screens = build_home_bar_run_and_compare_screen_payloads({
    which_screen_is_visible: body.which_screen_is_visible,
    whether_home_rows_are_frozen: body.whether_home_rows_are_frozen,
    whether_simulation_controls_visible:
      profile.whether_whiteboard_shows_simulation_start_and_scale_controls,
    now_ms: Date.now(),
    home,
    lines_by_recording_key: whole_lines_by_key,
    all_attempts,
    opened_tabs: (body.open_watch_tabs ?? []).map((tab) => ({
      which_watched_recording_tier: tab.which_watched_recording_tier,
      tab_key:
        tab.which_watched_recording_tier === "tier_1"
          ? String(tab.recording_key_for_tier_1 ?? "")
          : String(tab.ephemeral_watch_key_for_tier_2 ?? ""),
    })),
    running_attempts: all_attempts.filter((attempt) => attempt.outcome === null),
    active_run,
    compare,
  });

  /* Each unreachable store names itself. Only the log service down says the log service
     cannot be reached. Only the place runs are kept down says that. Both down names both. */
  let reachability_message: string | undefined;
  if (!dev_log_ok && run_store_ok) {
    reachability_message =
      "The log service cannot be reached, so this screen may be missing temporary runs. It is not saying that nothing ran.";
  } else if (!run_store_ok && dev_log_ok) {
    reachability_message =
      "The workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";
  } else if (!run_store_ok && !dev_log_ok) {
    reachability_message =
      "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";
  }

  return {
    poll_server_response_version: 1,
    reachability: {
      whether_run_store_binding_reachable: run_store_ok,
      whether_dev_log_service_binding_reachable: dev_log_ok,
      reachability_message_for_page: reachability_message,
    },
    per_tab_new_watch_lines,
    bar_screen_slice: screens.bar_screen_slice,
    home_screen_slice: screens.home_screen_slice,
    run_strip_screen_slice: screens.run_strip_screen_slice,
    run_map_layout_slice: screens.run_map_layout_slice,
    compare_flip_screen_slice: screens.compare_flip_screen_slice,
    profile_flags_slice: options?.include_profile_flags ? profile : undefined,
    new_ephemeral_watch_keys_to_open_tabs_for: new_temporary_run_keys.new_ephemeral_watch_keys_to_open_tabs_for,
    poll_generation_for_scratch_discovery: new_temporary_run_keys.poll_generation_for_scratch_discovery,
    dev_log_service_start_id: new_temporary_run_keys.dev_log_service_start_id,
  };
}
