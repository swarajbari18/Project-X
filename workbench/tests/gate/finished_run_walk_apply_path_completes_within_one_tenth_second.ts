import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  create_empty_whiteboard_client_session,
  get_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  set_walk_step,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  apply_poll_tick_json_to_screen,
  repaint_walk_step_from_last_tick,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import { walk_finished_run } from "../../whiteboard/handle_walk_and_map_keyboard";
import {
  build_run_map_layout_from_recorded_run,
  read_recorded_run_from_dev_log_lines,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { create_a_map_painter_stand_in_document } from "./a_page_stand_in_for_the_map_painters";

/** Large finished-run walk payload for WB13-a latency probe. */
export function locked_large_finished_run_walk_payload() {
  const boxes = Array.from({ length: 120 }, (_, index) => ({
    call_id: `call-${index + 1}`,
    label: `fn_${index + 1}`,
    column_depth: index % 5,
  }));
  return {
    thing_name: "walk_latency_probe_thing",
    attempt_number_for_thing: 1,
    layout: { boxes },
  };
}

function large_finished_run_lines(): DevLogLineForLayout[] {
  const lines: DevLogLineForLayout[] = [];
  let display = 1;
  for (let index = 0; index < 90; index += 1) {
    const call = String(index + 1);
    const calledBy = index === 0 ? "0" : String(Math.max(1, Math.floor(index / 2)));
    const position = index === 0 ? "0" : String(index % 5 + 1);
    lines.push({
      call,
      called_by: calledBy,
      position,
      moment: "function_went_in",
      display_line_number: display++,
      time: 1000 + index,
      data: { given: `argument ${index}`, on: `thing #${index}` },
    });
    lines.push({
      call,
      called_by: calledBy,
      position,
      moment: "function_came_out",
      display_line_number: display++,
      time: 2000 + index,
      data: { answer: `answer ${index}` },
    });
  }
  lines.push({
    call: "0",
    called_by: "0",
    position: "0",
    moment: "run ended",
    display_line_number: display++,
    time: 9999,
    data: { outcome: "finished" },
  });
  return lines;
}

export function assert_finished_run_walk_apply_path_within_100_ms(
  elapsed_ms: number,
): void {
  if (!(elapsed_ms <= 100)) {
    throw new Error(
      `Finished-run walk apply path took ${elapsed_ms} ms; locked threshold is 100 ms from handler entry to DOM patch complete.`,
    );
  }
}

/**
 * The real populated walk path: a large finished run painted through the real map painter into
 * a stand-in page with the pinned card open, then the real `walk_finished_run` handler (what the
 * next click calls) moves one step. Wall time covers strip/session update, the incremental map
 * patch and the card repaint; the world markup is not rebuilt.
 */
export function measure_finished_run_walk_apply_path_ms(): number {
  create_empty_whiteboard_client_session();
  const recording_key = "walk-latency-probe-run";
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  const layout = build_run_map_layout_from_recorded_run(
    read_recorded_run_from_dev_log_lines(large_finished_run_lines()),
    { whether_live: false },
  );
  const standin = create_a_map_painter_stand_in_document();
  const doc = create_minimal_whiteboard_document();
  const real_get = doc.getElementById.bind(doc);
  (doc as unknown as { getElementById: (id: string) => unknown }).getElementById = (id: string) =>
    id === "whiteboard-map" ? standin.host : real_get(id);
  const strip = {
    recording_key,
    thing_kind_words: "Story",
    thing_name: "walk_latency_probe_thing",
    plain_words: null,
    attempt_number_for_thing: 1,
    state_word: "finished",
    error_message: null,
    previous_attempt_recording_key: null,
    next_attempt_recording_key: null,
    last_record_words: null,
    how_many_later_lines_were_not_kept: 0,
    late_alarm_lines: [],
    total_walk_step_count: layout.steps.length,
    scratch_trigger_words: "",
    whether_temporary_run: false,
    whether_temporary_run_lines_are_gone: false,
    note_plain_text: "",
    calendar_day_key_of_attempt: "2026-12-24",
    next_attempt_number_for_thing: 2,
  };
  const tick = {
    bar_screen_slice: {
      opened_tabs: [],
      running: { count: 0, visible_tabs: [], overflow_tabs: [] },
      whether_simulation_controls_visible: false,
    },
    run_strip_screen_slice: strip,
    run_map_layout_slice: {
      recording_key,
      which_watched_recording_tier: "tier_1",
      whether_run_is_live: false,
      whether_temporary_run: false,
      layout,
    },
  } as unknown as PollTickJsonForScreen;
  const make_class_list = () => {
    const classes = new Set<string>();
    return {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
      contains: (name: string) => classes.has(name),
    };
  };
  const box_elements = new Map<string, Record<string, unknown>>();
  for (const box of layout.boxes) {
    const face = { innerHTML: "" };
    const classList = make_class_list();
    box_elements.set(box.box_id, {
      className: "",
      classList,
      face,
      querySelector: (selector: string) =>
        selector === ".box-face" ? face : selector === ".moments-clip" ? null : null,
    });
  }
  const edge_elements = new Map<string, { attributes: Record<string, string>; setAttribute: (name: string, value: string) => void }>();
  for (const edge of layout.edges) {
    const attributes: Record<string, string> = {};
    edge_elements.set(edge.to_box_id, {
      attributes,
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    });
  }
  const output_edge = { attributes: {} as Record<string, string>, setAttribute: (name: string, value: string) => { output_edge.attributes[name] = value; } };
  const output_peek = { textContent: "" };
  const output_node = {
    className: "",
    peek: output_peek,
    querySelector: (selector: string) => (selector === ".io-node-peek" ? output_peek : null),
  };
  const find_box_in_markup = (selector: string): Record<string, unknown> | undefined => {
    const match = /data-box-id="([^"]+)"/.exec(selector);
    return match ? box_elements.get(match[1]!) : undefined;
  };
  const find_edge_in_markup = (selector: string): unknown => {
    const match = /data-key="edge-([^"]+)"/.exec(selector);
    return match ? edge_elements.get(match[1]!) : undefined;
  };
  const world_any = standin.world as unknown as {
    querySelector: (selector: string) => unknown;
    querySelectorAll: (selector: string) => unknown[];
  };
  world_any.querySelector = (selector: string) => {
    if (selector.startsWith('[data-box-id=')) {
      return find_box_in_markup(selector) ?? null;
    }
    if (selector === '[data-key="edge-output"]') {
      return output_edge;
    }
    if (selector.startsWith('[data-key="edge-')) {
      return find_edge_in_markup(selector) ?? null;
    }
    if (selector === '[data-key="io-output"]') {
      return output_node;
    }
    if (selector === ".minimap" || selector === ".follow-button") {
      return null;
    }
    return null;
  };
  world_any.querySelectorAll = (selector: string) =>
    selector === ".map-box" ? [...box_elements.values()] : [];
  apply_poll_tick_json_to_screen(doc, tick);
  standin.clickBox(layout.boxes[0]!.box_id);
  standin.clickMapAct("pin-card");
  const session = get_whiteboard_client_session();
  session.total_walk_step_count = layout.steps.length;
  set_walk_step(0);
  // Paint step 0 before measuring, so the measured call is one incremental step from step 0.
  repaint_walk_step_from_last_tick(doc as never);
  const before_world = standin.world.innerHTML;
  const bar = doc.getElementById("whiteboard-bar")!;
  bar.innerHTML = "BAR-SENTINEL-NOT-REPAINTED";
  const box_one = box_elements.get(layout.boxes[0]!.box_id!)!;
  const box_three = box_elements.get(layout.boxes[2]!.box_id!);
  const box_three_class_before = box_three?.className;
  const box_one_face_before = (box_one.face as { innerHTML: string }).innerHTML;
  const output_class_before = output_node.className;
  const output_peek_before = output_peek.textContent;
  const output_edge_class_before = output_edge.attributes.class;
  let minimap_writes = 0;
  const minimap_element = standin.minimap as unknown as { innerHTML: string };
  let minimap_html = minimap_element.innerHTML;
  Object.defineProperty(minimap_element, "innerHTML", {
    configurable: true,
    get: () => minimap_html,
    set: (value: string) => {
      minimap_writes += 1;
      minimap_html = value;
    },
  });
  const started = Date.now();
  walk_finished_run(doc as never, "next");
  const elapsed = Date.now() - started;
  if (get_whiteboard_client_session().walk_step_index !== 1) {
    throw new Error(
      `The real walk handler did not move the walk to step 2; step is ${get_whiteboard_client_session().walk_step_index}.`,
    );
  }
  if (standin.world.innerHTML !== before_world) {
    throw new Error(
      "A walk step rebuilt the whole map world instead of patching only what the step changes.",
    );
  }
  if (box_elements.get(layout.boxes[0]!.box_id!) !== box_one) {
    throw new Error("A walk step replaced an unaffected box's DOM element instead of keeping it.");
  }
  if ((box_one.face as { innerHTML: string }).innerHTML === box_one_face_before) {
    throw new Error("The step-dependent face of the affected box was not patched on the step.");
  }
  if (box_elements.get(layout.boxes[2]!.box_id!) !== box_three || box_three?.className !== box_three_class_before) {
    throw new Error("An unrelated box was rebuilt or reclassified on the step.");
  }
  if (output_node.className === output_class_before || output_peek.textContent === output_peek_before) {
    throw new Error("The output node did not update when the first call came out at this step.");
  }
  if (output_edge.attributes.class === output_edge_class_before || /is-not-yet/.test(output_edge.attributes.class ?? "")) {
    throw new Error("The output arrow did not lose its not-yet state when the first call came out at this step.");
  }
  if (minimap_writes !== 0) {
    throw new Error(`The step rebuilt the minimap DOM ${minimap_writes} time(s) instead of updating its rectangles.`);
  }
  if (edge_elements.size !== layout.edges.length) {
    throw new Error("The fake map world lost its arrow elements.");
  }
  if (bar.innerHTML !== "BAR-SENTINEL-NOT-REPAINTED") {
    throw new Error("A walk step repainted the top bar instead of only the strip and map.");
  }
  return elapsed;
}
