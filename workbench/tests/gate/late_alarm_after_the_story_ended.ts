/**
 * T23: a story sets an alarm for 30 seconds later, the story ends, then the alarm rings.
 *
 * Law, low_level_spec.md:
 *  - DL42 (:282): "Every entry the platform can call is watched: `fetch`, `alarm`, queue and
 *    scheduled entries, and public methods called from another program. Work that no story
 *    started opens a tier 2 run where the profile allows it. An alarm that a story set, and
 *    that rings after that story has ended, gets its own kept run, joined to that story. The
 *    finished attempt never changes."
 *  - the alarm paragraph (:422): "The finished attempt stays exactly as it was when it ended.
 *    Lines of that alarm are not appended to the finished attempt. After the finished attempt's
 *    `run ended`, RS10 still answers later lines for that recording key 200 with
 *    `run_closed: true` and does not keep them. The alarm gets its own kept run, which holds
 *    only what the alarm did. The finished attempt gets one line: "set an alarm · it rang 30 s
 *    later · open". Clicking it opens the alarm's own kept run. The alarm's run says "set by
 *    attempt 3". The alarm run is joined to the story by the story's recording key and attempt
 *    number. Fields of that join, on the alarm run's `run ended` line:
 *    `joined_to_recording_key`, `joined_to_attempt_number`, `set_at`, `rang_at`."
 *  - T23 (:1420): the row's own line of the test table.
 *  - screen (:1684): "the finished attempt's screen shows one line: ... That run's screen says
 *    "set by attempt 3". The finished attempt's map stays as it was when the attempt ended."
 *  - CL4 (:203): "Every alarm and timer says which clock it uses. It fires by that clock's
 *    current instant. The exception is a Durable Object alarm, which uses real time".
 *
 * The driver is workbench-owned test code only. The starter opens the tier 1 recording (the
 * story); the story makes one watched call and one watched call that makes two watched outside
 * calls reaching a test-owned Durable Object; that object sets the platform's alarm 30 seconds
 * after the named clock's instant, then sets it again 15 seconds later, reading the real clock
 * around each set; the story ends; the clock moves 30 seconds; `runDurableObjectAlarm` rings the
 * later alarm; the alarm handler does one little watched call.
 */

import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import type { LateAlarmJoinRow } from "../../workbench_program/call_home_catalog_for_home_and_running_bar";
import type { HomeTileForPage } from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";
import type { PollAnswerForGate } from "./poll_boxes_and_trigger";

/** One of the workbench's locked clock names (CL1, :205). */
export const THE_NAMED_CLOCK_FOR_THE_LATE_ALARM = "wait_timer_clock_for_situation_worker";

/**
 * The named clock's instant when the story starts; the alarm is set 30 seconds after it.
 * It is far in the future so the platform alarm (real time, CL4) does not fire by itself while
 * the test runs: the test rings it at once with `runDurableObjectAlarm`.
 */
export const THE_INSTANT_THE_STORY_STARTS = "2126-01-01T09:00:00.000Z";

/** The law's "30 seconds later" (:422, T23). */
export const THIRTY_SECONDS_IN_MILLISECONDS = 30_000;

/** The later set of the same alarm: 45 seconds after the named clock's instant (a reschedule). */
export const FORTY_FIVE_SECONDS_IN_MILLISECONDS = 45_000;

/** The thing whose third attempt sets the alarm (the law's words are "set by attempt 3"). */
export const THE_THING_THAT_SETS_THE_ALARM = "10.7-late-alarm";

/**
 * The fresh thing of the re-armed-alarm scenario: its story attempt sets the alarm once, the
 * story ends, and the platform alarm is later re-armed to another instant outside the story.
 */
export const THE_REARMED_STORY_THING = "10.7-rearmed-late-alarm";

/** The fresh alarm object whose alarm the story sets and the test re-arms after the story. */
export const THE_REARMED_ALARM_OBJECT_NAME = "the-rearmed-late-alarm-story-object";

/** The re-armed instant: 90 seconds after the named clock's instant (CL4, a platform alarm). */
export const NINETY_SECONDS_IN_MILLISECONDS = 90_000;

/**
 * The fresh thing of the door-entered-alarm scenario: the story has no open call frame of its
 * own and enters its alarm object directly through the recording door, so the door program's
 * lines are stored in the story run under call ids starting `0.1-`. The alarm kept run must
 * never reuse any of them.
 */
export const THE_DOOR_ENTERED_STORY_THING = "10.7-door-entered-late-alarm";

/** The fresh alarm object the door-entered story sets its alarm on. */
export const THE_DOOR_ENTERED_ALARM_OBJECT_NAME =
  "the-door-entered-late-alarm-story-object";

/** The one watched call the story makes, so the finished attempt has content of its own. */
export const THE_STORY_WORK_FUNCTION_NAME = "the_story_work";

/**
 * The story's watched call that makes the two outside calls: first sets the alarm, then sets
 * it again for the later instant. Both outside calls cross from inside it, so the object's
 * entries are numbered under that call, never under the bare root the alarm's kept run also
 * starts from (two door-entered programs in one isolate would otherwise share call ids).
 */
export const THE_STORY_SETS_THE_ALARM_FUNCTION_NAME = "the_story_sets_the_alarm";
export const SET_THE_ALARM_FUNCTION_NAME =
  "set_an_alarm_for_30_seconds_later_on_the_named_clock";
export const SET_THE_ALARM_AGAIN_FUNCTION_NAME =
  "set_the_alarm_again_for_45_seconds_later_on_the_named_clock";

/**
 * The watched work the object does after its `setAlarm` window, so a `set_at` stamped when the
 * fetch returns is measurably later than the moment the alarm was really set (CL4).
 */
export const THE_WORK_AFTER_THE_ALARM_IS_SET_FUNCTION_NAME =
  "the_work_after_the_alarm_is_set";

/** How long that work really takes on the real clock (CL4). */
export const MILLISECONDS_OF_WORK_AFTER_THE_ALARM_IS_SET = 20;

/** The little watched work the alarm handler does when the alarm rings. */
export const THE_LATE_ALARM_WORK_FUNCTION_NAME = "the_late_alarm_work";

/** The test-owned object's name; its alarm is the one the story sets. */
export const THE_ALARM_OBJECT_NAME = "the-late-alarm-story-object";

/** The route the story's outside call uses to ask the object to set its alarm. */
export const SET_THE_ALARM_PATH =
  "/set_an_alarm_for_30_seconds_later_on_the_named_clock";

/**
 * The one line the finished attempt shows after the alarm rang (:422, :1684), around the
 * number of seconds it really took:
 * "set an alarm · it rang 30 s later · open". The law's fixed words are checked; the number
 * is read (see CANNOT JUDGE below).
 */
export const THE_ALARM_LINE_START = "set an alarm · it rang ";
export const THE_ALARM_LINE_END = " s later · open";

/** The alarm run's own screen words (:422, T23). */
export const THE_SET_BY_WORDS = "set by attempt 3";

/**
 * CANNOT JUDGE: the alarm line's exact number, 30.
 *
 * The alarm paragraph (:422) says "set an alarm · it rang 30 s later · open", but CL4 (:203)
 * says "The exception is a Durable Object alarm, which uses real time": here the alarm is set
 * at real now and rung at once by `runDurableObjectAlarm`, so the two moments the join keeps
 * (`set_at`, `rang_at`) are milliseconds apart, not 30 seconds. The named clock is a test
 * registry and the product never reads it (its own `read_time` takes the product's clock name),
 * so no honest step makes the difference exactly 30 seconds without waiting on wall time,
 * which CL says tests do not do. The line's shape and its other words are judged; the number
 * is read and required to be a whole number, and this line records why 30 itself is not
 * demanded - never silently accepting any number.
 */
export const CANNOT_JUDGE_THE_ALARM_LINES_SECONDS =
  `CANNOT JUDGE: the alarm line's exact "30 s" (the alarm paragraph :422 against CL4 :203); the seconds are read as a whole number, and the shape and the other words are checked.`;

/** The real-clock window the object read around one `setAlarm` call (CL4). */
export type AlarmSetWindowForTheRow = {
  before_epoch_ms: number;
  after_epoch_ms: number;
};

/**
 * The test-owned Durable Object of this row, before the recording door wraps it (the gate
 * worker entry exports the wrapped class for the binding).
 *
 * Its fetch is called inside the story. It is reached through the recording door, so the
 * story's recording is open in it; it sets the platform's alarm for the instant the request
 * names, read from the named clock plus 30 seconds, and a second request sets it again for the
 * later instant. The door notes each alarm change into the home catalog, so the alarm can be
 * joined to the story when it rings.
 *
 * Around each `setAlarm` it reads the real clock (CL4), keeping the window of the last one, and
 * then does more watched work before it answers: a stamp taken when the fetch returns is
 * measurably later than the moment the alarm was set.
 *
 * Its alarm handler does a little watched work: one watched call. When the alarm rings after
 * the story has ended, the product runs it in the alarm's own kept run, never the finished
 * attempt's.
 */
export class LateAlarmStoryDurableObjectBeforeWrapping {
  /** The window around the latest `setAlarm` call, kept for the row's `set_at` check. */
  window_of_the_last_alarm_set: AlarmSetWindowForTheRow | null = null;

  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === SET_THE_ALARM_PATH) {
      const body = (await request.json()) as { fire_at_epoch_ms?: number };
      const fire_at_epoch_ms = Number(body.fire_at_epoch_ms ?? 0);
      if (!Number.isFinite(fire_at_epoch_ms) || fire_at_epoch_ms <= 0) {
        return new Response("the alarm's fire instant was not given", {
          status: 400,
        });
      }
      const before_epoch_ms = Date.now();
      await this.state.storage.setAlarm(fire_at_epoch_ms);
      this.window_of_the_last_alarm_set = {
        before_epoch_ms,
        after_epoch_ms: Date.now(),
      };
      // More watched work before the answer: the real clock has moved on when it returns.
      run_call_inside_its_frame(
        {
          went_in_kind: "function_went_in",
          came_out_kind: "function_came_out",
        },
        0,
        THE_WORK_AFTER_THE_ALARM_IS_SET_FUNCTION_NAME,
        undefined,
        false,
        () => [],
        () => {
          const spin_until_epoch_ms =
            Date.now() + MILLISECONDS_OF_WORK_AFTER_THE_ALARM_IS_SET;
          while (Date.now() < spin_until_epoch_ms) {
            // Waiting on the real clock the alarm uses (CL4).
          }
        },
      );
      return Response.json({ alarm_set_for_epoch_ms: fire_at_epoch_ms });
    }
    return new Response("late alarm probe route not found", { status: 404 });
  }

  async alarm(): Promise<void> {
    run_call_inside_its_frame(
      {
        went_in_kind: "function_went_in",
        came_out_kind: "function_came_out",
      },
      0,
      THE_LATE_ALARM_WORK_FUNCTION_NAME,
      undefined,
      false,
      () => [],
      () => undefined,
    );
  }
}

/** The strip's alarm fields, as the workbench program draws them (:422, :1684). */
export type RunStripAlarmFieldsForTheRow = {
  /** The finished attempt's lines, one for each alarm it set that rang afterwards. */
  late_alarm_lines?: Array<{ words: string; alarm_recording_key: string }>;
  /** The alarm's own kept run: which attempt set it, "set by attempt 3". */
  set_by_words?: string;
};

/** One Home tile's alarm-run fields as the poll answers them (screen §3.23–24, LW10). */
export type HomeTileSnapshotForTheLateAlarm = {
  recording_key: string;
  attempt_number_for_thing: number;
  /** True when this tile is the row's latest/large tile; false for a small tile. */
  whether_large_tile: boolean;
  /** True when the poll's tile itself carries the field, even as null (contract). */
  whether_field_is_present: boolean;
  /** Runtime-safe read of the tile's alarm_run_of_attempt_number, null when absent. */
  alarm_run_of_attempt_number: number | null;
  /** The drawn HTML segment of this one tile, from its data-key to its closing div. */
  drawn_tile_html: string;
};

/** Home after the late alarm rang, and after one later attempt was recorded. */
export type HomeSnapshotForTheLateAlarm = {
  thing_row_count: number;
  alarm_run_tile: HomeTileSnapshotForTheLateAlarm | null;
  story_attempt_tile: HomeTileSnapshotForTheLateAlarm | null;
  later_attempt_tile: HomeTileSnapshotForTheLateAlarm | null;
};

/** Runtime-safe read of the tile's alarm-run marker field while the product may not carry it. */
export function alarm_run_of_attempt_number_of_tile(
  tile: HomeTileForPage,
): number | null {
  return (
    (tile as HomeTileForPage & { alarm_run_of_attempt_number?: number | null })
      .alarm_run_of_attempt_number ?? null
  );
}

/** True when the poll's tile carries the alarm-run marker field itself, even as null. */
export function whether_tile_carries_alarm_run_of_attempt_number_field(
  tile: HomeTileForPage,
): boolean {
  return Object.prototype.hasOwnProperty.call(tile, "alarm_run_of_attempt_number");
}

/** The HTML segment of one drawn Home tile, found by its data-key attribute. */
export function html_of_one_home_tile(
  html: string,
  recording_key: string,
): string {
  const marker = `data-key="tile-${recording_key}"`;
  const at = html.indexOf(marker);
  if (at === -1) {
    return "";
  }
  const element_start = html.lastIndexOf("<div", at);
  const element_end = html.indexOf("</div>", at);
  if (element_start === -1 || element_end === -1) {
    return "";
  }
  return html.slice(element_start, element_end + "</div>".length);
}

/** Everything the row read, before any of it is judged. */
export type TraceOfTheLateAlarm = {
  story_recording_key: string;
  story_attempt_number: number;
  finished_lines_before: Array<Record<string, unknown>>;
  finished_lines_after: Array<Record<string, unknown>>;
  /** The program rows of the finished attempt's run store, before and after the alarm. */
  finished_program_rows_before: string[];
  finished_program_rows_after: string[];
  finished_screen_before: PollAnswerForGate | null;
  finished_screen_after: PollAnswerForGate | null;
  /** The alarm lines the finished attempt's strip holds (its joins, from the home catalog). */
  late_alarm_lines: Array<{ words: string; alarm_recording_key: string }>;
  /** The alarm's own kept run's screen, read through the poll of its recording key. */
  alarm_screen: PollAnswerForGate | null;
  /** The alarm's own kept run's stored lines, read from the shared run store by its key. */
  alarm_stored_lines: Array<Record<string, unknown>>;
  /** The alarm's own kept run's strip words, from its screen. */
  alarm_set_by_words: string | null;
  /** The two instants the story set, in order: the first alarm, then the later one that replaced it. */
  the_first_fire_at_epoch_ms: number;
  the_later_fire_at_epoch_ms: number;
  /** The join rows of this alarm object the home catalog held when the story ended. */
  alarm_join_rows_before_ringing: LateAlarmJoinRow[];
  /** The join rows of this alarm object the home catalog held after the alarm rang. */
  alarm_join_rows_after_ringing: LateAlarmJoinRow[];
  /** The object's real-clock window around its last `setAlarm` call (CL4). */
  window_of_the_last_alarm_set: AlarmSetWindowForTheRow | null;
  /** Home after the alarm rang: the alarm's large tile and the story attempt's tile. */
  home_after_ringing: HomeSnapshotForTheLateAlarm;
  /** Home after one later attempt was recorded: the alarm run is now a small tile. */
  home_after_later_attempt: HomeSnapshotForTheLateAlarm;
};

/** Everything the re-armed alarm scenario read, before any of it is judged. */
export type TraceOfTheRearmedLateAlarm = {
  story_recording_key: string;
  story_attempt_number: number;
  finished_lines_before: Array<Record<string, unknown>>;
  finished_lines_after: Array<Record<string, unknown>>;
  finished_program_rows_before: string[];
  finished_program_rows_after: string[];
  finished_screen_before: PollAnswerForGate | null;
  finished_screen_after: PollAnswerForGate | null;
  late_alarm_lines: Array<{ words: string; alarm_recording_key: string }>;
  alarm_screen: PollAnswerForGate | null;
  alarm_stored_lines: Array<Record<string, unknown>>;
  alarm_set_by_words: string | null;
  /** The instant the story set the alarm for. */
  the_first_fire_at_epoch_ms: number;
  /** The new instant the alarm was re-armed to outside the story, at which it rang. */
  the_rearmed_fire_at_epoch_ms: number;
  /** The join rows of this object before the re-armed alarm rang: the pending join for the first set. */
  alarm_join_rows_before_ringing: LateAlarmJoinRow[];
  /** The join rows of this object after the re-armed alarm rang. */
  alarm_join_rows_after_ringing: LateAlarmJoinRow[];
  /** The object's real-clock window around the story's `setAlarm` call (CL4). */
  window_of_the_last_alarm_set: AlarmSetWindowForTheRow | null;
};

/** Everything the door-entered-alarm scenario read, before any of it is judged. */
export type TraceOfTheDoorEnteredLateAlarm = {
  story_recording_key: string;
  /** The finished attempt's stored lines, including the door-entered program's calls. */
  story_stored_lines: Array<Record<string, unknown>>;
  /** The alarm's own kept run's stored lines, read from the shared run store by its key. */
  alarm_stored_lines: Array<Record<string, unknown>>;
};

/** Every text inside a poll answer, at any depth: the screen's words, wherever the page keeps them. */
export function every_text_in(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(every_text_in);
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(every_text_in);
  }
  return [];
}

/** How many times the words appear, counted across every text (a text may hold them twice). */
export function how_many_times_the_words_appear(
  texts: readonly string[],
  words: string,
): number {
  let count = 0;
  for (const text of texts) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(words, from);
      if (at === -1) {
        break;
      }
      count += 1;
      from = at + words.length;
    }
  }
  return count;
}

/** The number of seconds inside "set an alarm · it rang N s later · open", or null for any other text. */
export function seconds_in_the_alarm_line(words: string): number | null {
  if (!words.startsWith(THE_ALARM_LINE_START) || !words.endsWith(THE_ALARM_LINE_END)) {
    return null;
  }
  const middle = words.slice(THE_ALARM_LINE_START.length, words.length - THE_ALARM_LINE_END.length);
  if (!/^\d+$/.test(middle)) {
    return null;
  }
  return Number(middle);
}

/** The identity of one stored line, for telling whether the alarm run repeats the story's lines. */
function the_identity_of_one_line(line: Record<string, unknown>): string {
  return JSON.stringify({
    moment: line.moment,
    call: line.call,
    called_by: line.called_by,
    position: line.position,
    data: line.data,
  });
}

function short_lines(lines: readonly Record<string, unknown>[]): string {
  return JSON.stringify(
    lines
      .slice(0, 6)
      .map((line) => `${String(line.moment)} (call ${String(line.call)})`),
  );
}

/** The join rows of one alarm object, each with its fire instant and whether it rang. */
function join_rows_in_words(rows: readonly LateAlarmJoinRow[]): string {
  if (rows.length === 0) {
    return "no join rows";
  }
  return rows
    .map(
      (row) =>
        `fire at ${row.alarm_fire_at_epoch_ms} ${
          row.alarm_recording_key ? `(rung as ${row.alarm_recording_key})` : "(pending)"
        }`,
    )
    .join(", ");
}

/**
 * The row's own checks, in this order:
 *  1. the finished attempt's stored rows are unchanged;
 *  2. opening the alarm line shows one kept run: the strip holds one alarm line with a
 *     recording key;
 *  3. that kept run holds only the alarm's lines;
 *  4. its screen says "set by attempt 3";
 *  5. the finished attempt's screen shows the one alarm line, with the law's fixed words, and
 *     its map stays as it was;
 *  6. its `run ended` holds the four join fields, with the story's key and attempt number;
 *  7. an alarm set twice leaves one pending join, for the later set, and the run that rang is
 *     joined with that later set;
 *  8. `set_at` is the moment the alarm was really set (inside the object's window around
 *     `setAlarm`, CL4), and it is the moment the drawn line counts from.
 */
export function assert_the_late_alarm_kept_its_own_run(
  trace: TraceOfTheLateAlarm,
): void {
  const before = JSON.stringify(trace.finished_lines_before);
  const after = JSON.stringify(trace.finished_lines_after);
  if (before !== after) {
    throw new Error(
      `The finished attempt's stored rows: the alarm must not change them (DL42, :422); before the alarm there were ${trace.finished_lines_before.length} lines and after it ${trace.finished_lines_after.length}.`,
    );
  }
  if (
    trace.finished_program_rows_before.join(",") !==
    trace.finished_program_rows_after.join(",")
  ) {
    throw new Error(
      `The finished attempt's stored rows: the alarm must not change them (DL42, :422); its run store's program rows were ${JSON.stringify(trace.finished_program_rows_before)} and are now ${JSON.stringify(trace.finished_program_rows_after)} - a late delivery reached the finished attempt and wrote its program row before RS10 refused its lines.`,
    );
  }

  if (trace.late_alarm_lines.length !== 1) {
    throw new Error(
      `The alarm's kept run: opening the alarm line must show one kept run (T23); the finished attempt's strip holds ${trace.late_alarm_lines.length} alarm line(s): ${JSON.stringify(trace.late_alarm_lines)}.`,
    );
  }
  const the_alarm_line = trace.late_alarm_lines[0]!;
  if (!the_alarm_line.alarm_recording_key) {
    throw new Error(
      `The alarm's kept run: the alarm line must name the kept run it opens (T23); it holds no recording key: ${JSON.stringify(the_alarm_line)}.`,
    );
  }

  const run_ended_lines = trace.alarm_stored_lines.filter(
    (line) => line.moment === "run ended",
  );
  if (run_ended_lines.length !== 1) {
    throw new Error(
      `The alarm run's stored lines: exactly one \`run ended\` must be stored (RS10); got ${run_ended_lines.length}: ${short_lines(trace.alarm_stored_lines)}.`,
    );
  }
  const story_line_identities = new Set(
    trace.finished_lines_before.map(the_identity_of_one_line),
  );
  const repeated_story_lines = trace.alarm_stored_lines.filter((line) =>
    story_line_identities.has(the_identity_of_one_line(line)),
  );
  if (repeated_story_lines.length > 0) {
    throw new Error(
      `The alarm run's stored lines: the alarm's run holds only what the alarm did (:422); ${repeated_story_lines.length} of its lines are the finished attempt's own: ${short_lines(repeated_story_lines)}.`,
    );
  }
  /* Table 1.4 gives `function_went_in` the data `given`, `on`, `level`, `called_at_line` and
     `function_came_out` its answer: no line data holds a function's name, and the name lives on
     the place row - which this call has none of, because the frame helper passes place 0. The
     alarm's work is identified by its own call: one call id with both a went-in and a came-out
     line, and that call id is none of the story's. */
  const story_call_ids = new Set(
    trace.finished_lines_before.map((line) => String(line.call ?? "")),
  );
  const went_in_call_ids = new Set(
    trace.alarm_stored_lines
      .filter((line) => line.moment === "function_went_in")
      .map((line) => String(line.call ?? "")),
  );
  const the_alarms_own_call = trace.alarm_stored_lines.some(
    (line) =>
      line.moment === "function_came_out" &&
      went_in_call_ids.has(String(line.call ?? "")) &&
      !story_call_ids.has(String(line.call ?? "")),
  );
  if (!the_alarms_own_call) {
    throw new Error(
      `The alarm run's stored lines: the alarm's watched work must leave its own ${JSON.stringify(THE_LATE_ALARM_WORK_FUNCTION_NAME)} call, with a function_went_in and a function_came_out under one call id that is none of the story's (:422, table 1.4); the run holds ${short_lines(trace.alarm_stored_lines)}.`,
    );
  }

  if (trace.alarm_set_by_words !== THE_SET_BY_WORDS) {
    throw new Error(
      `The alarm run's screen: it must say ${JSON.stringify(THE_SET_BY_WORDS)} (:422, T23); it says ${JSON.stringify(trace.alarm_set_by_words)}.`,
    );
  }

  const map_before = JSON.stringify(
    trace.finished_screen_before?.run_map_layout_slice?.layout ?? null,
  );
  const map_after = JSON.stringify(
    trace.finished_screen_after?.run_map_layout_slice?.layout ?? null,
  );
  if (map_before !== map_after) {
    throw new Error(
      "The finished attempt's screen: its map must stay as it was when the attempt ended (:1684), and the alarm must not draw into it.",
    );
  }
  const the_seconds = seconds_in_the_alarm_line(the_alarm_line.words);
  if (the_seconds === null) {
    throw new Error(
      `The finished attempt's screen: it must show one line ${JSON.stringify(THE_ALARM_LINE_START + "<N>" + THE_ALARM_LINE_END)} (:422, T23, :1684); it shows ${JSON.stringify(the_alarm_line.words)}.`,
    );
  }

  const ending = run_ended_lines[0]!;
  const join = (ending.data ?? {}) as Record<string, unknown>;
  for (const field of [
    "joined_to_recording_key",
    "joined_to_attempt_number",
    "set_at",
    "rang_at",
  ]) {
    if (join[field] === undefined || join[field] === null || join[field] === "") {
      throw new Error(
        `The alarm run's run ended: it must hold ${field} (:422); it holds ${JSON.stringify(join)}.`,
      );
    }
  }
  if (String(join.joined_to_recording_key) !== trace.story_recording_key) {
    throw new Error(
      `The alarm run's run ended: joined_to_recording_key must be the story's recording key ${JSON.stringify(trace.story_recording_key)} (:422); it is ${JSON.stringify(join.joined_to_recording_key)}.`,
    );
  }
  if (Number(join.joined_to_attempt_number) !== 3) {
    throw new Error(
      `The alarm run's run ended: joined_to_attempt_number must be the attempt that set the alarm, attempt 3 (:422, T23; the story ran as attempt ${trace.story_attempt_number}); it is ${JSON.stringify(join.joined_to_attempt_number)}.`,
    );
  }
  for (const field of ["set_at", "rang_at"]) {
    if (Number.isNaN(Date.parse(String(join[field])))) {
      throw new Error(
        `The alarm run's run ended: ${field} must be an instant (:422); it is ${JSON.stringify(join[field])}.`,
      );
    }
  }

  /* 7. Setting the alarm again replaces it on the platform, so it must replace its join too:
     one pending join for the object, for the later set; and the run that rang is joined with
     that later set (DL42, :422). */
  const pending_joins = trace.alarm_join_rows_before_ringing.filter(
    (join_row) => !join_row.alarm_recording_key,
  );
  if (pending_joins.length !== 1) {
    throw new Error(
      `The alarm's join rows: an alarm set twice must leave one pending join, not one for each set (DL42, :422); the catalog held ${pending_joins.length} pending join(s) for the object: ${join_rows_in_words(trace.alarm_join_rows_before_ringing)}.`,
    );
  }
  if (pending_joins[0]!.alarm_fire_at_epoch_ms !== trace.the_later_fire_at_epoch_ms) {
    throw new Error(
      `The alarm's join rows: the pending join must be for the alarm the platform keeps, the later set at ${trace.the_later_fire_at_epoch_ms} (DL42, :422); it is for ${pending_joins[0]!.alarm_fire_at_epoch_ms}, and the story set ${trace.the_first_fire_at_epoch_ms} first and ${trace.the_later_fire_at_epoch_ms} after.`,
    );
  }
  const the_join_of_the_rung_run = trace.alarm_join_rows_after_ringing.find(
    (join_row) => join_row.alarm_recording_key === the_alarm_line.alarm_recording_key,
  );
  if (!the_join_of_the_rung_run) {
    throw new Error(
      `The alarm's join rows: the kept run ${JSON.stringify(the_alarm_line.alarm_recording_key)} must be the join's own run (DL42, :422); the catalog holds ${join_rows_in_words(trace.alarm_join_rows_after_ringing)}.`,
    );
  }
  if (the_join_of_the_rung_run.alarm_fire_at_epoch_ms !== trace.the_later_fire_at_epoch_ms) {
    throw new Error(
      `The alarm's join rows: the run that rang must be joined to the story with the later set at ${trace.the_later_fire_at_epoch_ms} (DL42, :422); it is joined with ${the_join_of_the_rung_run.alarm_fire_at_epoch_ms}, and the story sets fired at ${trace.the_first_fire_at_epoch_ms} and ${trace.the_later_fire_at_epoch_ms}.`,
    );
  }
  if (
    the_join_of_the_rung_run.joined_to_recording_key !== trace.story_recording_key ||
    Number(the_join_of_the_rung_run.joined_to_attempt_number) !== 3
  ) {
    throw new Error(
      `The alarm's join rows: the run that rang must be joined to the story ${JSON.stringify(trace.story_recording_key)} as attempt 3 (DL42, :422); it is joined to ${JSON.stringify(the_join_of_the_rung_run.joined_to_recording_key)} as attempt ${the_join_of_the_rung_run.joined_to_attempt_number}.`,
    );
  }

  /* 8. `set_at` is the moment the alarm was really set, from the real clock a Durable Object
     alarm uses (CL4), and the finished attempt's line counts its seconds from it. */
  const window_of_the_set = trace.window_of_the_last_alarm_set;
  const set_at_ms = Date.parse(String(join.set_at));
  if (!window_of_the_set) {
    throw new Error(
      `The alarm run's set_at: the object recorded no window around its setAlarm call, so the moment cannot be judged (CL4); the join holds set_at ${JSON.stringify(join.set_at)}.`,
    );
  }
  if (
    !(
      set_at_ms >= window_of_the_set.before_epoch_ms &&
      set_at_ms <= window_of_the_set.after_epoch_ms
    )
  ) {
    const whether_after = set_at_ms > window_of_the_set.after_epoch_ms;
    const how_far_ms = whether_after
      ? set_at_ms - window_of_the_set.after_epoch_ms
      : window_of_the_set.before_epoch_ms - set_at_ms;
    throw new Error(
      `The alarm run's set_at: it must be the moment the alarm was set, inside [${window_of_the_set.before_epoch_ms}, ${window_of_the_set.after_epoch_ms}], which the object read around its setAlarm call on the real clock (CL4, :422); it is ${set_at_ms} (${JSON.stringify(join.set_at)}), ${how_far_ms} ms ${whether_after ? "after" : "before"} the window.`,
    );
  }
  const rang_at_ms = Date.parse(String(join.rang_at));
  const whole_seconds_from_the_two_moments = Math.max(
    0,
    Math.round((rang_at_ms - set_at_ms) / 1000),
  );
  if (the_seconds !== whole_seconds_from_the_two_moments) {
    throw new Error(
      `The alarm run's set_at: the finished attempt draws ${the_seconds} s, so the two moments it counts from must give the same (CL4, :422); rang_at ${JSON.stringify(join.rang_at)} - set_at ${JSON.stringify(join.set_at)} is ${whole_seconds_from_the_two_moments} s.`,
    );
  }

  /* 9. Home (§3.23–24, LW10): the alarm kept run's tile reads "alarm run of attempt 3" on
     both its large latest tile after ringing and its small older tile after a later attempt;
     the story attempt's tile reads no alarm-run marker, and neither does the later attempt. */
  const story_attempt_number = trace.story_attempt_number;
  const expected_marker_words = `alarm run of attempt ${story_attempt_number}`;
  const require_home_tile = (
    snapshot: HomeSnapshotForTheLateAlarm,
    stage: string,
    which: "alarm_run_tile" | "story_attempt_tile" | "later_attempt_tile",
    expected_attempt_number: number,
    expected_large_tile: boolean,
    expected_marker: number | null,
  ): HomeTileSnapshotForTheLateAlarm => {
    if (snapshot.thing_row_count !== 1) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, Home must hold one row for ${THE_THING_THAT_SETS_THE_ALARM} (LW10); it holds ${snapshot.thing_row_count} row(s).`,
      );
    }
    const tile = snapshot[which];
    if (!tile) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, Home must show attempt ${expected_attempt_number} of ${THE_THING_THAT_SETS_THE_ALARM} in that row (screen §3.23–24, LW10); it is not among the row's tiles.`,
      );
    }
    if (tile.attempt_number_for_thing !== expected_attempt_number) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, the tile must be attempt ${expected_attempt_number} (LW10); it is attempt ${tile.attempt_number_for_thing}.`,
      );
    }
    if (tile.whether_large_tile !== expected_large_tile) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, attempt ${expected_attempt_number} must be drawn as ${expected_large_tile ? "the large latest tile" : "a small older tile"} (screen §3.22–24); it is ${tile.whether_large_tile ? "the large latest tile" : "a small tile"}.`,
      );
    }
    if (!tile.whether_field_is_present) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, the Home poll must carry alarm_run_of_attempt_number on attempt ${expected_attempt_number}'s tile (contract, LW10); the field is absent.`,
      );
    }
    if (tile.alarm_run_of_attempt_number !== expected_marker) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, attempt ${expected_attempt_number}'s alarm_run_of_attempt_number must be ${JSON.stringify(expected_marker)} (screen §3.23–24, LW10); it is ${JSON.stringify(tile.alarm_run_of_attempt_number)}.`,
      );
    }
    if (tile.drawn_tile_html === "") {
      throw new Error(
        `The alarm run's Home tile: ${stage}, the drawn Home tile for attempt ${expected_attempt_number} was not found in the rendered page (screen §3.23–24); its HTML segment is empty.`,
      );
    }
    if (expected_marker === null) {
      if (tile.drawn_tile_html.includes("alarm run of attempt")) {
        throw new Error(
          `The alarm run's Home tile: ${stage}, attempt ${expected_attempt_number}'s drawn tile must show no alarm-run marker words (screen §3.23–24, LW10); its tile HTML holds ${JSON.stringify(tile.drawn_tile_html)}.`,
        );
      }
    } else if (!tile.drawn_tile_html.includes(expected_marker_words)) {
      throw new Error(
        `The alarm run's Home tile: ${stage}, attempt ${expected_attempt_number}'s drawn tile must show the exact words ${JSON.stringify(expected_marker_words)} (screen §3.23–24, LW10); its tile HTML holds ${JSON.stringify(tile.drawn_tile_html)}.`,
      );
    }
    return tile;
  };

  require_home_tile(
    trace.home_after_ringing,
    "after the alarm rang",
    "alarm_run_tile",
    story_attempt_number + 1,
    true,
    story_attempt_number,
  );
  require_home_tile(
    trace.home_after_ringing,
    "after the alarm rang",
    "story_attempt_tile",
    story_attempt_number,
    false,
    null,
  );
  require_home_tile(
    trace.home_after_later_attempt,
    "after one later attempt of the same thing",
    "alarm_run_tile",
    story_attempt_number + 1,
    false,
    story_attempt_number,
  );
  require_home_tile(
    trace.home_after_later_attempt,
    "after one later attempt of the same thing",
    "story_attempt_tile",
    story_attempt_number,
    false,
    null,
  );
  require_home_tile(
    trace.home_after_later_attempt,
    "after one later attempt of the same thing",
    "later_attempt_tile",
    story_attempt_number + 2,
    true,
    null,
  );
}

/**
 * The re-armed alarm's own checks in the same row order: the story set the alarm once, ended,
 * the alarm was re-armed to another instant outside the recording, then it rang with the
 * platform's instant for that re-armed alarm. The pending join is still the story's join; when
 * the re-armed alarm rings it claims that join, records the instant it actually rang on it, and
 * gets its own kept run joined to the story (:422, DL42).
 */
export function assert_the_rearmed_late_alarm_kept_its_own_run(
  trace: TraceOfTheRearmedLateAlarm,
): void {
  const before = JSON.stringify(trace.finished_lines_before);
  const after = JSON.stringify(trace.finished_lines_after);
  if (before !== after) {
    throw new Error(
      `The finished attempt's stored rows: the alarm must not change them (DL42, :422); before the alarm there were ${trace.finished_lines_before.length} lines and after it ${trace.finished_lines_after.length}.`,
    );
  }
  if (
    trace.finished_program_rows_before.join(",") !==
    trace.finished_program_rows_after.join(",")
  ) {
    throw new Error(
      `The finished attempt's stored rows: the alarm must not change them (DL42, :422); its run store's program rows were ${JSON.stringify(trace.finished_program_rows_before)} and are now ${JSON.stringify(trace.finished_program_rows_after)} - a late delivery reached the finished attempt and wrote its program row before RS10 refused its lines.`,
    );
  }

  if (trace.late_alarm_lines.length !== 1) {
    throw new Error(
      `The alarm's kept run: opening the alarm line must show one kept run (T23); the finished attempt's strip holds ${trace.late_alarm_lines.length} alarm line(s): ${JSON.stringify(trace.late_alarm_lines)}.`,
    );
  }
  const the_alarm_line = trace.late_alarm_lines[0]!;
  if (!the_alarm_line.alarm_recording_key) {
    throw new Error(
      `The alarm's kept run: the alarm line must name the kept run it opens (T23); it holds no recording key: ${JSON.stringify(the_alarm_line)}.`,
    );
  }

  const run_ended_lines = trace.alarm_stored_lines.filter(
    (line) => line.moment === "run ended",
  );
  if (run_ended_lines.length !== 1) {
    throw new Error(
      `The alarm run's stored lines: exactly one \`run ended\` must be stored (RS10); got ${run_ended_lines.length}: ${short_lines(trace.alarm_stored_lines)}.`,
    );
  }
  const story_line_identities = new Set(
    trace.finished_lines_before.map(the_identity_of_one_line),
  );
  const repeated_story_lines = trace.alarm_stored_lines.filter((line) =>
    story_line_identities.has(the_identity_of_one_line(line)),
  );
  if (repeated_story_lines.length > 0) {
    throw new Error(
      `The alarm run's stored lines: the alarm's run holds only what the alarm did (:422); ${repeated_story_lines.length} of its lines are the finished attempt's own: ${short_lines(repeated_story_lines)}.`,
    );
  }
  const story_call_ids = new Set(
    trace.finished_lines_before.map((line) => String(line.call ?? "")),
  );
  const went_in_call_ids = new Set(
    trace.alarm_stored_lines
      .filter((line) => line.moment === "function_went_in")
      .map((line) => String(line.call ?? "")),
  );
  const the_alarms_own_call = trace.alarm_stored_lines.some(
    (line) =>
      line.moment === "function_came_out" &&
      went_in_call_ids.has(String(line.call ?? "")) &&
      !story_call_ids.has(String(line.call ?? "")),
  );
  if (!the_alarms_own_call) {
    throw new Error(
      `The alarm run's stored lines: the alarm's watched work must leave its own ${JSON.stringify(THE_LATE_ALARM_WORK_FUNCTION_NAME)} call, with a function_went_in and a function_came_out under one call id that is none of the story's (:422, table 1.4); the run holds ${short_lines(trace.alarm_stored_lines)}.`,
    );
  }

  const expected_set_by_words = `set by attempt ${trace.story_attempt_number}`;
  if (trace.alarm_set_by_words !== expected_set_by_words) {
    throw new Error(
      `The alarm run's screen: it must say ${JSON.stringify(expected_set_by_words)} (:422, T23); it says ${JSON.stringify(trace.alarm_set_by_words)}.`,
    );
  }

  const map_before = JSON.stringify(
    trace.finished_screen_before?.run_map_layout_slice?.layout ?? null,
  );
  const map_after = JSON.stringify(
    trace.finished_screen_after?.run_map_layout_slice?.layout ?? null,
  );
  if (map_before !== map_after) {
    throw new Error(
      "The finished attempt's screen: its map must stay as it was when the attempt ended (:1684), and the alarm must not draw into it.",
    );
  }
  const the_seconds = seconds_in_the_alarm_line(the_alarm_line.words);
  if (the_seconds === null) {
    throw new Error(
      `The finished attempt's screen: it must show one line ${JSON.stringify(THE_ALARM_LINE_START + "<N>" + THE_ALARM_LINE_END)} (:422, T23, :1684); it shows ${JSON.stringify(the_alarm_line.words)}.`,
    );
  }

  const ending = run_ended_lines[0]!;
  const join = (ending.data ?? {}) as Record<string, unknown>;
  for (const field of [
    "joined_to_recording_key",
    "joined_to_attempt_number",
    "set_at",
    "rang_at",
  ]) {
    if (join[field] === undefined || join[field] === null || join[field] === "") {
      throw new Error(
        `The alarm run's run ended: it must hold ${field} (:422); it holds ${JSON.stringify(join)}.`,
      );
    }
  }
  if (String(join.joined_to_recording_key) !== trace.story_recording_key) {
    throw new Error(
      `The alarm run's run ended: joined_to_recording_key must be the story's recording key ${JSON.stringify(trace.story_recording_key)} (:422); it is ${JSON.stringify(join.joined_to_recording_key)}.`,
    );
  }
  if (Number(join.joined_to_attempt_number) !== trace.story_attempt_number) {
    throw new Error(
      `The alarm run's run ended: joined_to_attempt_number must be the attempt that set the alarm, attempt ${trace.story_attempt_number} (:422, T23; the story ran as attempt ${trace.story_attempt_number}); it is ${JSON.stringify(join.joined_to_attempt_number)}.`,
    );
  }
  for (const field of ["set_at", "rang_at"]) {
    if (Number.isNaN(Date.parse(String(join[field])))) {
      throw new Error(
        `The alarm run's run ended: ${field} must be an instant (:422); it is ${JSON.stringify(join[field])}.`,
      );
    }
  }

  /* 7. The re-arm after the story ended carries no recording door, so the pending join is still
     the story's one join for the first set. When the re-armed alarm rings, it claims that join
     and records on it the instant it actually rang (DL42, :422). */
  const pending_joins_before_ringing = trace.alarm_join_rows_before_ringing.filter(
    (join_row) => !join_row.alarm_recording_key,
  );
  if (pending_joins_before_ringing.length !== 1) {
    throw new Error(
      `The alarm's join rows: the story's one pending join must still be pending when the alarm is re-armed outside the story (DL42, :422); the catalog held ${pending_joins_before_ringing.length} pending join(s) for the object: ${join_rows_in_words(trace.alarm_join_rows_before_ringing)}.`,
    );
  }
  const the_pending_join = pending_joins_before_ringing[0]!;
  if (the_pending_join.alarm_fire_at_epoch_ms !== trace.the_first_fire_at_epoch_ms) {
    throw new Error(
      `The alarm's join rows: the pending join must stay for the story's set at ${trace.the_first_fire_at_epoch_ms} (DL42, :422); it is for ${the_pending_join.alarm_fire_at_epoch_ms}, and the alarm was only re-armed to ${trace.the_rearmed_fire_at_epoch_ms} outside the story.`,
    );
  }
  if (trace.alarm_join_rows_after_ringing.length !== 1) {
    throw new Error(
      `The alarm's join rows: the catalog must hold exactly one join row for the object after its re-armed alarm rang (DL42, :422); it holds ${trace.alarm_join_rows_after_ringing.length}: ${join_rows_in_words(trace.alarm_join_rows_after_ringing)}.`,
    );
  }
  const the_join_of_the_rung_run = trace.alarm_join_rows_after_ringing[0]!;
  if (the_join_of_the_rung_run.alarm_recording_key !== the_alarm_line.alarm_recording_key) {
    throw new Error(
      `The alarm's join rows: the kept run ${JSON.stringify(the_alarm_line.alarm_recording_key)} must be the join's own run (DL42, :422); the catalog holds ${join_rows_in_words(trace.alarm_join_rows_after_ringing)}.`,
    );
  }
  if (
    the_join_of_the_rung_run.alarm_fire_at_epoch_ms !==
    trace.the_rearmed_fire_at_epoch_ms
  ) {
    throw new Error(
      `The alarm's join rows: the claimed join must record the instant the re-armed alarm actually rang, ${trace.the_rearmed_fire_at_epoch_ms} (DL42, :422); it records ${the_join_of_the_rung_run.alarm_fire_at_epoch_ms}, and the story set ${trace.the_first_fire_at_epoch_ms} before the re-arm.`,
    );
  }
  if (
    the_join_of_the_rung_run.joined_to_recording_key !== trace.story_recording_key ||
    Number(the_join_of_the_rung_run.joined_to_attempt_number) !==
      trace.story_attempt_number
  ) {
    throw new Error(
      `The alarm's join rows: the run that rang must be joined to the story ${JSON.stringify(trace.story_recording_key)} as attempt ${trace.story_attempt_number} (DL42, :422); it is joined to ${JSON.stringify(the_join_of_the_rung_run.joined_to_recording_key)} as attempt ${the_join_of_the_rung_run.joined_to_attempt_number}.`,
    );
  }
  if (the_join_of_the_rung_run.set_at !== the_pending_join.set_at) {
    throw new Error(
      `The alarm's join rows: the claimed join's set_at must stay the story's original set moment ${JSON.stringify(the_pending_join.set_at)} (:422, CL4); it is ${JSON.stringify(the_join_of_the_rung_run.set_at)}.`,
    );
  }

  /* 8. `set_at` is the moment the alarm was really set, from the real clock a Durable Object
     alarm uses (CL4), and the finished attempt's line counts its seconds from it. */
  const window_of_the_set = trace.window_of_the_last_alarm_set;
  const set_at_ms = Date.parse(String(join.set_at));
  if (!window_of_the_set) {
    throw new Error(
      `The alarm run's set_at: the object recorded no window around its setAlarm call, so the moment cannot be judged (CL4); the join holds set_at ${JSON.stringify(join.set_at)}.`,
    );
  }
  if (
    !(
      set_at_ms >= window_of_the_set.before_epoch_ms &&
      set_at_ms <= window_of_the_set.after_epoch_ms
    )
  ) {
    const whether_after = set_at_ms > window_of_the_set.after_epoch_ms;
    const how_far_ms = whether_after
      ? set_at_ms - window_of_the_set.after_epoch_ms
      : window_of_the_set.before_epoch_ms - set_at_ms;
    throw new Error(
      `The alarm run's set_at: it must be the moment the alarm was set, inside [${window_of_the_set.before_epoch_ms}, ${window_of_the_set.after_epoch_ms}], which the object read around its setAlarm call on the real clock (CL4, :422); it is ${set_at_ms} (${JSON.stringify(join.set_at)}), ${how_far_ms} ms ${whether_after ? "after" : "before"} the window.`,
    );
  }
  const rang_at_ms = Date.parse(String(join.rang_at));
  const whole_seconds_from_the_two_moments = Math.max(
    0,
    Math.round((rang_at_ms - set_at_ms) / 1000),
  );
  if (the_seconds !== whole_seconds_from_the_two_moments) {
    throw new Error(
      `The alarm run's set_at: the finished attempt draws ${the_seconds} s, so the two moments it counts from must give the same (CL4, :422); rang_at ${JSON.stringify(join.rang_at)} - set_at ${JSON.stringify(join.set_at)} is ${whole_seconds_from_the_two_moments} s.`,
    );
  }
}

/** The distinct call ids of stored work lines, leaving out the `run ended` pseudo call "0". */
function call_ids_of_stored_work_lines(
  lines: readonly Record<string, unknown>[],
): string[] {
  const call_ids: string[] = [];
  for (const line of lines) {
    if (line.moment === "run ended") {
      continue;
    }
    const call = String(line.call ?? "");
    if (call === "" || call === "0") {
      continue;
    }
    if (!call_ids.includes(call)) {
      call_ids.push(call);
    }
  }
  return call_ids;
}

/**
 * The door-entered story's recording holds lines from a program entered at call 0 position 1
 * (call ids `0.1-<start id>-...`). The alarm kept run, entered in its own recording through the
 * door, must use different call ids: it holds only what the alarm did (:422), so none of its
 * call ids may also be one of the story recording's.
 */
export function assert_the_alarm_kept_run_shares_no_call_ids_with_the_story(
  trace: TraceOfTheDoorEnteredLateAlarm,
): void {
  const story_call_ids = call_ids_of_stored_work_lines(trace.story_stored_lines);
  const alarm_call_ids = call_ids_of_stored_work_lines(trace.alarm_stored_lines);
  if (alarm_call_ids.length === 0) {
    throw new Error(
      `The alarm's run holds only what the alarm did: the alarm kept run holds no call id of its own for story ${JSON.stringify(trace.story_recording_key)}; the story recording holds ${story_call_ids.length} call id(s).`,
    );
  }
  if (!story_call_ids.some((call) => call.startsWith("0.1-"))) {
    throw new Error(
      `The alarm's run holds only what the alarm did: the story recording holds no door-entered 0.1- call id to check the alarm kept run against; the story recording holds ${JSON.stringify(story_call_ids.slice(0, 12))}.`,
    );
  }
  const alarm_call_id_set = new Set(alarm_call_ids);
  const shared_call_ids = story_call_ids.filter((call) =>
    alarm_call_id_set.has(call),
  );
  if (shared_call_ids.length > 0) {
    const shown = shared_call_ids.slice(0, 12).join(", ");
    const more =
      shared_call_ids.length > 12
        ? `, ... (${shared_call_ids.length} in all)`
        : "";
    throw new Error(
      `The alarm's run holds only what the alarm did: the alarm kept run shares ${shared_call_ids.length} call id(s) with the story recording: ${shown}${more}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_late_alarm_row_in_order = [
  "The finished attempt's stored rows:",
  "The alarm's kept run:",
  "The alarm run's stored lines:",
  "The alarm's run holds only what the alarm did:",
  "The alarm run's screen:",
  "The finished attempt's screen:",
  "The alarm run's run ended:",
  "The alarm's join rows:",
  "The alarm run's set_at:",
  "The alarm run's Home tile:",
];

/**
 * T23's broken versions (:1420: "Only `fetch` is wrapped; or the alarm's lines are appended to
 * the finished attempt"), each one named text of the alarm code, run alone.
 */
export const broken_versions_of_the_late_alarm_row: BrokenVersionOfThisRow[] = [
  {
    name: "the alarm's lines are appended to the finished attempt",
    broken_version: {
      file: "starters/run_a_late_alarm_with_its_own_kept_run.ts",
      text: "claim.join.alarm_recording_key",
      by: "claim.join.joined_to_recording_key",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The finished attempt's stored rows:",
  },
  {
    name: "only fetch is wrapped",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/recording_door.ts",
      text: 'typeof original_alarm === "function"',
      by: "false",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The alarm's kept run:",
  },
  {
    name: "a re-armed alarm cannot claim its pending join",
    broken_version: {
      file: "workbench_program/late_alarm_join_claim.ts",
      text: "export const WHETHER_A_REARMED_ALARM_MAY_CLAIM_A_PENDING_JOIN = true;",
      by: "export const WHETHER_A_REARMED_ALARM_MAY_CLAIM_A_PENDING_JOIN = false;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The alarm's kept run:",
  },
  {
    name: "the alarm kept run reuses the story's door entry call ids",
    broken_version: {
      file: "starters/run_a_late_alarm_with_its_own_kept_run.ts",
      text: '{ calling_call_id: "0", position_under_calling_call: 2 }',
      by: '{ calling_call_id: "0", position_under_calling_call: 1 }',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The alarm's run holds only what the alarm did:",
  },
  {
    name: "the alarm run's Home tile hides its alarm-run marker",
    broken_version: {
      file: "whiteboard/render_home_rows_from_tick_payload.ts",
      text: "tile.alarm_run_of_attempt_number === null",
      by: "true",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The alarm run's Home tile:",
  },
];
