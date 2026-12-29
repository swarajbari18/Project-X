import { whether_the_workbench_can_run_thing_again } from "./things_the_workbench_can_run_again";
import {
  build_code_of_the_card_shown,
  build_compare_shared_layout_and_attempt_contents,
  build_home_tiny_picture_from_dev_log_lines,
  build_run_map_layout_from_recorded_run,
  read_recorded_run_from_dev_log_lines,
  type CallTreeLayoutModel,
  type CodeOfTheCardShown,
  type CodeRecordForTheCard,
  type CompareAttemptBoxContents,
  type DevLogLineForLayout,
  type HomeTinyPicture,
} from "./build_call_tree_layout_from_dev_log_lines";
import {
  HOME_ROW_MOST_SMALL_TILES,
  ending_word_for_attempt_outcome,
  thing_kind_for_home_row,
  type HomeAttemptTileForPage,
  type HomeDayLineScreenChrome,
  type HomePointerTileForPage,
} from "./filter_home_rows_for_shown_calendar_day_and_row_filter";
import {
  calendar_day_key_from_instant,
  calendar_month_key_from_day_key,
  days_in_utc_month,
  monday_based_weekday_of_first_of_month,
  shift_calendar_day_key,
  shift_calendar_month_key,
  words_for_calendar_month_key,
} from "./home_day_line_for_poll_and_home_screen";

/**
 * Screen payloads the page paints without working anything out (WB20): the bar (screen §2),
 * home rows and calendar (§3), the run strip and map (§6–10), compare (§5).
 * Words, counts, tiles, calendar cells and every position are decided here.
 */

/* ---------- words the workbench says ---------- */

/** "from a terminal", "from VS Code", "from the workbench" or "by a coding agent"; null when not known (§3.23). */
export function how_started_words_for_attempt(how_started: string | null | undefined): string | null {
  const how = String(how_started ?? "").toLowerCase();
  if (!how) {
    return null;
  }
  if (how.includes("terminal")) {
    return "from a terminal";
  }
  if (how.includes("vs_code") || how.includes("vscode") || how.includes("vs code")) {
    return "from VS Code";
  }
  if (how.includes("agent")) {
    return "by a coding agent";
  }
  if (
    how.includes("workbench") ||
    how.includes("whiteboard") ||
    how.includes("run_again") ||
    how.includes("edited_input") ||
    how === "laptop_home_visual_seed"
  ) {
    return "from the workbench";
  }
  return null;
}

/** "0:04" — how long a running attempt has been running (§2.12). */
export function running_clock_words(elapsed_ms: number): string {
  const seconds = Math.max(0, Math.floor(elapsed_ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "last record 45 s ago" (§2.19, §6.5). */
export function last_record_words(ago_ms: number): string {
  const seconds = Math.max(0, Math.floor(ago_ms / 1000));
  return seconds < 60
    ? `last record ${seconds} s ago`
    : `last record ${Math.floor(seconds / 60)} min ago`;
}

/**
 * The finished attempt's one line for an alarm that rang after it ended (:422):
 * "set an alarm · it rang 30 s later · open". The seconds are the real difference between
 * the two moments the join kept, rounded to the nearest second; a join whose moments are
 * not instants makes no line, never a guessed number.
 */
export function late_alarm_line_words(set_at: string, rang_at: string): string | null {
  const set_at_ms = Date.parse(set_at);
  const rang_at_ms = Date.parse(rang_at);
  if (!Number.isFinite(set_at_ms) || !Number.isFinite(rang_at_ms)) {
    return null;
  }
  const seconds = Math.max(0, Math.round((rang_at_ms - set_at_ms) / 1000));
  return `set an alarm · it rang ${seconds} s later · open`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/* ---------- the bar ---------- */

export type BarRunningTab = {
  recording_key: string;
  thing_name: string;
  facts_words: string;
};

export type BarOpenedTab = {
  tab_kind: "tier_1_run" | "tier_2_scratch";
  tab_key: string;
  thing_name: string;
  attempt_number_for_thing: number | null;
  /** "error", "stopped", "no ending record" or "ending not known" once the run has ended another way (§2.18). */
  ended_word: string | null;
  scratch_trigger_words: string | null;
};

export type BarScreenSlice = {
  opened_tabs: BarOpenedTab[];
  running: {
    count: number;
    visible_tabs: BarRunningTab[];
    overflow_tabs: BarRunningTab[];
  };
  whether_simulation_controls_visible: boolean;
};

/* ---------- home ---------- */

export type HomeTileForPage = HomeAttemptTileForPage & {
  /** What follows the start time on the tile's fixed-width line, such as "8 calls · 0.4 s". */
  facts_after_time_words: string;
  how_started_words: string | null;
  tiny_picture: HomeTinyPicture | null;
  /** On an alarm's own kept run: the story attempt it is the alarm run of (§3, :422). */
  alarm_run_of_attempt_number: number | null;
};

export type HomeRowForPage = {
  thing_kind: "story" | "test" | "file";
  thing_name: string;
  /** The thing's line of plain words; null until a record carries it. */
  plain_words: string | null;
  whether_run_again_shown: boolean;
  count_words: string;
  latest_tile: HomeTileForPage | null;
  small_tiles: HomeTileForPage[];
  gathered_tile: {
    count: number;
    oldest_started_at: string;
    newest_started_at: string;
  } | null;
  later_pointer: HomePointerTileForPage | null;
  earlier_pointer: HomePointerTileForPage | null;
  whether_first_attempt_is_on_shown_day: boolean;
};

export type HomeCalendarCellForPage = {
  calendar_day_key: string;
  day_number: number;
  whether_other_month: boolean;
  run_count: number;
  whether_shown: boolean;
  whether_today: boolean;
  /** Lock A: today and every past day can be picked, with or without runs; future days cannot. */
  whether_pickable: boolean;
};

export type HomeScreenSlice = {
  filter_choices: Array<{ filter_key: string; words: string; whether_on: boolean }>;
  shown_day_key: string;
  today_day_key: string;
  day_words: string;
  whether_shown_day_is_today: boolean;
  previous_day_key: string;
  /** Null when the day shown is today: "›" is faint and does nothing (§3.3). */
  next_day_key: string | null;
  calendar: {
    month_key: string;
    month_words: string;
    previous_month_key: string;
    next_month_key: string | null;
    weekday_words: string[];
    cells: HomeCalendarCellForPage[];
    key_words: string;
  };
  nothing_ran_words: string | null;
  rows: HomeRowForPage[];
};

/* ---------- run strip, map, compare ---------- */

/** One late alarm's line on the attempt that set it: the words and the run it opens (:422). */
export type LateAlarmLineForStrip = {
  words: string;
  alarm_recording_key: string;
};

export type RunStripScreenSlice = {
  recording_key: string;
  thing_kind_words: string;
  thing_name: string;
  plain_words: string | null;
  attempt_number_for_thing: number;
  /** "running", "finished", "error", "stopped", "no ending record" or "ending not known" (§6.1). */
  state_word: string;
  error_message: string | null;
  previous_attempt_recording_key: string | null;
  next_attempt_recording_key: string | null;
  last_record_words: string | null;
  total_walk_step_count: number;
  /** The day this attempt ran: "Compare with…" opens home on it (§4.4). */
  calendar_day_key_of_attempt: string;
  /** The number "Run with this input" would make (§12.4). */
  next_attempt_number_for_thing: number;
  note_plain_text: string;
  /** True for a temporary run (a striped scratch tab): it has no thing, attempt, notes or compare. */
  whether_temporary_run?: boolean;
  /** What started a temporary run, in words; null when nothing says, and the strip then says "unknown trigger". */
  scratch_trigger_words?: string | null;
  /** True when an open temporary run's whole record from 0 has no lines and the log service is reachable. */
  whether_temporary_run_lines_are_gone?: boolean;
  /**
   * RS10: how many lines arrived after this run's ending and were not kept, as the run store
   * counted them. Absent when no store answered; the strip draws its note only when above 0.
   */
  how_many_later_lines_were_not_kept?: number;
  /** The alarms this attempt set that rang afterwards, each opening its own kept run (:422). */
  late_alarm_lines?: LateAlarmLineForStrip[];
  /** On an alarm's own kept run: which attempt set it, in words, "set by attempt 3" (:422). */
  set_by_words?: string;
};

export type RunMapLayoutSlice = {
  recording_key: string;
  whether_run_is_live: boolean;
  layout: CallTreeLayoutModel;
  /**
   * The lines inside the call the person opened, after the highest number the page holds for it
   * (RS4). Present only while a call is open; empty on the first poll after opening when it has
   * no lines yet.
   */
  lines_inside_the_call_whose_inside_is_open?: DevLogLineForLayout[];
  /** True for a temporary run: its input card has no editor and no "Run with this input". */
  whether_temporary_run?: boolean;
};

export type CompareFlipScreenSlice = {
  list_of_recording_keys_in_flip_order: string[];
  which_recording_key_is_baseline: string;
  attempt_numbers_in_flip_order: number[];
  whether_same_thing: boolean;
  /** Attempts of one thing share this map (§5.3). */
  shared_layout: CallTreeLayoutModel | null;
  attempts: CompareAttemptBoxContents[];
  /** Attempts of different things: each is shown in its own layout, with nothing marked (§5.11). */
  own_layout_by_recording_key: Record<string, CallTreeLayoutModel> | null;
};

export type AttemptFromCatalogForScreens = {
  recording_key: string;
  thing_name: string;
  attempt_number_for_thing: number;
  started_at: string;
  how_started: string | null;
  outcome: string | null;
  outcome_error_message: string | null;
  note_plain_text: string;
};

/** One alarm join as the home catalog keeps it, for the two screens (DL42, :422). */
export type LateAlarmJoinForScreens = {
  alarm_object_id: string;
  alarm_fire_at_epoch_ms: number;
  joined_to_recording_key: string;
  joined_to_attempt_number: number;
  set_at: string;
  alarm_recording_key: string;
  rang_at: string;
};

export type ScreenPayloadBuildInput = {
  which_screen_is_visible: string;
  whether_home_rows_are_frozen: boolean;
  whether_simulation_controls_visible: boolean;
  now_ms: number;
  home?: HomeDayLineScreenChrome;
  lines_by_recording_key: Record<string, readonly DevLogLineForLayout[]>;
  all_attempts: readonly AttemptFromCatalogForScreens[];
  /** Every alarm join the home catalog holds: the finished attempt's line and the alarm's set-by. */
  late_alarm_joins?: readonly LateAlarmJoinForScreens[];
  opened_tabs: Array<{
    which_watched_recording_tier: "tier_1" | "tier_2";
    tab_key: string;
    scratch_trigger_words?: string | null;
  }>;
  running_attempts: readonly AttemptFromCatalogForScreens[];
  active_run?: {
    recording_key: string;
    /** Left out means a kept run. A temporary run is drawn as a map and walk but has no thing or attempt. */
    which_watched_recording_tier?: "tier_1" | "tier_2";
    lines: readonly DevLogLineForLayout[];
    whether_temporary_run_lines_are_gone?: boolean;
    trigger_words_for_temporary_run?: string;
    /** The inside lines of the call the person opened, after the highest number the page holds. */
    lines_inside_the_call_whose_inside_is_open?: readonly DevLogLineForLayout[];
    /** RS10: the later lines the run store counted after this run's ending. */
    how_many_later_lines_were_not_kept?: number;
    /** The build of the shown call's own program, read from the run store: it names the code record of the card. */
    build_id_of_the_shown_call?: string;
    /** The call whose card is shown: the answer carries its code, and no other tick carries code (:1129). */
    call_id_whose_card_is_shown?: string;
    /** The build's code record, read this tick from CODE_RECORD_OF_ONE_BUILD. */
    code_record_of_this_build?: CodeRecordForTheCard;
    /** The call whose following card is shown when a pinned card is also open. */
    call_id_whose_following_card_is_shown?: string;
    build_id_of_the_following_card_call?: string;
    code_record_of_the_following_card_build?: CodeRecordForTheCard;
  };
  compare?: {
    list_of_recording_keys_in_flip_order: string[];
    which_recording_key_is_baseline: string;
    lines_by_recording_key: Record<string, readonly DevLogLineForLayout[]>;
  };
};

const FILTER_CHOICES: Array<{ filter_key: string; words: string }> = [
  { filter_key: "what_ran_this_day", words: "what ran today" },
  { filter_key: "all_stories", words: "all stories" },
  { filter_key: "other_tests", words: "other tests" },
];

/**
 * The fault a gate row switches on to prove its check: the filter line draws the files choice
 * again, though a file run is temporary and can never show a row. Only a gate row calls this.
 */
export type HomeFilterFaultForOneGateRow = "none" | "draw_the_files_choice";

let home_filter_fault_for_one_gate_row: HomeFilterFaultForOneGateRow = "none";

export function switch_the_home_filter_fault_for_one_gate_row(
  fault: HomeFilterFaultForOneGateRow,
): void {
  home_filter_fault_for_one_gate_row = fault;
}

function home_tile_for_page(
  tile: HomeAttemptTileForPage,
  attempt: AttemptFromCatalogForScreens | undefined,
  lines: readonly DevLogLineForLayout[] | undefined,
  late_alarm_joins: readonly LateAlarmJoinForScreens[],
): HomeTileForPage {
  const run = lines ? read_recorded_run_from_dev_log_lines(lines) : null;
  const calls = run ? run.calls_in_tree_order.length : 0;
  let facts_after_time_words: string;
  if (tile.whether_running) {
    facts_after_time_words = `${plural(calls, "call", "calls")} so far`;
  } else {
    const started_ms = Date.parse(tile.started_at);
    const ended_ms = run?.run_ended_at_ms ?? null;
    const seconds =
      ended_ms !== null && Number.isFinite(started_ms)
        ? `${(Math.max(0, ended_ms - started_ms) / 1000).toFixed(1)} s`
        : null;
    facts_after_time_words = seconds
      ? `${plural(calls, "call", "calls")} · ${seconds}`
      : plural(calls, "call", "calls");
  }
  const alarm_join = late_alarm_joins.find(
    (join) =>
      join.alarm_recording_key === tile.recording_key &&
      Number(join.joined_to_attempt_number) > 0,
  );
  return {
    ...tile,
    facts_after_time_words,
    how_started_words: how_started_words_for_attempt(attempt?.how_started),
    tiny_picture: lines
      ? build_home_tiny_picture_from_dev_log_lines(lines, tile.whether_running)
      : null,
    alarm_run_of_attempt_number: alarm_join
      ? Number(alarm_join.joined_to_attempt_number)
      : null,
  };
}

function calendar_for_month(
  month_key: string,
  shown_day_key: string,
  today_day_key: string,
  all_attempts: readonly AttemptFromCatalogForScreens[],
): HomeScreenSlice["calendar"] {
  const counts = new Map<string, number>();
  for (const attempt of all_attempts) {
    const day = calendar_day_key_from_instant(attempt.started_at);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const lead = monday_based_weekday_of_first_of_month(month_key);
  const first_day_key = `${month_key}-01`;
  const days = days_in_utc_month(month_key);
  const total_cells = Math.ceil((lead + days) / 7) * 7;
  const cells: HomeCalendarCellForPage[] = [];
  for (let index = 0; index < total_cells; index += 1) {
    const day_key = shift_calendar_day_key(first_day_key, index - lead);
    cells.push({
      calendar_day_key: day_key,
      day_number: Number(day_key.slice(8, 10)),
      whether_other_month: calendar_month_key_from_day_key(day_key) !== month_key,
      run_count: counts.get(day_key) ?? 0,
      whether_shown: day_key === shown_day_key,
      whether_today: day_key === today_day_key,
      whether_pickable: day_key <= today_day_key,
    });
  }
  const this_month = calendar_month_key_from_day_key(today_day_key);
  return {
    month_key,
    month_words: words_for_calendar_month_key(month_key),
    previous_month_key: shift_calendar_month_key(month_key, -1),
    next_month_key: month_key < this_month ? shift_calendar_month_key(month_key, 1) : null,
    weekday_words: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    cells,
    key_words:
      "A day in a box had runs. Past days with no runs can still be opened. Future days cannot be picked.",
  };
}

function home_screen_slice_from(
  home: HomeDayLineScreenChrome,
  input: ScreenPayloadBuildInput,
): HomeScreenSlice {
  const attempt_by_key = new Map(input.all_attempts.map((a) => [a.recording_key, a]));
  const day_word = home.whether_shown_day_is_today ? "today" : "this day";
  const rows: HomeRowForPage[] = home.rows.map((row) => {
    const [latest, ...older] = row.attempts_on_shown_day;
    const small = older.slice(0, HOME_ROW_MOST_SMALL_TILES);
    const gathered = older.slice(HOME_ROW_MOST_SMALL_TILES);
    const tile = (t: HomeAttemptTileForPage) =>
      home_tile_for_page(
        t,
        attempt_by_key.get(t.recording_key),
        input.lines_by_recording_key[t.recording_key],
        input.late_alarm_joins ?? [],
      );
    return {
      thing_kind: row.thing_kind,
      thing_name: row.thing_name,
      plain_words: null,
      whether_run_again_shown: whether_the_workbench_can_run_thing_again(row.thing_name),
      count_words: `${plural(row.attempts_on_shown_day.length, "attempt", "attempts")} ${day_word} · ${row.attempts_in_all_count} in all`,
      latest_tile: latest ? tile(latest) : null,
      small_tiles: small.map(tile),
      gathered_tile: gathered.length
        ? {
            count: gathered.length,
            oldest_started_at: gathered[gathered.length - 1]!.started_at,
            newest_started_at: gathered[0]!.started_at,
          }
        : null,
      later_pointer: row.later_pointer,
      earlier_pointer: row.earlier_pointer,
      whether_first_attempt_is_on_shown_day: row.whether_first_attempt_is_on_shown_day,
    };
  });
  const nothing_ran =
    rows.length === 0 || rows.every((row) => row.latest_tile === null)
      ? home.last_day_that_had_runs_label
        ? `Nothing ran on this day; the last day with runs is ${home.last_day_that_had_runs_label}.`
        : "Nothing ran on this day, and no day has runs yet."
      : null;
  return {
    filter_choices: [
      ...FILTER_CHOICES.map((choice) => ({
        filter_key: choice.filter_key,
        words:
          choice.filter_key === "what_ran_this_day" && !home.whether_shown_day_is_today
            ? "what ran this day"
            : choice.words,
        whether_on: choice.filter_key === home.which_home_row_filter_is_on,
      })),
      ...(home_filter_fault_for_one_gate_row === "draw_the_files_choice"
        ? [{ filter_key: "files", words: "files", whether_on: false }]
        : []),
    ],
    shown_day_key: home.calendar_day_key_being_shown,
    today_day_key: home.today_calendar_day_key,
    day_words: home.day_label,
    whether_shown_day_is_today: home.whether_shown_day_is_today,
    previous_day_key: shift_calendar_day_key(home.calendar_day_key_being_shown, -1),
    next_day_key: home.whether_shown_day_is_today
      ? null
      : shift_calendar_day_key(home.calendar_day_key_being_shown, 1),
    calendar: calendar_for_month(
      home.calendar_month_key_being_shown,
      home.calendar_day_key_being_shown,
      home.today_calendar_day_key,
      input.all_attempts,
    ),
    nothing_ran_words: nothing_ran,
    rows,
  };
}

function running_tab_for(
  attempt: AttemptFromCatalogForScreens,
  now_ms: number,
): BarRunningTab {
  const started = Date.parse(attempt.started_at);
  const how = how_started_words_for_attempt(attempt.how_started);
  const facts = [
    `attempt ${attempt.attempt_number_for_thing}`,
    running_clock_words(Number.isFinite(started) ? now_ms - started : 0),
  ];
  if (how) {
    facts.push(how);
  }
  return {
    recording_key: attempt.recording_key,
    thing_name: attempt.thing_name,
    facts_words: facts.join(" · "),
  };
}

/**
 * The bar's and the strip's word for an attempt's ending: null while it runs or when it finished
 * (§2.18, §6.1). An outcome that is none of the three the workbench knows is kept and shows
 * `ending not known`; it is never drawn as finished.
 */
function ended_word_for(outcome: string | null | undefined): string | null {
  const word = ending_word_for_attempt_outcome(outcome);
  return word === "running" || word === "finished" ? null : word;
}

export function build_home_bar_run_and_compare_screen_payloads(
  input: ScreenPayloadBuildInput,
): {
  bar_screen_slice: BarScreenSlice;
  home_screen_slice?: HomeScreenSlice;
  run_strip_screen_slice?: RunStripScreenSlice;
  run_map_layout_slice?: RunMapLayoutSlice;
  compare_flip_screen_slice?: CompareFlipScreenSlice;
  /** The code of the call whose card is shown, when the request named one (:1129). */
  code_of_the_card_shown?: CodeOfTheCardShown;
  /** The code of the call whose following card is shown when a pinned card is also open. */
  code_of_the_following_card_shown?: CodeOfTheCardShown;
} {
  const attempt_by_key = new Map(input.all_attempts.map((a) => [a.recording_key, a]));

  /* The bar (§2). Running tabs are tier 1 only, newest first, at most three shown. */
  const running = [...input.running_attempts].sort((a, b) =>
    b.started_at.localeCompare(a.started_at),
  );
  const running_tabs = running.map((attempt) => running_tab_for(attempt, input.now_ms));
  const bar_screen_slice: BarScreenSlice = {
    opened_tabs: input.opened_tabs.map((tab) => {
      if (tab.which_watched_recording_tier === "tier_2") {
        return {
          tab_kind: "tier_2_scratch" as const,
          tab_key: tab.tab_key,
          thing_name: "",
          attempt_number_for_thing: null,
          ended_word: null,
          scratch_trigger_words: tab.scratch_trigger_words ?? null,
        };
      }
      const meta = attempt_by_key.get(tab.tab_key);
      return {
        tab_kind: "tier_1_run" as const,
        tab_key: tab.tab_key,
        thing_name: meta?.thing_name ?? tab.tab_key,
        attempt_number_for_thing: meta?.attempt_number_for_thing ?? null,
        ended_word: ended_word_for(meta?.outcome),
        scratch_trigger_words: null,
      };
    }),
    running: {
      count: running_tabs.length,
      visible_tabs: running_tabs.slice(0, 3),
      overflow_tabs: running_tabs.slice(3),
    },
    whether_simulation_controls_visible: input.whether_simulation_controls_visible,
  };

  /* Home (§3). While the rows are frozen the page keeps their order and tiles, and uses this
     slice only to grow running tiles and to count new attempts for "N new attempts, show them"
     (§3.26, §3.38–39); so the slice is built either way. */
  let home_screen_slice: HomeScreenSlice | undefined;
  if (
    input.home &&
    (input.which_screen_is_visible === "home" ||
      input.which_screen_is_visible === "compare_choosing")
  ) {
    home_screen_slice = home_screen_slice_from(input.home, input);
  }

  /* The run strip and the map (§6–10). */
  let run_strip_screen_slice: RunStripScreenSlice | undefined;
  let run_map_layout_slice: RunMapLayoutSlice | undefined;
  let code_of_the_card_shown: CodeOfTheCardShown | undefined;
  let code_of_the_following_card_shown: CodeOfTheCardShown | undefined;
  if (input.active_run && input.which_screen_is_visible === "run_tab") {
    const whether_temporary_run = input.active_run.which_watched_recording_tier === "tier_2";
    const whether_temporary_run_lines_are_gone =
      whether_temporary_run && input.active_run.whether_temporary_run_lines_are_gone === true;
    const meta = whether_temporary_run ? undefined : attempt_by_key.get(input.active_run.recording_key);
    const run = read_recorded_run_from_dev_log_lines(input.active_run.lines);
    /* The card of one call: its code comes from the stored code record of the build, read once
       this tick. No other tick carries code, so the box slice stays within RS4's budget (:1129). */
    const call_id_whose_card_is_shown =
      typeof input.active_run.call_id_whose_card_is_shown === "string" &&
      input.active_run.call_id_whose_card_is_shown
        ? input.active_run.call_id_whose_card_is_shown
        : "";
    code_of_the_card_shown = call_id_whose_card_is_shown
      ? build_code_of_the_card_shown(run, call_id_whose_card_is_shown, input.active_run.code_record_of_this_build, {
          build: input.active_run.build_id_of_the_shown_call ?? "",
        })
      : undefined;
    const call_id_whose_following_card_is_shown =
      typeof input.active_run.call_id_whose_following_card_is_shown === "string" &&
      input.active_run.call_id_whose_following_card_is_shown
        ? input.active_run.call_id_whose_following_card_is_shown
        : "";
    code_of_the_following_card_shown = call_id_whose_following_card_is_shown
      ? build_code_of_the_card_shown(
          run,
          call_id_whose_following_card_is_shown,
          input.active_run.code_record_of_the_following_card_build,
          { build: input.active_run.build_id_of_the_following_card_call ?? "" },
        )
      : undefined;
    /* A kept run is live until it ends. A temporary run has no ending record, so it is live while
       any of its calls is still open. A temporary run whose lines are gone is not live. */
    const whether_live = whether_temporary_run_lines_are_gone
      ? false
      : whether_temporary_run
        ? run.calls_in_tree_order.length === 0 || run.calls_in_tree_order.some((call) => call.ended_step_index === null)
        : meta
          ? meta.outcome === null
          : !run.whether_run_ended;
    const cards_of_calls = [
      ...(code_of_the_card_shown && call_id_whose_card_is_shown
        ? [{ call_id: call_id_whose_card_is_shown, code: code_of_the_card_shown }]
        : []),
      ...(code_of_the_following_card_shown && call_id_whose_following_card_is_shown
        ? [{ call_id: call_id_whose_following_card_is_shown, code: code_of_the_following_card_shown }]
        : []),
    ];
    const layout = build_run_map_layout_from_recorded_run(run, {
      whether_live,
      ...(cards_of_calls.length > 0 ? { cards_of_calls } : {}),
    });
    const same_thing = meta
      ? input.all_attempts
          .filter((a) => a.thing_name === meta.thing_name)
          .sort((a, b) => a.attempt_number_for_thing - b.attempt_number_for_thing)
      : [];
    const at = meta
      ? same_thing.findIndex((a) => a.recording_key === meta.recording_key)
      : -1;
    /* A temporary run has no thing: no name, no kind, no attempt number. */
    const thing_name = whether_temporary_run ? "" : (meta?.thing_name ?? input.active_run.recording_key);
    const kind = thing_kind_for_home_row(thing_name);
    /* The strip's one state word (§6.1). A kept run reads its ending from its attempt row, or
       from the run's own `run ended` line when no row says it; an ending none of the three is
       `ending not known`, never finished. A temporary run's word is its own (`running` or
       `finished`), never a `run ended` word. */
    const ending_word = ending_word_for_attempt_outcome(
      meta ? meta.outcome : run.run_outcome,
    );
    const state_word = whether_live
      ? "running"
      : whether_temporary_run
        ? "finished"
        : ending_word === "running"
          ? "ending not known"
          : ending_word;
    /* The alarm's join (:422): on the attempt that set an alarm which rang afterwards, one
       line for each, opening the alarm's own kept run; on the alarm's run, which attempt set
       it. Nothing is drawn into the map from here. */
    const late_alarm_joins = input.late_alarm_joins ?? [];
    const alarm_key = input.active_run.recording_key;
    const late_alarm_lines = whether_temporary_run
      ? []
      : late_alarm_joins.flatMap((join) => {
          if (
            join.joined_to_recording_key !== alarm_key ||
            !join.alarm_recording_key
          ) {
            return [];
          }
          const words = late_alarm_line_words(join.set_at, join.rang_at);
          return words
            ? [{ words, alarm_recording_key: join.alarm_recording_key }]
            : [];
        });
    const alarm_that_set_this_run = whether_temporary_run
      ? undefined
      : late_alarm_joins.find(
          (join) => join.alarm_recording_key === alarm_key,
        );
    run_strip_screen_slice = {
      recording_key: input.active_run.recording_key,
      thing_kind_words: whether_temporary_run ? "" : kind === "story" ? "Story" : kind === "test" ? "Test" : "File",
      thing_name,
      plain_words: null,
      attempt_number_for_thing: meta?.attempt_number_for_thing ?? 0,
      state_word,
      ...(input.active_run.how_many_later_lines_were_not_kept !== undefined
        ? {
            how_many_later_lines_were_not_kept:
              input.active_run.how_many_later_lines_were_not_kept,
          }
        : {}),
      error_message: meta?.outcome === "error" ? meta.outcome_error_message : null,
      previous_attempt_recording_key: at > 0 ? same_thing[at - 1]!.recording_key : null,
      next_attempt_recording_key:
        at >= 0 && at < same_thing.length - 1 ? same_thing[at + 1]!.recording_key : null,
      last_record_words:
        whether_live && run.last_record_at_ms !== null
          ? last_record_words(input.now_ms - run.last_record_at_ms)
          : null,
      total_walk_step_count: layout.steps.length,
      calendar_day_key_of_attempt: meta ? calendar_day_key_from_instant(meta.started_at) : "",
      next_attempt_number_for_thing: whether_temporary_run
        ? 0
        : same_thing.reduce((most, a) => Math.max(most, a.attempt_number_for_thing), 0) + 1,
      note_plain_text: meta?.note_plain_text ?? "",
      ...(late_alarm_lines.length > 0 ? { late_alarm_lines } : {}),
      ...(alarm_that_set_this_run
        ? { set_by_words: `set by attempt ${alarm_that_set_this_run.joined_to_attempt_number}` }
        : {}),
      ...(whether_temporary_run
        ? {
            whether_temporary_run: true,
            scratch_trigger_words: input.active_run.trigger_words_for_temporary_run || null,
          }
        : {}),
      ...(whether_temporary_run_lines_are_gone ? { whether_temporary_run_lines_are_gone: true } : {}),
    };
    run_map_layout_slice = {
      recording_key: input.active_run.recording_key,
      whether_run_is_live: whether_live,
      layout,
      ...(input.active_run.lines_inside_the_call_whose_inside_is_open !== undefined
        ? {
            lines_inside_the_call_whose_inside_is_open: [
              ...input.active_run.lines_inside_the_call_whose_inside_is_open,
            ],
          }
        : {}),
      ...(whether_temporary_run ? { whether_temporary_run: true } : {}),
    };
  }

  /* Compare (§5): one shared map for attempts of one thing. */
  let compare_flip_screen_slice: CompareFlipScreenSlice | undefined;
  if (input.compare && input.which_screen_is_visible === "compare_tab") {
    const keys = input.compare.list_of_recording_keys_in_flip_order;
    const things = new Set(keys.map((key) => attempt_by_key.get(key)?.thing_name ?? key));
    const whether_same_thing = things.size === 1;
    const lines_by_key = input.compare.lines_by_recording_key;
    const matched = whether_same_thing
      ? build_compare_shared_layout_and_attempt_contents(
          lines_by_key,
          keys,
          input.compare.which_recording_key_is_baseline,
        )
      : null;
    const own: Record<string, CallTreeLayoutModel> = {};
    if (!whether_same_thing) {
      for (const key of keys) {
        own[key] = build_run_map_layout_from_recorded_run(
          read_recorded_run_from_dev_log_lines(lines_by_key[key] ?? []),
        );
      }
    }
    compare_flip_screen_slice = {
      list_of_recording_keys_in_flip_order: keys,
      which_recording_key_is_baseline: input.compare.which_recording_key_is_baseline,
      attempt_numbers_in_flip_order: keys.map(
        (key) => attempt_by_key.get(key)?.attempt_number_for_thing ?? 0,
      ),
      whether_same_thing,
      shared_layout: matched ? matched.shared_layout : null,
      attempts: matched ? matched.attempts : [],
      own_layout_by_recording_key: whether_same_thing ? null : own,
    };
  }

  return {
    bar_screen_slice,
    home_screen_slice,
    run_strip_screen_slice,
    run_map_layout_slice,
    compare_flip_screen_slice,
    code_of_the_card_shown,
    code_of_the_following_card_shown,
  };
}
