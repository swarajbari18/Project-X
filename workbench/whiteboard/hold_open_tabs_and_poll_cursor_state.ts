import type { WhiteboardProfileFlagsForPage } from "../workbench_program/expose_active_workbench_profile_to_page";
import {
  calendar_month_key_from_day_key,
  laptop_local_calendar_day_key_for_today,
  type HomeDayLineWhenVisibleOnPoll,
  type HomeRowFilterOnWhiteboard,
} from "../workbench_program/home_day_line_for_poll_and_home_screen";

/**
 * In-memory client repository for the UI session: open tabs (in the order they were opened),
 * which tab is being looked at, the poll cursor N per watch tab, home freeze, compare choosing.
 * Rejected: localStorage as source of truth for N or line bodies. Only the list of opened tabs is
 * kept in the browser between reloads (screen §2.7); every line is read again from the program.
 */

export type OpenWatchTabState = {
  which_watched_recording_tier: "tier_1" | "tier_2";
  recording_key_for_tier_1?: string;
  ephemeral_watch_key_for_tier_2?: string;
  display_line_number_after_which_to_read: number;
  /** The lines the page already holds, as `{ program, number }` (RS4b). */
  client_known_line_identities: Array<{
    program: string;
    number: number;
  }>;
  /** The call whose box the person has opened, and the highest display number held for it (RS4). */
  call_id_whose_inside_is_open?: string;
  highest_display_line_number_page_holds_inside_the_open_call?: number;
};

/** One tab in the bar, left to right in the order it was opened. It never moves (screen §2.6). */
export type OpenedTabInBar =
  | { tab_kind: "tier_1_run"; tab_key: string }
  | { tab_kind: "tier_2_scratch"; tab_key: string }
  | { tab_kind: "compare"; tab_key: string; recording_keys_in_order_picked: string[] };

export type WhiteboardClientSessionState = {
  profile_flags: WhiteboardProfileFlagsForPage | null;
  which_screen_is_visible: "home" | "run_tab" | "compare_tab" | "compare_choosing";
  whether_home_rows_are_frozen: boolean;
  open_watch_tabs: OpenWatchTabState[];
  opened_tabs_in_bar: OpenedTabInBar[];
  /** "home", or the tab_key of the opened tab being looked at. */
  current_tab_key: string;
  /** The step shown while walking; at rest it is the last step (screen §10.1). */
  walk_step_index: number;
  total_walk_step_count: number;
  whether_walk_is_at_rest: boolean;
  /** The call whose card is pinned on the run page, or null: the poll asks for its code (:1107). */
  call_id_whose_card_is_shown: string | null;
  /** The call whose following card is shown when a pinned card is also open. */
  call_id_whose_following_card_is_shown: string | null;
  compare_selection: {
    list_of_recording_keys_in_flip_order: string[];
    which_recording_key_is_baseline: string;
  } | null;
  /** Which attempt of the compare tab is showing (screen §5.4). */
  compare_flip_index: number;
  /** While choosing attempts on home (screen §4): picked in order, numbered 1, 2, 3. */
  compare_choosing_picked_keys: string[];
  /** Home day line (screen §3): filter, shown day, calendar open — survives poll rebuild. */
  home_day_line: HomeDayLineWhenVisibleOnPoll;
  /** Keys of striped tabs the person closed this browser session. A closed key never opens a tab again. */
  ephemeral_watch_keys_closed_by_user_this_session: string[];
  /** The generation of the last answer applied; undefined until one has been. */
  last_poll_generation_seen_for_scratch_discovery: number | undefined;
  /** The log service's start id of the last answer applied; undefined until one has been. */
  last_dev_log_service_start_id_seen: string | undefined;
  /** Trigger words learned with a newly discovered scratch tab, before its first tab read. */
  scratch_trigger_words_learned_from_discovery: Record<string, string>;
  /** Scratch keys whose whole record came back empty while the log service was reachable. */
  ephemeral_watch_keys_whose_lines_are_gone: string[];
  /** Stored values the page has asked for and not received yet, as `{ program, value_number }`. */
  value_numbers_the_page_does_not_hold: Array<{ program: string; value_number: number }>;
  /** The pieces of stored values the page holds, keyed by program, value number and piece. */
  value_pieces_held: Record<string, string>;
  /** How many pieces each stored value has, keyed by program and value number: a text is whole only when every piece from 0 to pieces − 1 is held (DL36). */
  how_many_pieces_each_stored_value_has: Record<string, number>;
  /** The asks whose answer came and held no whole text: the box and the card say the text was not saved. */
  value_numbers_the_page_asked_and_the_answer_held_no_whole_text: Array<{ program: string; value_number: number }>;
};

const OPENED_TABS_STORAGE_KEY = "workbench_whiteboard_opened_tabs";

function default_home_day_line(): HomeDayLineWhenVisibleOnPoll {
  const today = laptop_local_calendar_day_key_for_today();
  return {
    which_home_row_filter_is_on: "what_ran_this_day",
    calendar_day_key_being_shown: today,
    calendar_month_key_being_shown: calendar_month_key_from_day_key(today),
    whether_calendar_panel_is_open: false,
  };
}

let session: WhiteboardClientSessionState | null = null;

export function create_empty_whiteboard_client_session(): WhiteboardClientSessionState {
  session = {
    profile_flags: null,
    which_screen_is_visible: "home",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [],
    opened_tabs_in_bar: [],
    current_tab_key: "home",
    walk_step_index: 0,
    total_walk_step_count: 0,
    whether_walk_is_at_rest: true,
    call_id_whose_card_is_shown: null,
    call_id_whose_following_card_is_shown: null,
    compare_selection: null,
    compare_flip_index: 0,
    compare_choosing_picked_keys: [],
    home_day_line: default_home_day_line(),
    ephemeral_watch_keys_closed_by_user_this_session: [],
    last_poll_generation_seen_for_scratch_discovery: undefined,
    last_dev_log_service_start_id_seen: undefined,
    scratch_trigger_words_learned_from_discovery: {},
    ephemeral_watch_keys_whose_lines_are_gone: [],
    value_numbers_the_page_does_not_hold: [],
    value_pieces_held: {},
    how_many_pieces_each_stored_value_has: {},
    value_numbers_the_page_asked_and_the_answer_held_no_whole_text: [],
  };
  return session;
}

/** A line's stored value marks are values the page does not hold yet; it asks for them next poll. */
export function remember_stored_value_marks_the_page_does_not_hold(
  marks: ReadonlyArray<{ program: string; value_number: number }>,
): void {
  const s = get_whiteboard_client_session();
  const known = new Set(
    s.value_numbers_the_page_does_not_hold.map((mark) => `${mark.program}\u0000${mark.value_number}`),
  );
  for (const mark of marks) {
    const key = `${mark.program}\u0000${mark.value_number}`;
    if (
      !known.has(key) &&
      !whether_every_piece_of_this_value_is_held(mark.program, mark.value_number) &&
      !Object.keys(s.value_pieces_held).some((held) => held.startsWith(`${key}\u0000`))
    ) {
      known.add(key);
      s.value_numbers_the_page_does_not_hold.push(mark);
    }
  }
}

/** Whether the page holds every piece of one stored value, from 0 to the number of pieces the delivery named (DL36). */
export function whether_every_piece_of_this_value_is_held(program: string, value_number: number): boolean {
  const s = get_whiteboard_client_session();
  const expected = s.how_many_pieces_each_stored_value_has[`${program}\u0000${value_number}`];
  if (!expected || expected < 1) {
    return false;
  }
  for (let piece = 0; piece < expected; piece += 1) {
    if (!(`${program}\u0000${value_number}\u0000${piece}` in s.value_pieces_held)) {
      return false;
    }
  }
  return true;
}

/** Pieces that arrived leave the ask list once every piece of their value is held. */
export function remember_value_pieces_the_page_now_holds(
  pieces: ReadonlyArray<{ program: string; value_number: number; piece: number; pieces: number; text: string }>,
): void {
  const s = get_whiteboard_client_session();
  for (const piece of pieces) {
    s.value_pieces_held[`${piece.program}\u0000${piece.value_number}\u0000${piece.piece}`] = piece.text;
  }
  for (const piece of pieces) {
    s.how_many_pieces_each_stored_value_has[`${piece.program}\u0000${piece.value_number}`] = piece.pieces;
  }
  s.value_numbers_the_page_does_not_hold = s.value_numbers_the_page_does_not_hold.filter(
    (mark) => !whether_every_piece_of_this_value_is_held(mark.program, mark.value_number),
  );
  // A text that is whole now shows again, also on the lines that said it was not saved. A text
  // whose answer held some pieces but not every one is not saved as a whole: the box and the
  // card say so (Stored values).
  s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text =
    s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.filter(
      (mark) => !whether_every_piece_of_this_value_is_held(mark.program, mark.value_number),
    );
  for (const piece of pieces) {
    if (whether_every_piece_of_this_value_is_held(piece.program, piece.value_number)) {
      continue;
    }
    if (
      s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.some(
        (mark) => mark.program === piece.program && mark.value_number === piece.value_number,
      )
    ) {
      continue;
    }
    s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.push({
      program: piece.program,
      value_number: piece.value_number,
    });
  }
}

/**
 * The answer of this tick has been applied: every ask still without a whole text was answered
 * and the answer held no whole text, so the box and the card say the text was not saved.
 */
export function remember_that_the_answer_for_the_asks_held_no_whole_text(): void {
  const s = get_whiteboard_client_session();
  for (const mark of s.value_numbers_the_page_does_not_hold) {
    if (whether_every_piece_of_this_value_is_held(mark.program, mark.value_number)) {
      continue;
    }
    if (
      s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.some(
        (asked) => asked.program === mark.program && asked.value_number === mark.value_number,
      )
    ) {
      continue;
    }
    s.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.push(mark);
  }
}

/** Whether the page asked for this value and the answer held no whole text. */
export function whether_the_page_asked_and_the_answer_held_no_whole_text(
  program: string,
  value_number: number,
): boolean {
  return get_whiteboard_client_session().value_numbers_the_page_asked_and_the_answer_held_no_whole_text.some(
    (asked) => asked.program === program && asked.value_number === value_number,
  );
}

/** The text of one stored value, joined from its pieces in order; undefined until every piece 0 to pieces − 1 is held. */
export function stored_value_text_held_by_the_page(program: string, value_number: number): string | undefined {
  if (!whether_every_piece_of_this_value_is_held(program, value_number)) {
    return undefined;
  }
  const s = get_whiteboard_client_session();
  const pieces = s.how_many_pieces_each_stored_value_has[`${program}\u0000${value_number}`]!;
  let text = "";
  for (let piece = 0; piece < pieces; piece += 1) {
    text += s.value_pieces_held[`${program}\u0000${value_number}\u0000${piece}`] ?? "";
  }
  return text;
}

export function remember_scratch_keys_whose_lines_are_gone(keys: string[]): void {
  get_whiteboard_client_session().ephemeral_watch_keys_whose_lines_are_gone = [...keys];
}

export function get_whiteboard_client_session(): WhiteboardClientSessionState {
  if (!session) {
    return create_empty_whiteboard_client_session();
  }
  return session;
}

export function set_profile_flags_on_whiteboard_session(flags: WhiteboardProfileFlagsForPage): void {
  get_whiteboard_client_session().profile_flags = flags;
}

/* ---------- keeping the opened tabs across a reload (screen §2.7) ---------- */

type StorageLike = { getItem(key: string): string | null; setItem(key: string, value: string): void };

function browser_storage(): StorageLike | null {
  const store = (globalThis as { localStorage?: StorageLike }).localStorage;
  return store ?? null;
}

function save_opened_tabs(): void {
  const store = browser_storage();
  if (!store) {
    return;
  }
  try {
    store.setItem(OPENED_TABS_STORAGE_KEY, JSON.stringify(get_whiteboard_client_session().opened_tabs_in_bar));
  } catch {
    // A browser that refuses storage still works; its tabs just do not survive a reload.
  }
}

export function restore_opened_tabs_after_reload(): void {
  const store = browser_storage();
  if (!store) {
    return;
  }
  let saved: OpenedTabInBar[] = [];
  try {
    saved = JSON.parse(store.getItem(OPENED_TABS_STORAGE_KEY) ?? "[]") as OpenedTabInBar[];
  } catch {
    saved = [];
  }
  const s = get_whiteboard_client_session();
  for (const tab of Array.isArray(saved) ? saved : []) {
    if (tab && typeof tab.tab_key === "string" && tab.tab_key) {
      add_opened_tab(tab);
    }
  }
  s.current_tab_key = "home";
}

/* ---------- the tabs ---------- */

function add_opened_tab(tab: OpenedTabInBar): void {
  const s = get_whiteboard_client_session();
  if (!s.opened_tabs_in_bar.some((t) => t.tab_key === tab.tab_key)) {
    s.opened_tabs_in_bar = [...s.opened_tabs_in_bar, tab];
  }
  if (tab.tab_kind === "tier_1_run") {
    ensure_watch_tab("tier_1", tab.tab_key);
  } else if (tab.tab_kind === "tier_2_scratch") {
    ensure_watch_tab("tier_2", tab.tab_key);
  }
}

function ensure_watch_tab(tier: "tier_1" | "tier_2", key: string): void {
  const s = get_whiteboard_client_session();
  const known = s.open_watch_tabs.some((tab) =>
    tier === "tier_1" ? tab.recording_key_for_tier_1 === key : tab.ephemeral_watch_key_for_tier_2 === key,
  );
  if (known) {
    return;
  }
  s.open_watch_tabs = [
    ...s.open_watch_tabs,
    tier === "tier_1"
      ? {
          which_watched_recording_tier: "tier_1",
          recording_key_for_tier_1: key,
          display_line_number_after_which_to_read: 0,
          client_known_line_identities: [],
        }
      : {
          which_watched_recording_tier: "tier_2",
          ephemeral_watch_key_for_tier_2: key,
          display_line_number_after_which_to_read: 0,
          client_known_line_identities: [],
        },
  ];
}

/** Leave run/compare and show home (bar Home control). Rows are brought up to date (§3.39). */
export function show_home_screen_on_whiteboard_session(): void {
  const s = get_whiteboard_client_session();
  s.which_screen_is_visible = "home";
  s.current_tab_key = "home";
  s.whether_home_rows_are_frozen = false;
  s.compare_choosing_picked_keys = [];
}

/** Open or focus a forever-kept tier-1 attempt as a run tab (screen §2.15, §3.29). */
export function open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key_for_tier_1: string): void {
  const key = recording_key_for_tier_1.trim();
  if (!key) {
    return;
  }
  const s = get_whiteboard_client_session();
  add_opened_tab({ tab_kind: "tier_1_run", tab_key: key });
  if (s.current_tab_key !== key) {
    s.whether_walk_is_at_rest = true;
    s.walk_step_index = 0;
    s.total_walk_step_count = 0;
  }
  s.which_screen_is_visible = "run_tab";
  s.current_tab_key = key;
  save_opened_tabs();
}

/** A scratch watch's own address opens its striped tab (screen §2.8–9). */
export function open_tier_2_scratch_watch_as_tab_on_whiteboard_session(ephemeral_watch_key: string): void {
  const key = ephemeral_watch_key.trim();
  if (!key) {
    return;
  }
  const s = get_whiteboard_client_session();
  add_opened_tab({ tab_kind: "tier_2_scratch", tab_key: key });
  s.which_screen_is_visible = "run_tab";
  s.current_tab_key = key;
  save_opened_tabs();
}

/**
 * The program offered a new temporary run key: add its striped tab to the bar and start watching it,
 * and leave the screen where it is. A key the person closed this session, or one already open, adds
 * nothing. Returns whether a tab was added.
 */
export function add_striped_tab_for_new_temporary_run_without_switching_screen(ephemeral_watch_key: string): boolean {
  const key = ephemeral_watch_key.trim();
  const s = get_whiteboard_client_session();
  if (!key || s.ephemeral_watch_keys_closed_by_user_this_session.includes(key) || s.opened_tabs_in_bar.some((tab) => tab.tab_key === key)) {
    return false;
  }
  add_opened_tab({ tab_kind: "tier_2_scratch", tab_key: key });
  save_opened_tabs();
  return true;
}

/** The answer has been applied: its generation and the log service's start id are what the next poll sends. */
export function remember_scratch_discovery_numbers_of_the_applied_answer(generation: number, start_id: string): void {
  const s = get_whiteboard_client_session();
  s.last_poll_generation_seen_for_scratch_discovery = generation;
  s.last_dev_log_service_start_id_seen = start_id;
}

/** "Run with this input" shows the new attempt in the same tab, in place of the one there (§12.6). */
export function replace_run_tab_with_new_attempt_on_whiteboard_session(old_key: string, new_key: string): void {
  const s = get_whiteboard_client_session();
  s.opened_tabs_in_bar = s.opened_tabs_in_bar.map((tab) =>
    tab.tab_key === old_key && tab.tab_kind === "tier_1_run" ? { tab_kind: "tier_1_run", tab_key: new_key } : tab,
  );
  ensure_watch_tab("tier_1", new_key);
  s.open_watch_tabs = s.open_watch_tabs.filter((tab) => tab.recording_key_for_tier_1 !== old_key);
  s.current_tab_key = new_key;
  s.which_screen_is_visible = "run_tab";
  s.whether_walk_is_at_rest = true;
  s.walk_step_index = 0;
  s.total_walk_step_count = 0;
  save_opened_tabs();
}

/** "◂" / "▸" change the attempt shown in this same tab (§6.3). */
export function show_other_attempt_in_same_tab_on_whiteboard_session(old_key: string, new_key: string): void {
  const s = get_whiteboard_client_session();
  if (s.opened_tabs_in_bar.some((tab) => tab.tab_key === new_key)) {
    s.opened_tabs_in_bar = s.opened_tabs_in_bar.filter((tab) => tab.tab_key !== old_key);
    s.open_watch_tabs = s.open_watch_tabs.filter((tab) => tab.recording_key_for_tier_1 !== old_key);
    open_tier_1_attempt_as_run_tab_on_whiteboard_session(new_key);
    return;
  }
  replace_run_tab_with_new_attempt_on_whiteboard_session(old_key, new_key);
}

export function open_compare_tab_on_whiteboard_session(recording_keys_in_order_picked: string[]): void {
  const tab_key = `compare:${recording_keys_in_order_picked.join(",")}`;
  add_opened_tab({ tab_kind: "compare", tab_key, recording_keys_in_order_picked });
  show_compare_tab_on_whiteboard_session(tab_key);
  save_opened_tabs();
}

export function show_compare_tab_on_whiteboard_session(tab_key: string): void {
  const s = get_whiteboard_client_session();
  const tab = s.opened_tabs_in_bar.find((t) => t.tab_key === tab_key);
  if (!tab || tab.tab_kind !== "compare") {
    return;
  }
  if (s.current_tab_key !== tab_key) {
    s.compare_flip_index = 0;
  }
  s.compare_selection = {
    list_of_recording_keys_in_flip_order: tab.recording_keys_in_order_picked,
    which_recording_key_is_baseline: tab.recording_keys_in_order_picked[0] ?? "",
  };
  s.which_screen_is_visible = "compare_tab";
  s.current_tab_key = tab_key;
}

/** Closing a tab: a scratch tab's key is deleted by its own sender (WR11); the others just leave. */
export function close_opened_tab_on_whiteboard_session(tab_key: string): void {
  const s = get_whiteboard_client_session();
  const tab = s.opened_tabs_in_bar.find((t) => t.tab_key === tab_key);
  if (!tab) {
    return;
  }
  s.opened_tabs_in_bar = s.opened_tabs_in_bar.filter((t) => t.tab_key !== tab_key);
  if (tab.tab_kind === "tier_1_run") {
    s.open_watch_tabs = s.open_watch_tabs.filter((t) => t.recording_key_for_tier_1 !== tab_key);
  } else if (tab.tab_kind === "tier_2_scratch") {
    s.open_watch_tabs = s.open_watch_tabs.filter((t) => t.ephemeral_watch_key_for_tier_2 !== tab_key);
    if (!s.ephemeral_watch_keys_closed_by_user_this_session.includes(tab_key)) {
      s.ephemeral_watch_keys_closed_by_user_this_session = [...s.ephemeral_watch_keys_closed_by_user_this_session, tab_key];
    }
  }
  if (s.current_tab_key === tab_key) {
    show_home_screen_on_whiteboard_session();
  }
  save_opened_tabs();
}

/* ---------- choosing attempts to compare (screen §4) ---------- */

export function start_compare_choosing_on_whiteboard_session(first_key: string, day_key?: string): void {
  const s = get_whiteboard_client_session();
  if (day_key) {
    set_shown_calendar_day_on_whiteboard_session(day_key);
  }
  s.which_screen_is_visible = "compare_choosing";
  s.current_tab_key = "home";
  s.compare_choosing_picked_keys = first_key ? [first_key] : [];
}

/** Click selects; a second click unselects and the later ones are renumbered (§4.7–8). */
export function toggle_compare_choosing_pick_on_whiteboard_session(key: string): void {
  const s = get_whiteboard_client_session();
  s.compare_choosing_picked_keys = s.compare_choosing_picked_keys.includes(key)
    ? s.compare_choosing_picked_keys.filter((k) => k !== key)
    : [...s.compare_choosing_picked_keys, key];
}

export function cancel_compare_choosing_on_whiteboard_session(): void {
  const s = get_whiteboard_client_session();
  s.compare_choosing_picked_keys = [];
  s.which_screen_is_visible = "home";
}

/* ---------- the poll request ---------- */

function key_of_watch_tab(tab: OpenWatchTabState): string | undefined {
  return tab.which_watched_recording_tier === "tier_1" ? tab.recording_key_for_tier_1 : tab.ephemeral_watch_key_for_tier_2;
}

/** The program draws the first tab it is sent, whatever its tier (poll table), so the tab being looked at goes first; the bar keeps its own order. */
export function snapshot_for_poll_request(): Record<string, unknown> {
  const s = get_whiteboard_client_session();
  const current = s.current_tab_key;
  const gone = new Set(s.ephemeral_watch_keys_whose_lines_are_gone);
  const watch_tabs = [
    ...s.open_watch_tabs.filter((tab) => key_of_watch_tab(tab) === current),
    ...s.open_watch_tabs.filter((tab) => key_of_watch_tab(tab) !== current),
  ].map((tab) => {
    const key = tab.ephemeral_watch_key_for_tier_2;
    if (tab.which_watched_recording_tier === "tier_2" && key && gone.has(key)) {
      /* Lines are gone: keep the tab in the poll so the page can still draw it, but do not ask
         for lines after N as a live watch. New-key discovery still rides on the same poll. */
      return {
        ...tab,
        display_line_number_after_which_to_read: 0,
        client_known_line_identities: [],
      };
    }
    return tab;
  });
  const body: Record<string, unknown> = {
    poll_client_request_version: 1,
    which_screen_is_visible: s.which_screen_is_visible,
    whether_home_rows_are_frozen: s.whether_home_rows_are_frozen,
    open_watch_tabs: watch_tabs,
    ephemeral_watch_keys_closed_by_user_this_session: [...s.ephemeral_watch_keys_closed_by_user_this_session],
  };
  if (s.last_poll_generation_seen_for_scratch_discovery !== undefined) {
    body.last_poll_generation_seen_for_scratch_discovery = s.last_poll_generation_seen_for_scratch_discovery;
  }
  if (s.last_dev_log_service_start_id_seen !== undefined) {
    body.last_dev_log_service_start_id_seen = s.last_dev_log_service_start_id_seen;
  }
  if (s.compare_selection && s.which_screen_is_visible === "compare_tab") {
    body.compare_selection_when_visible = s.compare_selection;
  }
  if (s.which_screen_is_visible === "run_tab" && s.total_walk_step_count > 0) {
    body.walk_ui_state_when_finished_run = {
      walk_step_index: s.walk_step_index,
      total_walk_step_count: s.total_walk_step_count,
    };
  }
  if (s.which_screen_is_visible === "run_tab" && s.call_id_whose_card_is_shown) {
    // The pinned card's call: the answer carries its code, and no other tick carries code (:1107).
    body.call_id_whose_card_is_shown = s.call_id_whose_card_is_shown;
  }
  if (s.which_screen_is_visible === "run_tab" && s.call_id_whose_following_card_is_shown) {
    body.call_id_whose_following_card_is_shown = s.call_id_whose_following_card_is_shown;
  }
  if (s.which_screen_is_visible === "home" || s.which_screen_is_visible === "compare_choosing") {
    body.home_day_line_when_visible = { ...s.home_day_line };
  }
  if (s.value_numbers_the_page_does_not_hold.length > 0) {
    body.value_numbers_the_page_does_not_hold = [...s.value_numbers_the_page_does_not_hold];
  }
  try {
    body.laptop_time_zone_for_civil_day = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    // The poll always carries a zone; a runtime with no zone falls back to UTC.
    body.laptop_time_zone_for_civil_day = "UTC";
  }
  return body;
}

/* ---------- home day line ---------- */

export function set_home_row_filter_on_whiteboard_session(which_home_row_filter_is_on: HomeRowFilterOnWhiteboard): void {
  const s = get_whiteboard_client_session();
  s.home_day_line.which_home_row_filter_is_on = which_home_row_filter_is_on;
  s.whether_home_rows_are_frozen = false;
}

export function set_shown_calendar_day_on_whiteboard_session(calendar_day_key_being_shown: string): void {
  const s = get_whiteboard_client_session();
  s.home_day_line.calendar_day_key_being_shown = calendar_day_key_being_shown;
  s.home_day_line.calendar_month_key_being_shown = calendar_month_key_from_day_key(calendar_day_key_being_shown);
  s.home_day_line.whether_calendar_panel_is_open = false;
  s.whether_home_rows_are_frozen = false;
}

export function set_calendar_panel_open_on_whiteboard_session(whether_calendar_panel_is_open: boolean): void {
  const s = get_whiteboard_client_session();
  s.home_day_line.whether_calendar_panel_is_open = whether_calendar_panel_is_open;
  if (whether_calendar_panel_is_open) {
    s.home_day_line.calendar_month_key_being_shown = calendar_month_key_from_day_key(
      s.home_day_line.calendar_day_key_being_shown,
    );
  }
}

export function set_calendar_month_on_whiteboard_session(calendar_month_key_being_shown: string): void {
  get_whiteboard_client_session().home_day_line.calendar_month_key_being_shown = calendar_month_key_being_shown;
}

/* ---------- walking ---------- */

export function advance_walk_step(delta: number): void {
  const s = get_whiteboard_client_session();
  const last = Math.max(0, s.total_walk_step_count - 1);
  const from = s.whether_walk_is_at_rest ? last : s.walk_step_index;
  set_walk_step(from + delta);
}

export function set_walk_step(index: number): void {
  const s = get_whiteboard_client_session();
  const last = Math.max(0, s.total_walk_step_count - 1);
  s.walk_step_index = Math.max(0, Math.min(index, last));
  s.whether_walk_is_at_rest = s.walk_step_index === last;
}

/** A finished run rests at its last step; a run that grows keeps resting at its newest step (§10.1). */
export function set_walk_totals(total: number): void {
  const s = get_whiteboard_client_session();
  s.total_walk_step_count = total;
  if (s.whether_walk_is_at_rest) {
    s.walk_step_index = Math.max(0, total - 1);
  } else {
    s.walk_step_index = Math.min(s.walk_step_index, Math.max(0, total - 1));
  }
}

/* ---------- the poll cursor ---------- */

/**
 * The person opened a call's box in this tab: the poll now names that call and asks for its
 * inside from 0 (RS4). Closing it forgets both, so the whole run is polled again.
 */
export function set_the_call_whose_inside_is_open_in_tab(tab_key: string, call_id: string | null): void {
  const tab = get_whiteboard_client_session().open_watch_tabs.find(
    (candidate) => key_of_watch_tab(candidate) === tab_key,
  );
  if (!tab) {
    return;
  }
  if (call_id) {
    tab.call_id_whose_inside_is_open = call_id;
    tab.highest_display_line_number_page_holds_inside_the_open_call = 0;
  } else {
    delete tab.call_id_whose_inside_is_open;
    delete tab.highest_display_line_number_page_holds_inside_the_open_call;
  }
}

/**
 * The person pinned a box's card on the run page: the poll names that call, and the answer
 * carries its code (:1107, :1129). Closing the card forgets it.
 */
export function set_the_call_whose_card_is_shown_on_whiteboard_session(call_id: string | null): void {
  get_whiteboard_client_session().call_id_whose_card_is_shown = call_id;
}

export function set_the_call_whose_following_card_is_shown_on_whiteboard_session(
  call_id: string | null,
): void {
  get_whiteboard_client_session().call_id_whose_following_card_is_shown = call_id;
}

/**
 * The inside lines the answer carried: the page holds them now, so the next poll asks only for
 * lines after the highest one. A call's inside is never re-sent whole on every tick (RS4).
 */
export function remember_the_inside_lines_the_page_received(
  tab_key: string,
  display_line_numbers: readonly number[],
): void {
  const tab = get_whiteboard_client_session().open_watch_tabs.find(
    (candidate) => key_of_watch_tab(candidate) === tab_key,
  );
  if (!tab || !tab.call_id_whose_inside_is_open || display_line_numbers.length === 0) {
    return;
  }
  tab.highest_display_line_number_page_holds_inside_the_open_call = Math.max(
    tab.highest_display_line_number_page_holds_inside_the_open_call ?? 0,
    ...display_line_numbers,
  );
}

export function update_poll_cursor_after_draw(
  watch_key: string,
  highest_display_line_number: number,
  new_identities: Array<{ program: string; number: number }>,
): void {
  const s = get_whiteboard_client_session();
  for (const tab of s.open_watch_tabs) {
    const key = tab.recording_key_for_tier_1 ?? tab.ephemeral_watch_key_for_tier_2;
    if (key !== watch_key) {
      continue;
    }
    tab.display_line_number_after_which_to_read = highest_display_line_number;
    tab.client_known_line_identities = [...tab.client_known_line_identities, ...new_identities];
  }
}
