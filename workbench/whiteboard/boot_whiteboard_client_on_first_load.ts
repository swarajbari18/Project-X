import {
  cancel_compare_choosing_on_whiteboard_session,
  close_opened_tab_on_whiteboard_session,
  create_empty_whiteboard_client_session,
  get_whiteboard_client_session,
  open_compare_tab_on_whiteboard_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  open_tier_2_scratch_watch_as_tab_on_whiteboard_session,
  restore_opened_tabs_after_reload,
  set_calendar_month_on_whiteboard_session,
  set_calendar_panel_open_on_whiteboard_session,
  set_home_row_filter_on_whiteboard_session,
  set_profile_flags_on_whiteboard_session,
  set_shown_calendar_day_on_whiteboard_session,
  show_compare_tab_on_whiteboard_session,
  show_home_screen_on_whiteboard_session,
  show_other_attempt_in_same_tab_on_whiteboard_session,
  start_compare_choosing_on_whiteboard_session,
  toggle_compare_choosing_pick_on_whiteboard_session,
} from "./hold_open_tabs_and_poll_cursor_state";
import { run_one_poll_tick_against_workbench_program, start_poll_loop_against_workbench_program } from "./run_poll_loop_against_workbench_program";
import { render_simulation_controls_from_profile_flags } from "./render_simulation_controls_from_profile_flags";
import {
  close_compare_choose_menu,
  open_compare_choose_menu,
  read_compare_choose_menu,
  take_newest_home_rows,
} from "./render_home_rows_from_tick_payload";
import {
  remember_tab_to_bring_into_the_opened_group,
  remember_that_the_looked_at_tab_must_be_shown,
  set_more_running_list_open,
  the_opened_group_has_finished_bringing_the_remembered_tab,
  whether_more_running_list_is_open,
} from "./render_top_bar_from_tick_payload";
import {
  press_stop_for_run_on_the_strip,
  set_run_strip_action_fetch_for_whiteboard,
} from "./render_run_strip_from_tick_payload";
import { register_immediate_whiteboard_poll_tick_runner, request_immediate_whiteboard_poll_tick } from "./request_immediate_whiteboard_poll_tick";
import {
  clear_scratch_close_did_not_finish_words,
  read_last_run_slices,
  remember_that_scratch_close_did_not_finish,
  repaint_whiteboard_from_last_tick,
} from "./apply_poll_tick_json_to_screen";
import { walk_finished_run } from "./handle_walk_and_map_keyboard";
import {
  post_attempt_note_read_to_workbench_program,
  post_attempt_note_save_to_workbench_program,
  post_run_again_to_workbench_program,
  type ActionFetch,
} from "./handle_notes_and_run_again_actions";
import { send_scratch_tab_close_to_workbench_program } from "./send_scratch_tab_close_to_workbench_program";
import { escape_html } from "./patch_whiteboard_region_in_place_from_html";
import type { HomeRowFilterOnWhiteboard } from "../workbench_program/home_day_line_for_poll_and_home_screen";
import type { WhiteboardProfileFlagsForPage } from "../workbench_program/expose_active_workbench_profile_to_page";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";

/** Locked program-relative profile route (ST5). */
export const WORKBENCH_ACTIVE_PROFILE_PATH = "/workbench/active_profile";

/**
 * Client entry after shell load (PR2 / ST5): state, profile, the page's address, every click, then
 * the poll loop. Every request goes to the workbench program's own /workbench/ routes.
 * Rejected: second dev server; importing run store or log-service modules; one listener per button
 * (the regions are repainted twice a second, so clicks are read once, at the page).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dom = any;

/* ---------- the page's address (screen §2.8) ---------- */

function address_for_current_tab(): string {
  const s = get_whiteboard_client_session();
  const tab = s.opened_tabs_in_bar.find((t) => t.tab_key === s.current_tab_key);
  if (!tab || s.which_screen_is_visible === "home" || s.which_screen_is_visible === "compare_choosing") {
    return "#/";
  }
  if (tab.tab_kind === "tier_1_run") {
    return `#/run/${encodeURIComponent(tab.tab_key)}`;
  }
  if (tab.tab_kind === "tier_2_scratch") {
    return `#/scratch/${encodeURIComponent(tab.tab_key)}`;
  }
  return `#/compare/${tab.recording_keys_in_order_picked.map(encodeURIComponent).join(",")}`;
}

function write_address(): void {
  const location = (globalThis as Dom).location;
  if (!location) {
    return;
  }
  const wanted = address_for_current_tab();
  if (location.hash !== wanted && !(wanted === "#/" && (location.hash === "" || location.hash === "#"))) {
    location.hash = wanted;
  }
}

function follow_address(): void {
  const hash = String((globalThis as Dom).location?.hash ?? "");
  const [, kind, rest] = hash.match(/^#\/(run|scratch|compare)\/(.+)$/) ?? [];
  if (kind === "run" && rest) {
    open_tier_1_attempt_as_run_tab_on_whiteboard_session(decodeURIComponent(rest));
  } else if (kind === "scratch" && rest) {
    open_tier_2_scratch_watch_as_tab_on_whiteboard_session(decodeURIComponent(rest));
  } else if (kind === "compare" && rest) {
    open_compare_tab_on_whiteboard_session(rest.split(",").map(decodeURIComponent));
  } else if (get_whiteboard_client_session().which_screen_is_visible !== "compare_choosing") {
    show_home_screen_on_whiteboard_session();
    take_newest_home_rows();
  }
}

/* ---------- notes (screen §12.10) ---------- */

async function open_notes(doc: MinimalDocument, fetch_impl: ActionFetch): Promise<void> {
  const panel = doc.getElementById("whiteboard-notes") as Dom;
  const { strip } = read_last_run_slices();
  if (!panel || !strip) {
    return;
  }
  if (!panel.hidden) {
    panel.hidden = true;
    return;
  }
  let note = strip.note_plain_text;
  const response = await post_attempt_note_read_to_workbench_program(strip.recording_key, fetch_impl);
  if (response.ok) {
    note = String(((await response.json()) as { note_plain_text?: string }).note_plain_text ?? "");
  }
  panel.innerHTML = `<p class="mini-heading">note · attempt ${strip.attempt_number_for_thing}</p>
    <textarea class="notes-text" spellcheck="true" aria-label="The note of this attempt">${escape_html(note)}</textarea>
    <p class="io-actions"><button class="small-button is-main" type="button" data-notes-act="save" data-recording-key="${escape_html(strip.recording_key)}">Save</button><button class="small-button" type="button" data-notes-act="close">Close</button></p>`;
  panel.hidden = false;
  panel.querySelector("textarea")?.focus();
}

/* ---------- every click on the page ---------- */

function after_change(doc: MinimalDocument, fetch_impl: ActionFetch): void {
  write_address();
  repaint_whiteboard_from_last_tick(doc);
  request_immediate_whiteboard_poll_tick(doc, fetch_impl);
}

function wire_page_clicks(doc: MinimalDocument, fetch_impl: ActionFetch): void {
  const page = doc as Dom;
  if (typeof page.addEventListener !== "function") {
    return;
  }
  page.addEventListener("click", (event: Dom) => {
    const target = event.target;
    if (!target?.closest) {
      return;
    }
    const s = get_whiteboard_client_session();
    if (!target.closest(".choose-menu") && read_compare_choose_menu()) {
      close_compare_choose_menu();
      repaint_whiteboard_from_last_tick(doc);
    }
    if (!target.closest(".more-wrap") && whether_more_running_list_is_open()) {
      set_more_running_list_open(false);
      repaint_whiteboard_from_last_tick(doc);
    }

    const bar = target.closest("[data-bar-act]");
    if (bar) {
      const act = bar.dataset.barAct;
      const tab_key = bar.dataset.tabKey ?? "";
      if (act === "home") {
        show_home_screen_on_whiteboard_session();
        take_newest_home_rows();
      } else if (act === "close") {
        event.stopPropagation();
        const tab = s.opened_tabs_in_bar.find((t) => t.tab_key === tab_key);
        if (tab?.tab_kind === "tier_2_scratch") {
          void send_scratch_tab_close_to_workbench_program(tab_key, fetch_impl).then((whether_delete_finished) => {
            const reach = doc.getElementById("whiteboard-reachability");
            if (!whether_delete_finished) {
              remember_that_scratch_close_did_not_finish();
              if (reach) {
                reach.textContent = "The close did not finish.";
              }
              return;
            }
            clear_scratch_close_did_not_finish_words();
            close_opened_tab_on_whiteboard_session(tab_key);
            after_change(doc, fetch_impl);
          });
          return;
        }
        close_opened_tab_on_whiteboard_session(tab_key);
      } else if (act === "open") {
        const tab = s.opened_tabs_in_bar.find((t) => t.tab_key === tab_key);
        if (tab?.tab_kind === "tier_1_run") {
          open_tier_1_attempt_as_run_tab_on_whiteboard_session(tab_key);
        } else if (tab?.tab_kind === "tier_2_scratch") {
          open_tier_2_scratch_watch_as_tab_on_whiteboard_session(tab_key);
        } else if (tab?.tab_kind === "compare") {
          show_compare_tab_on_whiteboard_session(tab_key);
        }
        remember_tab_to_bring_into_the_opened_group(tab_key);
        after_change(doc, fetch_impl);
        the_opened_group_has_finished_bringing_the_remembered_tab();
        return;
      } else if (act === "open-running") {
        set_more_running_list_open(false);
        const recording_key = bar.dataset.recordingKey ?? "";
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        remember_tab_to_bring_into_the_opened_group(recording_key);
        after_change(doc, fetch_impl);
        the_opened_group_has_finished_bringing_the_remembered_tab();
        return;
      } else if (act === "more") {
        set_more_running_list_open(!whether_more_running_list_is_open());
      }
      after_change(doc, fetch_impl);
      return;
    }

    const home = target.closest("[data-home-act]");
    if (home) {
      const act = home.dataset.homeAct;
      if (act === "open-attempt") {
        const key = home.dataset.recordingKey ?? "";
        if (s.which_screen_is_visible === "compare_choosing") {
          toggle_compare_choosing_pick_on_whiteboard_session(key);
        } else {
          open_tier_1_attempt_as_run_tab_on_whiteboard_session(key);
        }
      } else if (act === "run-again") {
        if (s.which_screen_is_visible !== "compare_choosing") {
          void post_run_again_to_workbench_program(home.dataset.thingName ?? "", fetch_impl).then(() =>
            request_immediate_whiteboard_poll_tick(doc, fetch_impl),
          );
        }
        return;
      } else if (act === "filter") {
        set_home_row_filter_on_whiteboard_session(home.dataset.filterKey as HomeRowFilterOnWhiteboard);
      } else if (act === "go-day") {
        set_shown_calendar_day_on_whiteboard_session(home.dataset.dayKey ?? "");
      } else if (act === "calendar") {
        set_calendar_panel_open_on_whiteboard_session(!s.home_day_line.whether_calendar_panel_is_open);
      } else if (act === "month") {
        set_calendar_month_on_whiteboard_session(home.dataset.monthKey ?? "");
      } else if (act === "show-new") {
        take_newest_home_rows();
      } else if (act === "compare") {
        const picked = [...s.compare_choosing_picked_keys];
        if (picked.length < 2) {
          return;
        }
        cancel_compare_choosing_on_whiteboard_session();
        open_compare_tab_on_whiteboard_session(picked);
      } else if (act === "cancel-choosing") {
        cancel_compare_choosing_on_whiteboard_session();
      } else if (act === "start-choosing") {
        close_compare_choose_menu();
        start_compare_choosing_on_whiteboard_session(home.dataset.recordingKey ?? "");
      }
      after_change(doc, fetch_impl);
      return;
    }

    const strip_button = target.closest("[data-strip-act]");
    if (strip_button) {
      const act = strip_button.dataset.stripAct;
      const { strip } = read_last_run_slices();
      if (!strip) {
        return;
      }
      if (act === "previous-attempt" && strip.previous_attempt_recording_key) {
        show_other_attempt_in_same_tab_on_whiteboard_session(strip.recording_key, strip.previous_attempt_recording_key);
      } else if (act === "next-attempt" && strip.next_attempt_recording_key) {
        show_other_attempt_in_same_tab_on_whiteboard_session(strip.recording_key, strip.next_attempt_recording_key);
      } else if (act === "open-late-alarm") {
        // Clicking the alarm line opens the alarm's own kept run (:422).
        const alarm_recording_key = strip_button.dataset.recordingKey ?? "";
        if (alarm_recording_key) {
          show_other_attempt_in_same_tab_on_whiteboard_session(strip.recording_key, alarm_recording_key);
        }
      } else if (act === "walk-previous") {
        walk_finished_run(doc, "previous");
        return;
      } else if (act === "walk-next") {
        walk_finished_run(doc, "next");
        return;
      } else if (act === "walk-to-end") {
        walk_finished_run(doc, "to-end");
        return;
      } else if (act === "stop") {
        // The page's Stop (WR12): the strip reads "Stopping…" until the answer, then the run
        // is polled again to show the stored ending.
        void press_stop_for_run_on_the_strip(strip.recording_key, fetch_impl).then(() =>
          request_immediate_whiteboard_poll_tick(doc, fetch_impl),
        );
      } else if (act === "notes") {
        void open_notes(doc, fetch_impl);
        return;
      } else if (act === "compare-with") {
        start_compare_choosing_on_whiteboard_session(strip.recording_key, strip.calendar_day_key_of_attempt || undefined);
      }
      after_change(doc, fetch_impl);
      return;
    }

    const notes = target.closest("[data-notes-act]");
    if (notes) {
      const panel = doc.getElementById("whiteboard-notes") as Dom;
      if (notes.dataset.notesAct === "save") {
        const text = String(panel?.querySelector("textarea")?.value ?? "");
        void post_attempt_note_save_to_workbench_program(notes.dataset.recordingKey ?? "", text, fetch_impl).then(() =>
          request_immediate_whiteboard_poll_tick(doc, fetch_impl),
        );
      }
      if (panel) {
        panel.hidden = true;
      }
    }
  });

  /* Right-clicking an attempt opens one item: "Compare with others…" (§4.2). */
  page.addEventListener("contextmenu", (event: Dom) => {
    const tile = event.target?.closest?.(".attempt-tile");
    if (!tile || get_whiteboard_client_session().which_screen_is_visible !== "home") {
      return;
    }
    event.preventDefault();
    open_compare_choose_menu(tile.dataset.recordingKey ?? "", event.clientX, event.clientY);
    repaint_whiteboard_from_last_tick(doc);
  });

  (globalThis as Dom).addEventListener?.("hashchange", () => {
    follow_address();
    remember_that_the_looked_at_tab_must_be_shown();
    repaint_whiteboard_from_last_tick(doc);
    request_immediate_whiteboard_poll_tick(doc, fetch_impl);
  });
}

export async function boot_whiteboard_client_on_first_load(
  doc: MinimalDocument,
  fetch_impl: typeof fetch = fetch,
): Promise<{ stop_poll: () => void }> {
  create_empty_whiteboard_client_session();
  set_run_strip_action_fetch_for_whiteboard(fetch_impl);
  register_immediate_whiteboard_poll_tick_runner(run_one_poll_tick_against_workbench_program);
  const response = await fetch_impl(WORKBENCH_ACTIVE_PROFILE_PATH, { method: "GET" });
  if (!response.ok) {
    throw new Error("Whiteboard could not load the active workbench profile from the workbench program.");
  }
  const flags = (await response.json()) as WhiteboardProfileFlagsForPage;
  set_profile_flags_on_whiteboard_session(flags);
  render_simulation_controls_from_profile_flags(doc, flags);
  restore_opened_tabs_after_reload();
  follow_address();
  wire_page_clicks(doc, fetch_impl);
  remember_that_the_looked_at_tab_must_be_shown();
  repaint_whiteboard_from_last_tick(doc);
  void run_one_poll_tick_against_workbench_program(doc, fetch_impl);
  const loop = start_poll_loop_against_workbench_program(doc, fetch_impl);
  return { stop_poll: loop.stop };
}
