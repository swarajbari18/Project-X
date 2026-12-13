import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { set_active_map_name } from "./paint_run_map_from_layout_payload";

/**
 * Exactly one main region shows: home (also while choosing attempts to compare), a run tab, or
 * the compare tab. The keyboard reaches the map of the region that shows.
 */
export function show_or_hide_whiteboard_screen_regions(doc: MinimalDocument): void {
  const which = get_whiteboard_client_session().which_screen_is_visible;
  const home = doc.getElementById("whiteboard-home");
  const run = doc.getElementById("whiteboard-run");
  const compare = doc.getElementById("whiteboard-compare");
  if (home) {
    home.hidden = !(which === "home" || which === "compare_choosing");
  }
  if (run) {
    run.hidden = which !== "run_tab";
  }
  if (compare) {
    compare.hidden = which !== "compare_tab";
  }
  set_active_map_name(which === "run_tab" ? "run" : which === "compare_tab" ? "compare" : null);
}
