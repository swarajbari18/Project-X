import type { BarScreenSlice } from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";

/**
 * Paint the bar on top of every page (screen §2; try_12 version A and its striped scratch tab).
 * Left: "⌂ Home". Then the opened tabs sit in their own group that scrolls sideways inside the bar.
 * Far right: the running count and at most three dashed running tabs, then "+N more ▾".
 * "nothing running" stays at the window's right edge. The page itself never scrolls sideways.
 * The program gives each tab's words; the order of opened tabs is the page's own state.
 */

let whether_more_list_is_open = false;
/* The tab the opened-tab group must keep in view for the whole of one action.
   A poll paints the bar twice, and a click paints it and then asks for another poll.
   The key stays until that action says the paints are finished, so a later paint of
   the same action cannot hide the tab the earlier paint just brought in. */
let tab_key_the_opened_group_must_keep_showing: string | null = null;
/* After reload or a changed address, the looked-at tab may sit wholly outside the group.
   Show it once. Later polls must not scroll the group back to that tab, because that
   would hide a scratch tab a poll just brought into view. */
let the_looked_at_tab_must_be_shown_after_the_page_opens = false;

export function set_more_running_list_open(open: boolean): void {
  whether_more_list_is_open = open;
}

export function whether_more_running_list_is_open(): boolean {
  return whether_more_list_is_open;
}

export function remember_tab_to_bring_into_the_opened_group(tab_key: string): void {
  tab_key_the_opened_group_must_keep_showing = tab_key;
}

export function the_opened_group_has_finished_bringing_the_remembered_tab(): void {
  tab_key_the_opened_group_must_keep_showing = null;
}

export function remember_that_the_looked_at_tab_must_be_shown(): void {
  the_looked_at_tab_must_be_shown_after_the_page_opens = true;
}

let last_bar_slice: BarScreenSlice | null = null;

function close_html(tab_key: string): string {
  return `<span class="tab-close" role="button" title="Close this tab" data-bar-act="close" data-tab-key="${escape_html(tab_key)}">×</span>`;
}

function running_facts_html(tab: BarScreenSlice["running"]["visible_tabs"][number]): string {
  return `<span class="mono tab-thing">${escape_html(tab.thing_name)}</span> <span class="tab-facts">${escape_html(tab.facts_words)}</span>`;
}

function opened_tab_html(
  tab: ReturnType<typeof get_whiteboard_client_session>["opened_tabs_in_bar"][number],
  current: string,
  words_by_key: Map<string, BarScreenSlice["opened_tabs"][number]>,
): string {
  const is_current = current === tab.tab_key ? " is-current" : "";
  const key = escape_html(tab.tab_key);
  if (tab.tab_kind === "compare") {
    return `<span class="opened-tab${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="tab-thing">compare</span><span class="tab-facts">${tab.recording_keys_in_order_picked.length} attempts</span>${close_html(tab.tab_key)}</span>`;
  }
  const words = words_by_key.get(tab.tab_key);
  if (tab.tab_kind === "tier_2_scratch") {
    const trigger =
      words?.scratch_trigger_words ??
      get_whiteboard_client_session().scratch_trigger_words_learned_from_discovery[tab.tab_key] ??
      "unknown trigger";
    return `<span class="opened-tab is-scratch${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="scratch-word">scratch</span><span class="mono">${escape_html(trigger)}</span>${close_html(tab.tab_key)}</span>`;
  }
  const thing = words?.thing_name ?? "";
  const attempt = words?.attempt_number_for_thing;
  const ended = words?.ended_word ? `<span class="state-word is-outlined">${escape_html(words.ended_word)}</span>` : "";
  return `<span class="opened-tab${is_current}" data-key="tab-${key}" data-bar-act="open" data-tab-key="${key}"><span class="tab-thing mono">${escape_html(thing)}</span><span class="tab-facts">${attempt != null ? `attempt ${attempt}` : ""}</span>${ended}${close_html(tab.tab_key)}</span>`;
}

export function top_bar_html(slice: BarScreenSlice | null): string {
  const s = get_whiteboard_client_session();
  const current = s.current_tab_key;
  const words_by_key = new Map((slice?.opened_tabs ?? []).map((tab) => [tab.tab_key, tab]));
  let html = `<button class="home-tab${current === "home" ? " is-current" : ""}" type="button" data-key="home" data-bar-act="home">⌂ Home</button>`;
  html += `<span class="opened-tabs-holder" data-key="opened-tabs-holder"><span class="opened-tabs-group" data-key="opened-tabs-group">`;
  for (const tab of s.opened_tabs_in_bar) {
    html += opened_tab_html(tab, current, words_by_key);
  }
  html += `</span><span class="tabs-scroll-indicator" data-key="tabs-scroll-indicator" aria-hidden="true"></span></span>`;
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

function tab_sits_wholly_outside_the_opened_group(
  tab_box: { left: number; right: number },
  group_box: { left: number; right: number },
): boolean {
  return tab_box.right <= group_box.left || tab_box.left >= group_box.right;
}

function scroll_the_opened_group_so_the_tab_is_visible(
  group: { scrollLeft: number; getBoundingClientRect: () => { left: number; right: number } },
  tab: { getBoundingClientRect: () => { left: number; right: number } },
): void {
  const group_box = group.getBoundingClientRect();
  const tab_box = tab.getBoundingClientRect();
  if (tab_box.left < group_box.left) {
    group.scrollLeft -= group_box.left - tab_box.left;
  } else if (tab_box.right > group_box.right) {
    group.scrollLeft += tab_box.right - group_box.right;
  }
}

function bring_the_tab_that_must_be_seen_into_the_opened_group(mount: { querySelector?: (selector: string) => unknown }): void {
  if (typeof mount.querySelector !== "function") {
    return;
  }
  const group = mount.querySelector(".opened-tabs-group") as
    | { scrollLeft: number; clientWidth: number; getBoundingClientRect?: () => { left: number; right: number } }
    | null;
  if (!group || typeof group.getBoundingClientRect !== "function") {
    return;
  }
  const must_keep_showing = tab_key_the_opened_group_must_keep_showing;
  const current = get_whiteboard_client_session().current_tab_key;
  /* A poll that added a scratch tab, or a click that opened a tab, names the tab the
     group must keep showing for every paint of that action. After that action ends,
     a later poll does not scroll the group back to the looked-at tab: that would hide
     the scratch tab the person was just shown. Reload and a changed address ask once
     for the looked-at tab, and only when none of it is in the group. Home does not
     pull the group. */
  if (must_keep_showing) {
    bring_named_tab_into_the_opened_group(mount, group, must_keep_showing, true);
    return;
  }
  if (the_looked_at_tab_must_be_shown_after_the_page_opens) {
    if (current === "home") {
      the_looked_at_tab_must_be_shown_after_the_page_opens = false;
    } else if (bring_named_tab_into_the_opened_group(mount, group, current, false)) {
      the_looked_at_tab_must_be_shown_after_the_page_opens = false;
    }
    keep_the_page_from_sliding_sideways();
    return;
  }
  keep_the_page_from_sliding_sideways();
}

function bring_named_tab_into_the_opened_group(
  mount: { querySelector?: (selector: string) => unknown },
  group: { scrollLeft: number; getBoundingClientRect?: () => { left: number; right: number } },
  key: string,
  even_when_only_partly_hidden: boolean,
): boolean {
  if (typeof mount.querySelector !== "function" || typeof group.getBoundingClientRect !== "function") {
    keep_the_page_from_sliding_sideways();
    return false;
  }
  const tab = mount.querySelector(`[data-tab-key="${key}"]`) as
    | { getBoundingClientRect?: () => { left: number; right: number } }
    | null;
  if (!tab || typeof tab.getBoundingClientRect !== "function") {
    keep_the_page_from_sliding_sideways();
    return false;
  }
  const group_box = group.getBoundingClientRect();
  const tab_box = tab.getBoundingClientRect();
  if (even_when_only_partly_hidden || tab_sits_wholly_outside_the_opened_group(tab_box, group_box)) {
    scroll_the_opened_group_so_the_tab_is_visible(
      group as { scrollLeft: number; getBoundingClientRect: () => { left: number; right: number } },
      tab as { getBoundingClientRect: () => { left: number; right: number } },
    );
  }
  keep_the_page_from_sliding_sideways();
  return true;
}

function keep_the_page_from_sliding_sideways(): void {
  const page = (globalThis as { document?: { documentElement?: { scrollLeft: number }; body?: { scrollLeft: number } } }).document;
  if (page?.documentElement) {
    page.documentElement.scrollLeft = 0;
  }
  if (page?.body) {
    page.body.scrollLeft = 0;
  }
}

const groups_with_a_scroll_listener = new WeakSet<object>();

function update_tabs_scroll_indicator(mount: { querySelector?: (selector: string) => unknown }): void {
  if (typeof mount.querySelector !== "function") {
    return;
  }
  const group = mount.querySelector(".opened-tabs-group") as
    | {
        clientWidth?: number;
        scrollWidth?: number;
        scrollLeft?: number;
        addEventListener?: (type: string, listener: () => void) => void;
      }
    | null;
  const indicator = mount.querySelector(".tabs-scroll-indicator") as
    | {
        style?: { width?: string; transform?: string };
        classList?: { add: (name: string) => void; remove: (name: string) => void };
      }
    | null;
  if (!group || !indicator?.style || !indicator.classList) {
    return;
  }
  if (typeof group.addEventListener === "function" && !groups_with_a_scroll_listener.has(group)) {
    groups_with_a_scroll_listener.add(group);
    group.addEventListener("scroll", () => update_tabs_scroll_indicator(mount));
  }
  const client_width = Number(group.clientWidth ?? 0);
  const scroll_width = Number(group.scrollWidth ?? 0);
  const scroll_left = Number(group.scrollLeft ?? 0);
  const overflow = scroll_width > client_width + 1 && client_width > 0;
  if (!overflow) {
    indicator.classList.remove("is-scrollable");
    indicator.style.width = "0px";
    indicator.style.transform = "translateX(0px)";
    return;
  }
  indicator.classList.add("is-scrollable");
  const thumb = Math.max(24, Math.round((client_width * client_width) / scroll_width));
  const remaining = Math.max(1, scroll_width - client_width);
  const left = Math.round(((client_width - thumb) * scroll_left) / remaining);
  indicator.style.width = `${thumb}px`;
  indicator.style.transform = `translateX(${left}px)`;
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
  bring_the_tab_that_must_be_seen_into_the_opened_group(mount as { querySelector?: (selector: string) => unknown });
  update_tabs_scroll_indicator(mount as { querySelector?: (selector: string) => unknown });
}

if ((globalThis as { addEventListener?: (type: string, listener: () => void) => void }).addEventListener) {
  try {
    (globalThis as { addEventListener: (type: string, listener: () => void) => void }).addEventListener(
      "resize",
      () => {
        const bar = (globalThis as { document?: { getElementById?: (id: string) => unknown } }).document?.getElementById?.(
          "whiteboard-bar",
        );
        if (bar) {
          update_tabs_scroll_indicator(bar as { querySelector?: (selector: string) => unknown });
        }
      },
    );
  } catch {
    // No browser window; the next bar paint updates the indicator.
  }
}
