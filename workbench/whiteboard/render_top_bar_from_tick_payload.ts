import type { BarScreenSlice } from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";

/**
 * Paint the bar on top of every page (screen §2; try_12 version A and its striped scratch tab).
 * Left: "⌂ Home", then the opened tabs in the order they were opened; they never move (§2.6).
 * Far right: the running count and at most three dashed running tabs, then "+N more ▾" (§2.11–13).
 * The program gives each tab's words; the order of opened tabs is the page's own state.
 */

let whether_more_list_is_open = false;

export function set_more_running_list_open(open: boolean): void {
  whether_more_list_is_open = open;
}

export function whether_more_running_list_is_open(): boolean {
  return whether_more_list_is_open;
}

let last_bar_slice: BarScreenSlice | null = null;

function close_html(tab_key: string): string {
  return `<span class="tab-close" role="button" title="Close this tab" data-bar-act="close" data-tab-key="${escape_html(tab_key)}">×</span>`;
}

function running_facts_html(tab: BarScreenSlice["running"]["visible_tabs"][number]): string {
  return `<span class="mono tab-thing">${escape_html(tab.thing_name)}</span> <span class="tab-facts">${escape_html(tab.facts_words)}</span>`;
}

export function top_bar_html(slice: BarScreenSlice | null): string {
  const s = get_whiteboard_client_session();
  const current = s.current_tab_key;
  const words_by_key = new Map((slice?.opened_tabs ?? []).map((tab) => [tab.tab_key, tab]));
  let html = `<button class="home-tab${current === "home" ? " is-current" : ""}" type="button" data-key="home" data-bar-act="home">⌂ Home</button>`;
  for (const tab of s.opened_tabs_in_bar) {
    const is_current = current === tab.tab_key ? " is-current" : "";
    const key = escape_html(tab.tab_key);
    if (tab.tab_kind === "compare") {
      html += `<span class="opened-tab${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="tab-thing">compare</span><span class="tab-facts">${tab.recording_keys_in_order_picked.length} attempts</span>${close_html(tab.tab_key)}</span>`;
      continue;
    }
    const words = words_by_key.get(tab.tab_key);
    if (tab.tab_kind === "tier_2_scratch") {
      const trigger = words?.scratch_trigger_words ?? "unknown trigger";
      html += `<span class="opened-tab is-scratch${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="scratch-word">scratch</span><span class="mono">${escape_html(trigger)}</span>${close_html(tab.tab_key)}</span>`;
      continue;
    }
    const thing = words?.thing_name ?? "";
    const attempt = words?.attempt_number_for_thing;
    const ended = words?.ended_word ? `<span class="state-word is-outlined">${escape_html(words.ended_word)}</span>` : "";
    html += `<span class="opened-tab${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="tab-thing mono">${escape_html(thing)}</span><span class="tab-facts">${attempt != null ? `attempt ${attempt}` : ""}</span>${ended}${close_html(tab.tab_key)}</span>`;
  }
  const running = slice?.running;
  let right = running && running.count > 0
    ? `<span class="running-count">${running.count} running</span>`
    : `<span class="nothing-running">nothing running</span>`;
  for (const tab of running?.visible_tabs ?? []) {
    right += `<span class="running-tab" data-key="running-${escape_html(tab.recording_key)}" data-bar-act="open-running" data-recording-key="${escape_html(tab.recording_key)}"><span class="state-word">running</span>${running_facts_html(tab)}</span>`;
  }
  const overflow = running?.overflow_tabs ?? [];
  if (overflow.length > 0) {
    const list = whether_more_list_is_open
      ? `<div class="runs-list" role="menu"><p class="list-heading">Running now</p>${overflow
          .map(
            (tab) =>
              `<button class="list-row" type="button" data-key="row-${escape_html(tab.recording_key)}" data-bar-act="open-running" data-recording-key="${escape_html(tab.recording_key)}"><span class="state-word">running</span>${running_facts_html(tab)}</button>`,
          )
          .join("")}</div>`
      : "";
    right += `<span class="more-wrap" data-key="more"><button class="small-button" type="button" data-bar-act="more">+${overflow.length} more ▾</button>${list}</span>`;
  } else {
    whether_more_list_is_open = false;
  }
  html += `<span class="running-group" data-key="running-group">${right}</span>`;
  return html;
}

export function render_top_bar_from_tick_payload(doc: MinimalDocument, slice: BarScreenSlice | null): void {
  if (slice) {
    last_bar_slice = slice;
  }
  const mount = doc.getElementById("whiteboard-bar");
  if (!mount) {
    return;
  }
  patch_whiteboard_region_in_place_from_html(mount, top_bar_html(slice ?? last_bar_slice));
}
