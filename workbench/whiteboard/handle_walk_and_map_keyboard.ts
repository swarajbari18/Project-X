import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import {
  advance_walk_step,
  cancel_compare_choosing_on_whiteboard_session,
  get_whiteboard_client_session,
  set_walk_step,
} from "./hold_open_tabs_and_poll_cursor_state";
import {
  read_last_run_slices,
  repaint_walk_step_from_last_tick,
  repaint_whiteboard_from_last_tick,
} from "./apply_poll_tick_json_to_screen";
import {
  map_keyboard_escape,
  map_keyboard_follow,
  map_keyboard_whole_run,
  map_keyboard_zoom,
  map_show_whole_run_for,
} from "./paint_run_map_from_layout_payload";
import { flip_compare_attempt } from "./render_compare_flip_from_tick_payload";
import { close_compare_choose_menu } from "./render_home_rows_from_tick_payload";
import { set_more_running_list_open } from "./render_top_bar_from_tick_payload";

/**
 * Finished-run walking and the map keys (WB4, WB13, screen §6.12, §10.5, §5.4, §11.19).
 * Updates the walk step and patches the page; never works out layout (WB20).
 */

/** The walk payload the WB13-a probe hands in: any layout whose steps (or boxes) count the walk. */
export type FinishedRunWalkPayload = {
  thing_name: string;
  attempt_number_for_thing: number;
  layout: { boxes: unknown[]; steps?: unknown[] };
};

/** Handler entry for WB13-a: from this call until the walk step's DOM patch is done. */
export function apply_finished_run_walk_step_to_dom(
  doc: MinimalDocument,
  payload: FinishedRunWalkPayload,
  direction: "next" | "previous",
): void {
  const session = get_whiteboard_client_session();
  session.total_walk_step_count = payload.layout.steps?.length ?? payload.layout.boxes.length;
  advance_walk_step(direction === "next" ? 1 : -1);
  repaint_whiteboard_from_last_tick(doc);
  const walk = doc.getElementById("whiteboard-walk-step");
  if (walk) {
    walk.textContent = `step ${session.walk_step_index + 1} of ${session.total_walk_step_count}`;
  }
}

/** "◂ previous", "next ▸", "to the end ▸▸" in the strip, and ← → on the keyboard (§10.5). */
export function walk_finished_run(doc: MinimalDocument, how: "next" | "previous" | "to-end"): void {
  const s = get_whiteboard_client_session();
  const { map } = read_last_run_slices();
  if (s.which_screen_is_visible !== "run_tab" || !map || map.whether_run_is_live) {
    return;
  }
  if (how === "to-end") {
    set_walk_step(map.layout.steps.length - 1);
    repaint_walk_step_from_last_tick(doc);
    map_show_whole_run_for("run");
    return;
  }
  advance_walk_step(how === "next" ? 1 : -1);
  repaint_walk_step_from_last_tick(doc);
}

function typing_in_a_box(event: { target?: unknown }): boolean {
  const target = event.target as { tagName?: string; isContentEditable?: boolean } | undefined;
  return Boolean(target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable));
}

export function register_walk_and_map_keyboard_from_boot(doc: MinimalDocument): void {
  const target = doc as unknown as {
    addEventListener?: (
      type: string,
      listener: (event: {
        key: string;
        target?: unknown;
        preventDefault?: () => void;
        ctrlKey?: boolean;
        metaKey?: boolean;
        repeat?: boolean;
      }) => void,
    ) => void;
  };
  if (typeof target.addEventListener !== "function") {
    return;
  }
  target.addEventListener("keydown", (event) => {
    // While typing in a box, every key belongs to the text (§12.7).
    if (typing_in_a_box(event) || event.ctrlKey || event.metaKey) {
      return;
    }
    const s = get_whiteboard_client_session();
    const key = event.key;
    // A held arrow key does not run away through the steps; each real press is one step.
    if (event.repeat && (key === "ArrowRight" || key === "ArrowLeft")) {
      return;
    }
    if (key === "Escape") {
      set_more_running_list_open(false);
      close_compare_choose_menu();
      if (s.which_screen_is_visible === "compare_choosing") {
        cancel_compare_choosing_on_whiteboard_session();
      } else {
        map_keyboard_escape();
      }
      repaint_whiteboard_from_last_tick(doc);
      return;
    }
    const on_map = s.which_screen_is_visible === "run_tab" || s.which_screen_is_visible === "compare_tab";
    if (!on_map) {
      return;
    }
    if (s.which_screen_is_visible === "run_tab" && (key === "ArrowRight" || key === "ArrowLeft")) {
      event.preventDefault?.();
      walk_finished_run(doc, key === "ArrowRight" ? "next" : "previous");
    } else if (s.which_screen_is_visible === "compare_tab" && key === " ") {
      event.preventDefault?.();
      flip_compare_attempt("next");
      repaint_whiteboard_from_last_tick(doc);
    } else if (s.which_screen_is_visible === "compare_tab" && /^[1-9]$/.test(key)) {
      flip_compare_attempt(Number(key) - 1);
      repaint_whiteboard_from_last_tick(doc);
    } else if (key === "+" || key === "=") {
      map_keyboard_zoom("in");
    } else if (key === "-" || key === "_") {
      map_keyboard_zoom("out");
    } else if (key === "0") {
      map_keyboard_whole_run();
    } else if (key === "f" || key === "F") {
      map_keyboard_follow();
    }
  });
}
