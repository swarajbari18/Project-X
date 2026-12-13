import type { WhiteboardProfileFlagsForPage } from "../workbench_program/expose_active_workbench_profile_to_page";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { set_whiteboard_element_class_names } from "./set_whiteboard_element_class_names";
import { wire_click_on_whiteboard_element } from "./wire_click_on_whiteboard_element";

/**
 * Paint WB19 simulation Start/scale strip from profile flags (CFG2 / screen §13 / try_16 2a).
 * Hidden under quiet laptop; shown under full simulation.
 * Action clicks post not_available_yet stubs until open item 8.
 */

/** Locked WB19 stub routes (open item 8) — paint only; server returns not_available_yet. */
export const WORKBENCH_SIMULATION_START_PATH = "/workbench/simulation_start";
export const WORKBENCH_SIMULATION_SET_GROUPING_PATH =
  "/workbench/simulation_set_grouping";

export function render_simulation_controls_from_profile_flags(
  doc: MinimalDocument,
  flags: WhiteboardProfileFlagsForPage,
): void {
  const mount = doc.getElementById("whiteboard-simulation-controls");
  if (!mount) {
    throw new Error(
      "Whiteboard shell is missing the simulation controls mount.",
    );
  }
  const show =
    flags.whether_whiteboard_shows_simulation_start_and_scale_controls;
  if (!show) {
    mount.hidden = true;
    mount.textContent = "";
    mount.innerHTML = "";
    return;
  }
  mount.hidden = false;
  mount.textContent = "";
  mount.innerHTML = "";
  set_whiteboard_element_class_names(mount, "sim-strip");

  const label = doc.createElement("span");
  set_whiteboard_element_class_names(label, "sim-label");
  label.textContent = "SIMULATION";
  mount.appendChild(label);

  const start = doc.createElement("button");
  set_whiteboard_element_class_names(start, "sim-start");
  start.textContent = "▶ Start";
  wire_click_on_whiteboard_element(start, () => {
    void fetch(WORKBENCH_SIMULATION_START_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
  });
  mount.appendChild(start);

  const agents_word = doc.createElement("span");
  agents_word.textContent = "agents";
  mount.appendChild(agents_word);

  for (const [value, on] of [
    ["10", true],
    ["1,000", false],
    ["50,000", false],
  ] as const) {
    const seg = doc.createElement("button");
    set_whiteboard_element_class_names(
      seg,
      on ? "seg is-on" : "seg",
    );
    seg.textContent = value;
    // Agent scale is visual chrome in plan 1; Start route is the stub action.
    mount.appendChild(seg);
  }

  const view_word = doc.createElement("span");
  view_word.textContent = "view by";
  mount.appendChild(view_word);

  for (const [value, on] of [
    ["business", true],
    ["situation", false],
  ] as const) {
    const seg = doc.createElement("button");
    set_whiteboard_element_class_names(
      seg,
      on ? "seg is-on" : "seg",
    );
    seg.textContent = value;
    wire_click_on_whiteboard_element(seg, () => {
      void fetch(WORKBENCH_SIMULATION_SET_GROUPING_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ view_by: value }),
      });
    });
    mount.appendChild(seg);
  }

  const lock = doc.createElement("span");
  set_whiteboard_element_class_names(lock, "sim-lock");
  lock.textContent = "🔒 address locked · only builders can open it";
  mount.appendChild(lock);
}
