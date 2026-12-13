/**
 * Home day-line poll fields and calendar-day helpers (screen §3).
 * Wire names used by piece 8 day-line repair (Exact poll-table row still open in law).
 */

export type HomeRowFilterOnWhiteboard =
  | "what_ran_this_day"
  | "all_stories"
  | "other_tests"
  | "files";

export type HomeDayLineWhenVisibleOnPoll = {
  which_home_row_filter_is_on: HomeRowFilterOnWhiteboard;
  calendar_day_key_being_shown: string;
  calendar_month_key_being_shown: string;
  whether_calendar_panel_is_open: boolean;
};

/** UTC calendar day key YYYY-MM-DD from an ISO timestamp or Date. */
export function calendar_day_key_from_instant(instant: Date | string): string {
  const date =
    typeof instant === "string" ? new Date(instant) : new Date(instant.getTime());
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function utc_calendar_day_key_for_today(): string {
  return calendar_day_key_from_instant(new Date());
}

export function calendar_month_key_from_day_key(day_key: string): string {
  return day_key.slice(0, 7);
}

export function shift_calendar_day_key(
  day_key: string,
  delta_days: number,
): string {
  const [y, m, d] = day_key.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  date.setUTCDate(date.getUTCDate() + delta_days);
  return calendar_day_key_from_instant(date);
}

export function shift_calendar_month_key(
  month_key: string,
  delta_months: number,
): string {
  const [y, m] = month_key.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, 1));
  date.setUTCMonth(date.getUTCMonth() + delta_months);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

const WEEKDAY_WORDS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const MONTH_WORDS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Words for the day being shown, such as "Tuesday 10 November 2026" (screen §3.2).
 * Composed by hand: date formatters differ on whether they put a comma after the weekday.
 */
export function words_for_calendar_day_key(day_key: string): string {
  return `${words_for_calendar_day_key_without_year(day_key)} ${day_key.slice(0, 4)}`;
}

/** "Thursday 12 November", for the earlier and later tiles (screen §3.31). */
export function words_for_calendar_day_key_without_year(day_key: string): string {
  const [y, m, d] = day_key.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  return `${WEEKDAY_WORDS[date.getUTCDay()]} ${d} ${MONTH_WORDS[m! - 1]}`;
}

/** "November 2026", for the calendar's top line (screen §3.7). */
export function words_for_calendar_month_key(month_key: string): string {
  const [y, m] = month_key.split("-").map(Number);
  return `${MONTH_WORDS[m! - 1]} ${y}`;
}

export function days_in_utc_month(month_key: string): number {
  const [y, m] = month_key.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

/** Monday=0 … Sunday=6 for the first day of the UTC month. */
export function monday_based_weekday_of_first_of_month(
  month_key: string,
): number {
  const [y, m] = month_key.split("-").map(Number);
  const sunday_based = new Date(Date.UTC(y!, m! - 1, 1)).getUTCDay();
  return (sunday_based + 6) % 7;
}

export function parse_home_day_line_when_visible_from_poll_body(
  raw: unknown,
): HomeDayLineWhenVisibleOnPoll {
  const today = utc_calendar_day_key_for_today();
  const fallback: HomeDayLineWhenVisibleOnPoll = {
    which_home_row_filter_is_on: "what_ran_this_day",
    calendar_day_key_being_shown: today,
    calendar_month_key_being_shown: calendar_month_key_from_day_key(today),
    whether_calendar_panel_is_open: false,
  };
  if (!raw || typeof raw !== "object") {
    return fallback;
  }
  const body = raw as Record<string, unknown>;
  const filter = String(body.which_home_row_filter_is_on ?? "");
  const allowed: HomeRowFilterOnWhiteboard[] = [
    "what_ran_this_day",
    "all_stories",
    "other_tests",
    "files",
  ];
  const which_home_row_filter_is_on = allowed.includes(
    filter as HomeRowFilterOnWhiteboard,
  )
    ? (filter as HomeRowFilterOnWhiteboard)
    : "what_ran_this_day";
  const day = String(body.calendar_day_key_being_shown ?? today);
  const calendar_day_key_being_shown = /^\d{4}-\d{2}-\d{2}$/.test(day)
    ? day
    : today;
  const month_raw = String(
    body.calendar_month_key_being_shown ??
      calendar_month_key_from_day_key(calendar_day_key_being_shown),
  );
  const calendar_month_key_being_shown = /^\d{4}-\d{2}$/.test(month_raw)
    ? month_raw
    : calendar_month_key_from_day_key(calendar_day_key_being_shown);
  return {
    which_home_row_filter_is_on,
    calendar_day_key_being_shown,
    calendar_month_key_being_shown,
    whether_calendar_panel_is_open: Boolean(
      body.whether_calendar_panel_is_open,
    ),
  };
}
