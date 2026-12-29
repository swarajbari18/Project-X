import {
  calendar_day_key_from_instant,
  calendar_month_key_from_day_key,
  laptop_local_calendar_day_key_for_today,
  words_for_calendar_day_key,
  words_for_calendar_day_key_without_year,
  type HomeDayLineWhenVisibleOnPoll,
  type HomeRowFilterOnWhiteboard,
} from "./home_day_line_for_poll_and_home_screen";
import type { ForeverKeptAttemptRowFromCatalog } from "./read_forever_kept_attempts_and_running_from_home_catalog";

/**
 * Home rows for the day and filter the page asked for (screen §3.17–40).
 * The program groups runs into rows, orders them, counts, and picks the tiles; the page paints.
 * Rejected: rows ordered by attempt number across different things; a gathered tile that
 * hides the latest attempt; "Run again" words invented for an unknown start.
 */

/** At most this many older attempts are small tiles; the rest are gathered in one tile (§3.28). */
export const HOME_ROW_MOST_SMALL_TILES = 6;

export type HomeAttemptTileForPage = {
  recording_key: string;
  attempt_number_for_thing: number;
  /** "error", "stopped", "no ending record" or "ending not known"; null when it finished or is running (§3.27). */
  outcome_word: string | null;
  whether_running: boolean;
  whether_note_exists: boolean;
  /** ISO instant; the page writes it as hours and minutes on the viewer's clock. */
  started_at: string;
};

export type HomePointerTileForPage = {
  attempt_number_for_thing: number;
  calendar_day_key: string;
  day_words: string;
};

export type HomeRowBuiltForWhiteboard = {
  thing_kind: "story" | "test" | "file";
  thing_name: string;
  attempts_on_shown_day: HomeAttemptTileForPage[];
  attempts_in_all_count: number;
  later_pointer: HomePointerTileForPage | null;
  earlier_pointer: HomePointerTileForPage | null;
  whether_first_attempt_is_on_shown_day: boolean;
};

export type HomeDayLineScreenChrome = {
  day_label: string;
  whether_shown_day_is_today: boolean;
  which_home_row_filter_is_on: HomeRowFilterOnWhiteboard;
  calendar_day_key_being_shown: string;
  calendar_month_key_being_shown: string;
  today_calendar_day_key: string;
  days_that_had_runs_in_calendar_month: Array<{
    calendar_day_key: string;
    run_count: number;
  }>;
  /** Newest calendar day that has at least one forever-kept attempt, if any. */
  last_calendar_day_key_that_had_runs: string | null;
  last_day_that_had_runs_label: string | null;
  rows: HomeRowBuiltForWhiteboard[];
};

/** Which kind of thing a name is (§3.20 "STORY", "TEST" or "FILE"). */
export function thing_kind_for_home_row(thing_name: string): "story" | "test" | "file" {
  if (/\.(ts|tsx|js|mjs)$/i.test(thing_name)) {
    return "file";
  }
  // Gate test rows are named by their test id from the plan manifest, such as "RS4-a" (§3.44, WR4).
  // Rejected: matching the letters "test" anywhere, which reads a story such as "latest-leads" as a test.
  if (/^[A-Z]+\d+[a-z]?-[a-z]$/.test(thing_name)) {
    return "test";
  }
  return "story";
}

function thing_matches_filter(
  thing_name: string,
  filter: HomeRowFilterOnWhiteboard,
): boolean {
  const kind = thing_kind_for_home_row(thing_name);
  if (filter === "other_tests") {
    return kind === "test";
  }
  if (filter === "all_stories") {
    return kind === "story";
  }
  return true;
}

/**
 * The fault a gate row switches on to prove its check: a tile drawn as the old code drew it,
 * either calling an unknown ending finished or ending a run that has no ending line. Only a
 * gate row calls this; a real poll never does.
 */
export type EndingWordFaultForOneGateRow =
  | "none"
  | "unknown_shows_finished"
  | "no_ending_line_ends_the_run";

let ending_word_fault_for_one_gate_row: EndingWordFaultForOneGateRow = "none";

export function switch_the_ending_word_fault_for_one_gate_row(
  fault: EndingWordFaultForOneGateRow,
): void {
  ending_word_fault_for_one_gate_row = fault;
}

/**
 * The one word for an attempt's ending (DL18, screen §3.27 and §6.1). `running` while no
 * `run ended` line has come. `finished`, `error` or `stopped` from that line's outcome.
 * `no ending record` when nothing of the run was kept. Any other outcome is kept and ends the
 * run, and shows `ending not known`: it is never called finished.
 */
export type EndingWordForAttempt =
  | "running"
  | "finished"
  | "error"
  | "stopped"
  | "no ending record"
  | "ending not known";

export function ending_word_for_attempt_outcome(
  outcome: string | null | undefined,
): EndingWordForAttempt {
  if (outcome === null || outcome === undefined) {
    return "running";
  }
  if (outcome === "finished") {
    return "finished";
  }
  if (outcome === "error") {
    return "error";
  }
  if (outcome === "stopped") {
    return "stopped";
  }
  if (outcome === "no_ending_record" || outcome === "no ending record") {
    return "no ending record";
  }
  return "ending not known";
}

function tile_from_catalog_row(
  attempt: ForeverKeptAttemptRowFromCatalog,
  whether_any_line_of_the_run_is_kept_by_recording_key: ReadonlyMap<string, boolean>,
): HomeAttemptTileForPage {
  let ending_word = ending_word_for_attempt_outcome(attempt.outcome);
  if (
    attempt.outcome !== null &&
    ending_word !== "finished" &&
    whether_any_line_of_the_run_is_kept_by_recording_key.get(attempt.recording_key) === false
  ) {
    // Both are needed (DL18): the component's door has answered (an outcome is set on the row)
    // and the run store answered that it holds no line of this run. Nothing of the run was ever
    // kept, so the ending is named as such instead of the outcome's word. A fresh attempt (no
    // outcome, no line yet) stays running, a run with kept lines and no `run ended` line stays
    // running after any restart, and an attempt already listed as finished stays so.
    ending_word = "no ending record";
  }
  let whether_running = ending_word === "running";
  let outcome_word: string | null =
    ending_word === "running" || ending_word === "finished" ? null : ending_word;
  if (
    ending_word_fault_for_one_gate_row === "unknown_shows_finished" &&
    ending_word === "ending not known"
  ) {
    // The fault: an unknown ending drawn as a finished one.
    outcome_word = null;
  } else if (
    ending_word_fault_for_one_gate_row === "no_ending_line_ends_the_run" &&
    ending_word === "running"
  ) {
    // The fault: a run with no ending line drawn as ended.
    whether_running = false;
    outcome_word = "finished";
  }
  return {
    recording_key: attempt.recording_key,
    attempt_number_for_thing: attempt.attempt_number_for_thing,
    outcome_word,
    whether_running,
    whether_note_exists: Boolean(attempt.note_plain_text?.trim()),
    started_at: attempt.started_at,
  };
}

export function count_runs_by_calendar_day_in_month(
  attempts: readonly ForeverKeptAttemptRowFromCatalog[],
  calendar_month_key_being_shown: string,
): Array<{ calendar_day_key: string; run_count: number }> {
  const counts = new Map<string, number>();
  for (const attempt of attempts) {
    const day = calendar_day_key_from_instant(attempt.started_at);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      continue;
    }
    if (calendar_month_key_from_day_key(day) !== calendar_month_key_being_shown) {
      continue;
    }
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([calendar_day_key, run_count]) => ({ calendar_day_key, run_count }))
    .sort((a, b) => a.calendar_day_key.localeCompare(b.calendar_day_key));
}

function pointer_from(attempt: ForeverKeptAttemptRowFromCatalog): HomePointerTileForPage {
  const day = calendar_day_key_from_instant(attempt.started_at);
  // "Thursday 12 November": the pointer tile names the day without its year (§3.31).
  return {
    attempt_number_for_thing: attempt.attempt_number_for_thing,
    calendar_day_key: day,
    day_words: words_for_calendar_day_key_without_year(day),
  };
}

function row_for_thing(
  thing_name: string,
  all_of_thing: ForeverKeptAttemptRowFromCatalog[],
  shown: string,
  whether_any_line_of_the_run_is_kept_by_recording_key: ReadonlyMap<string, boolean>,
): HomeRowBuiltForWhiteboard {
  const newest_first = all_of_thing
    .slice()
    .sort((a, b) => b.attempt_number_for_thing - a.attempt_number_for_thing);
  const on_day = newest_first.filter(
    (row) => calendar_day_key_from_instant(row.started_at) === shown,
  );
  const later = newest_first
    .filter((row) => calendar_day_key_from_instant(row.started_at) > shown)
    .sort((a, b) => a.attempt_number_for_thing - b.attempt_number_for_thing)[0];
  const earlier = newest_first.find(
    (row) => calendar_day_key_from_instant(row.started_at) < shown,
  );
  const first_attempt = newest_first[newest_first.length - 1];
  return {
    thing_kind: thing_kind_for_home_row(thing_name),
    thing_name,
    attempts_on_shown_day: on_day.map((attempt) =>
      tile_from_catalog_row(
        attempt,
        whether_any_line_of_the_run_is_kept_by_recording_key,
      ),
    ),
    attempts_in_all_count: all_of_thing.length,
    later_pointer: later ? pointer_from(later) : null,
    earlier_pointer: earlier ? pointer_from(earlier) : null,
    whether_first_attempt_is_on_shown_day: Boolean(
      first_attempt && calendar_day_key_from_instant(first_attempt.started_at) === shown,
    ),
  };
}

/**
 * The row whose latest attempt is newest is on top (§3.21). A running attempt counts as newest
 * (try_13 "newest_first"). Instants are ISO text, so plain comparison orders them; no locale
 * collation is used, because collation can sort punctuation before digits.
 */
function compare_rows_newest_first(a: HomeRowBuiltForWhiteboard, b: HomeRowBuiltForWhiteboard): number {
  const latest_a = a.attempts_on_shown_day[0];
  const latest_b = b.attempts_on_shown_day[0];
  if (!latest_a || !latest_b) {
    if (latest_a || latest_b) {
      return latest_a ? -1 : 1;
    }
    return a.thing_name < b.thing_name ? -1 : a.thing_name > b.thing_name ? 1 : 0;
  }
  if (latest_a.whether_running !== latest_b.whether_running) {
    return latest_a.whether_running ? -1 : 1;
  }
  if (latest_a.started_at !== latest_b.started_at) {
    return latest_a.started_at > latest_b.started_at ? -1 : 1;
  }
  return a.thing_name < b.thing_name ? -1 : a.thing_name > b.thing_name ? 1 : 0;
}

export function filter_home_rows_for_shown_calendar_day_and_row_filter(
  attempts: readonly ForeverKeptAttemptRowFromCatalog[],
  day_line: HomeDayLineWhenVisibleOnPoll,
  whether_any_line_of_the_run_is_kept_by_recording_key: ReadonlyMap<string, boolean>,
): HomeDayLineScreenChrome {
  const today = laptop_local_calendar_day_key_for_today();
  const shown = day_line.calendar_day_key_being_shown;
  const whether_shown_day_is_today = shown === today;
  const words = words_for_calendar_day_key(shown);
  const day_label = whether_shown_day_is_today ? `${words} · today` : words;

  const by_thing = new Map<string, ForeverKeptAttemptRowFromCatalog[]>();
  for (const attempt of attempts) {
    const list = by_thing.get(attempt.thing_name) ?? [];
    list.push(attempt);
    by_thing.set(attempt.thing_name, list);
  }

  const filter = day_line.which_home_row_filter_is_on;
  let rows: HomeRowBuiltForWhiteboard[] = [];
  for (const [thing_name, list] of by_thing) {
    if (filter === "what_ran_this_day") {
      const ran_on_day = list.some(
        (row) => calendar_day_key_from_instant(row.started_at) === shown,
      );
      if (!ran_on_day) {
        continue;
      }
    } else if (!thing_matches_filter(thing_name, filter)) {
      continue;
    }
    rows.push(
      row_for_thing(
        thing_name,
        list,
        shown,
        whether_any_line_of_the_run_is_kept_by_recording_key,
      ),
    );
  }

  // Rows with nothing on the shown day follow, by name.
  rows = rows.sort(compare_rows_newest_first);

  let last_calendar_day_key_that_had_runs: string | null = null;
  for (const attempt of attempts) {
    const day = calendar_day_key_from_instant(attempt.started_at);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      continue;
    }
    if (
      last_calendar_day_key_that_had_runs == null ||
      day > last_calendar_day_key_that_had_runs
    ) {
      last_calendar_day_key_that_had_runs = day;
    }
  }

  return {
    day_label,
    whether_shown_day_is_today,
    which_home_row_filter_is_on: filter,
    calendar_day_key_being_shown: shown,
    calendar_month_key_being_shown: day_line.calendar_month_key_being_shown,
    today_calendar_day_key: today,
    days_that_had_runs_in_calendar_month: count_runs_by_calendar_day_in_month(
      attempts,
      day_line.calendar_month_key_being_shown,
    ),
    last_calendar_day_key_that_had_runs,
    last_day_that_had_runs_label: last_calendar_day_key_that_had_runs
      ? words_for_calendar_day_key(last_calendar_day_key_that_had_runs)
      : null,
    rows,
  };
}
