import type {
  CallTreeLayoutModel,
  CardBlockOnRunMap,
  CodeOfTheCardShown,
  CompareBoxForOneAttempt,
  CompareCardBlock,
  CompareInputOrOutput,
  EndingLineOnBox,
  RunMapBox,
} from "../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type { MinimalElement } from "./minimal_dom_for_whiteboard_tests";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";
import {
  set_the_call_whose_card_is_shown_on_whiteboard_session,
  set_the_call_whose_following_card_is_shown_on_whiteboard_session,
  stored_value_text_held_by_the_page,
  whether_the_page_asked_and_the_answer_held_no_whole_text,
} from "./hold_open_tabs_and_poll_cursor_state";

/**
 * Paint the call map with HTML and SVG from the program's precomputed layout only (WB20,
 * screen §6–11): areas, arrows, boxes, the round input and output nodes, the tools, the whole
 * run small, following, the hover card and the pinned card. Every position comes from the
 * layout; the page only moves and zooms the picture, and paints what each box shows at a step.
 * Part-14 pictures: try_10 (map, tools, whole run small, cards, walking), try_11a (round nodes and
 * the pinned input card), try_15 (the live look), try_14 mode 3 (the compare marks).
 *
 * Rejected: Canvas (the plan names HTML and SVG); placing boxes in the browser; rebuilding the
 * picture from scratch each poll (it loses the hover and the typed input).
 */

/** A browser element. The workbench's type settings carry no browser types. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dom = any;

export type MapPaintContents = {
  /** A new identity is a new run (or compare tab): the view starts again. */
  identity: string;
  layout: CallTreeLayoutModel;
  whether_live: boolean;
  /** The step shown while walking a finished run (screen §10). */
  step_index: number;
  /** At its last step a finished run rests: complete, with nothing highlighted (§10.1). */
  whether_at_rest: boolean;
  /** Compare: what each shared box shows for the attempt flipped to (§5.4). */
  compare_boxes: Record<string, CompareBoxForOneAttempt> | null;
  /** Compare: the input and the output of the attempt flipped to, and whether each differs (§5.7). */
  compare_io: {
    input: CompareInputOrOutput;
    output: CompareInputOrOutput;
    input_arrow_d: string | null;
    output_arrow_d: string | null;
  } | null;
  attempt_number: number;
  thing_name: string;
  next_attempt_number: number;
  /** A temporary run (striped tab): its input card shows the input but has no editor and no "Run with this input". */
  whether_temporary_run?: boolean;
};

export type MapCallbacks = {
  go_to_step?: (index: number) => void;
  run_with_edited_input?: (edited_input: unknown) => void;
  /** Compare: the card with every attempt side by side, for one box (§5.6). */
  compare_card_html_for_box?: (box_id: string) => string;
  /** The person opened a call's box (or closed it): its inside is read from now on (RS4). */
  open_or_close_the_inside_of_a_call?: (box_id: string | null) => void;
};

const PINNED_WIDTH = 470;
const MIN_SCALE = 0.18;
const MAX_SCALE = 1.6;

type MapInstance = {
  name: string;
  host: Dom;
  viewport: Dom;
  world: Dom;
  minimap: Dom;
  follow_button: Dom;
  hover_card: Dom;
  pinned_card: Dom;
  following_card: Dom;
  compare_card: Dom;
  zoom_readout: Dom;
  zoom_level: Dom;
  scale: number;
  shift_x: number;
  shift_y: number;
  following: boolean;
  animation: number | null;
  contents: MapPaintContents | null;
  callbacks: MapCallbacks;
  pinned: { kind: "box"; box_id: string } | { kind: "input" } | { kind: "output" } | null;
  following_card_target: { kind: "box"; box_id: string } | { kind: "input" } | { kind: "output" } | null;
  pinned_minimized: boolean;
  following_minimized: boolean;
  pinned_scroll_top: number;
  following_scroll_top: number;
  minimap_base_html: string;
  minimap_base_key: string;
  hover_timer: ReturnType<typeof setTimeout> | null;
  hover_close_timer: ReturnType<typeof setTimeout> | null;
  hover_target: string | null;
  drag: { x: number; y: number; shift_x: number; shift_y: number } | null;
  minimap_dragging: boolean;
  last_follow_box_id: string | null;
  last_walk_step_index: number | null;
};

const instances = new Map<string, MapInstance>();
let active_instance_name: string | null = null;

/** The browser's frame clock; a timer stands in where there is none. */
const next_frame = (callback: (now: number) => void): number =>
  (globalThis as Dom).requestAnimationFrame
    ? (globalThis as Dom).requestAnimationFrame(callback)
    : (setTimeout(() => callback(Date.now()), 16) as unknown as number);
const cancel_frame = (handle: number): void => {
  if ((globalThis as Dom).cancelAnimationFrame) {
    (globalThis as Dom).cancelAnimationFrame(handle);
  } else {
    clearTimeout(handle as unknown as ReturnType<typeof setTimeout>);
  }
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
function css_escape(text: string): string {
  return text.replace(/["\\]/g, "\\$&");
}
function set_class_flag(element: Dom, name: string, whether_on: boolean): void {
  if (element?.classList) {
    if (whether_on) {
      element.classList.add(name);
    } else {
      element.classList.remove(name);
    }
  }
}
const level_of = (scale: number) => (scale < 0.45 ? "far" : scale < 0.8 ? "middle" : "near");
const LEVEL_WORDS: Record<string, string> = { far: "names only", middle: "names and tags", near: "names and data" };

function is_real_page_element(element: Dom): boolean {
  return Boolean(element && element.ownerDocument && typeof element.getBoundingClientRect === "function");
}

/* ======================= marks drawn as what the page knows ======================= */

const STORED_VALUE_MARK_IN_TEXT = /\{"\$stored_value":(\d+)\}/g;

/**
 * A box's or a card's text, with each stored value mark drawn as what the page knows: the text
 * of the value when the page holds every piece of it, the words that it was not saved when the
 * answer held no whole text, and "…" until an answer has come (Stored values). The mark itself is
 * never drawn. A held text is drawn as it is: a product text that reads like a mark stays as it is.
 */
function text_with_its_marks_drawn(text: string, program: string): string {
  return text.replace(STORED_VALUE_MARK_IN_TEXT, (_whole, value_number_text: string) => {
    const value_number = Number(value_number_text);
    const held = stored_value_text_held_by_the_page(program, value_number);
    if (held !== undefined) {
      return held;
    }
    if (whether_the_page_asked_and_the_answer_held_no_whole_text(program, value_number)) {
      return "This text was not saved.";
    }
    return "…";
  });
}

/* ======================= what each box shows at a step ======================= */

type BoxState = "not-yet" | "alive" | "done";

function box_state(box: RunMapBox, c: MapPaintContents): BoxState {
  if (c.whether_live) {
    return box.ended_step_index === null ? "alive" : "done";
  }
  if (c.whether_at_rest) {
    return "done";
  }
  if (box.went_in_step_index > c.step_index) {
    return "not-yet";
  }
  if (box.ended_step_index !== null && box.ended_step_index <= c.step_index) {
    return "done";
  }
  return "alive";
}

function focus_box_id(c: MapPaintContents): string | null {
  if (c.whether_live || c.whether_at_rest) {
    return null;
  }
  return c.layout.steps[c.step_index]?.box_id ?? null;
}

function ending_html(ending: EndingLineOnBox | null): string {
  if (!ending) {
    return "";
  }
  if (ending.kind === "never_came_out") {
    return `<div class="moment"><dt>came out</dt><dd class="state-text">never came out</dd></div>`;
  }
  if (ending.kind === "error") {
    return `<div class="moment is-error"><dt>error</dt><dd class="cut">${escape_html(text_with_its_marks_drawn(ending.text, ending.program))}</dd></div>`;
  }
  return `<div class="moment"><dt>came out</dt><dd class="cut">${escape_html(text_with_its_marks_drawn(ending.text, ending.program))}</dd></div>`;
}

function state_line_html(words: string, lighter: boolean): string {
  return `<div class="moment"><dt>came out</dt><dd class="state-text${lighter ? " is-lighter" : ""}">${escape_html(words)}</dd></div>`;
}

function box_face_html(box: RunMapBox, c: MapPaintContents, state: BoxState, is_focus: boolean): string {
  const flipped = c.compare_boxes?.[box.box_id] ?? null;
  const number_label = flipped ? flipped.number_label : box.number_label;
  const threw = flipped ? flipped.whether_threw : box.whether_threw;
  const refused = flipped ? flipped.whether_refused : box.whether_refused;
  let tags = "";
  if (threw && state !== "not-yet") {
    tags += `<span class="tag is-error-tag">error</span>`;
  }
  if (refused) {
    tags += `<span class="tag">refused</span>`;
  }
  if (is_focus) {
    tags += `<span class="tag">this step</span>`;
  }
  if (flipped?.mark === "called_only_in_this_attempt") {
    tags += `<span class="tag">only in this attempt</span>`;
  }
  let html = `<p class="call-title"><span class="call-number">${escape_html(number_label)}</span><span class="class-name">${escape_html(box.class_name)}</span>${tags}</p>
    <p class="function-name">${escape_html(box.function_name)}</p>`;
  if (box.whether_pile) {
    const words = flipped ? flipped.pile_words : box.pile_words;
    const differs = flipped?.mark === "data_differs";
    return `${html}<p class="pile-says${differs ? " differs" : ""}"><strong>${escape_html(words)}</strong></p>`;
  }
  let moments = "";
  if (flipped) {
    for (const line of flipped.moments) {
      moments += line.whether_differs
        ? `<div class="moment differs"><dt>${line.label}</dt><dd>${escape_html(text_with_its_marks_drawn(line.differing_part_text, flipped.program))}</dd></div>`
        : `<div class="moment${line.whether_refused ? " is-refused" : ""}"><dt>${line.label}</dt><dd class="cut">${escape_html(text_with_its_marks_drawn(line.text, flipped.program))}</dd></div>`;
    }
    moments += ending_html(flipped.ending);
  } else {
    for (const line of box.moments) {
      const shown_from = line.shown_from_step_index;
      const hidden =
        !c.whether_live && !c.whether_at_rest && shown_from !== null && shown_from > c.step_index;
      if (!hidden && state !== "not-yet") {
        moments += `<div class="moment${line.whether_refused ? " is-refused" : ""}"><dt>${line.label}</dt><dd class="cut">${escape_html(text_with_its_marks_drawn(line.text, box.program))}</dd></div>`;
      }
    }
    if (c.whether_live && box.live_state === "working") {
      moments += state_line_html("working now…", false);
    } else if (c.whether_live && box.live_state === "waiting") {
      moments += state_line_html("waiting for a call it made…", true);
    } else if (state === "alive") {
      moments += is_focus
        ? state_line_html("has not come out yet, at this step", false)
        : state_line_html("waiting for a call it made, at this step", true);
    } else if (state === "done") {
      moments += ending_html(box.ending);
    }
  }
  if (moments) {
    html += `<div class="moments-clip"><dl class="moments">${moments}</dl><span class="box-more-hint" aria-hidden="true">… more</span></div>`;
  }
  return html;
}

/**
 * One box's drawn HTML, for a machine check of the page without a browser (§7.4): it is the same
 * function the map calls when it draws a box, with the state the check asks for.
 */
export function box_face_html_for_a_machine_check(
  box: RunMapBox,
  contents: MapPaintContents,
  state: "not-yet" | "alive" | "done" = "done",
  is_focus = false,
): string {
  return box_face_html(box, contents, state, is_focus);
}

/* ======================= the world: areas, arrows, boxes, nodes ======================= */

function box_classes_for(
  box: RunMapBox,
  c: MapPaintContents,
  state: BoxState,
  is_focus: boolean,
  pinned_box_id: string | null,
): string[] {
  const classes = ["call-box", "map-box"];
  if (box.whether_crossing) {
    classes.push("is-crossing");
  }
  if (box.whether_pile) {
    classes.push("is-stacked");
  }
  if (box.box_id === pinned_box_id) {
    classes.push("is-selected");
  }
  if (c.whether_live) {
    if (box.live_state === "working") {
      classes.push("is-working");
    } else if (box.live_state === "waiting") {
      classes.push("is-waiting-live");
    }
  } else if (state === "not-yet") {
    classes.push("is-not-yet");
  } else if (is_focus) {
    classes.push("is-this-step");
  } else if (state === "alive") {
    classes.push("is-waiting");
  }
  if (c.compare_boxes?.[box.box_id]?.mark === "called_only_in_this_attempt") {
    classes.push("is-only-here");
  }
  return classes;
}

function world_html(inst: MapInstance, c: MapPaintContents): string {
  const layout = c.layout;
  const focus = focus_box_id(c);
  const state_by_id = new Map<string, BoxState>();
  const box_by_id = new Map<string, RunMapBox>();
  for (const box of layout.boxes) {
    state_by_id.set(box.box_id, box_state(box, c));
    box_by_id.set(box.box_id, box);
  }
  const absent = (box_id: string) => c.compare_boxes !== null && c.compare_boxes[box_id]?.present === false;

  let html = "";
  for (const area of layout.areas) {
    html += `<div class="area ${area.whether_tend ? "is-tend" : "is-workbench"}" data-key="area-${escape_html(area.first_box_id)}" style="left:${area.left}px;top:${area.top}px;width:${area.width}px;height:${area.height}px">
      <p class="area-label"><strong>${escape_html(area.part_name)}</strong><span class="area-kind">${escape_html(area.kind_words)}</span></p></div>`;
  }

  const head = `${inst.name}-head`;
  const head_big = `${inst.name}-head-big`;
  let paths = "";
  let labels = "";
  for (const edge of layout.edges) {
    if (absent(edge.to_box_id)) {
      continue; // No arrow leads to a call this attempt did not make (§5.9).
    }
    const to_state = state_by_id.get(edge.to_box_id);
    const to_box = box_by_id.get(edge.to_box_id);
    const classes = ["arrow"];
    if (edge.whether_crossing) {
      classes.push("is-crossing");
    }
    if (to_state === "not-yet") {
      classes.push("is-not-yet");
    }
    const lit = c.whether_live ? Boolean(to_box && to_box.live_state !== null) : edge.to_box_id === focus;
    if (lit) {
      classes.push("is-lit");
    }
    paths += `<path class="${classes.join(" ")}" data-key="edge-${escape_html(edge.to_box_id)}" d="${edge.path_d}" marker-end="url(#${edge.whether_crossing || lit ? head_big : head})" />`;
    if (edge.crossing_words) {
      labels += `<p class="crossing-label" data-key="label-${escape_html(edge.to_box_id)}" style="left:${edge.label_left}px;top:${edge.label_bottom}px;width:${edge.label_width}px">${escape_html(edge.crossing_words)}</p>`;
    }
  }

  const io = layout.input_and_output;
  let io_html = "";
  if (io) {
    const first_out = io.first_call_ended_step_index;
    const output_done = c.whether_live
      ? first_out !== null
      : c.whether_at_rest || (first_out !== null && first_out <= c.step_index);
    /* In compare, each attempt's arrows go to and from its own call 1. An attempt that made no call
       has no arrows: the map's first box is an outline for it (§5.9: no arrow leads to an outline). */
    const input_d = c.compare_io ? c.compare_io.input_arrow_d : io.input_arrow_d;
    const output_d = c.compare_io ? c.compare_io.output_arrow_d : io.output_arrow_d;
    if (input_d) {
      paths += `<path class="arrow is-io" data-key="edge-input" d="${input_d}" marker-end="url(#${head_big})" />`;
    }
    if (output_d) {
      paths += `<path class="arrow is-io${output_done ? "" : " is-not-yet"}" data-key="edge-output" d="${output_d}" marker-end="url(#${head_big})" />`;
    }
    const output_peek = output_done
      ? io.output_peek_text
      : c.whether_live
        ? "nothing yet: call 1 has not come out"
        : "not yet, at this step";
    const input_peek = text_with_its_marks_drawn(
      c.compare_io ? c.compare_io.input.peek_text : io.input_peek_text,
      c.compare_io ? c.compare_io.input.program : io.program,
    );
    const shown_output_peek = text_with_its_marks_drawn(
      c.compare_io ? c.compare_io.output.peek_text : output_peek,
      c.compare_io ? c.compare_io.output.program : io.program,
    );
    const differs = (which: "input" | "output") => (c.compare_io?.[which].whether_differs ? " io-differs" : "");
    io_html += `<div class="io-node is-input${differs("input")}" data-key="io-input" data-io-node="input" style="left:${io.node_left}px;top:${io.input_top}px">
      <span class="io-node-dot">input</span><span class="io-node-peek">${escape_html(input_peek)}</span></div>`;
    io_html += `<div class="io-node is-output${output_done ? "" : " is-not-yet"}${differs("output")}" data-key="io-output" data-io-node="output" style="left:${io.node_left}px;top:${io.output_top}px">
      <span class="io-node-dot">output</span><span class="io-node-peek">${escape_html(shown_output_peek)}</span></div>`;
  }

  html += `<svg class="arrows" data-key="arrows" width="${layout.world_width}" height="${layout.world_height}">
    <defs>
      <marker id="${head}" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M0,0 L12,6 L0,12 z" fill="#777" /></marker>
      <marker id="${head_big}" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#111" /></marker>
    </defs>${paths}</svg>${labels}${io_html}`;

  const pinned_box = inst.pinned?.kind === "box" ? inst.pinned.box_id : null;
  for (const box of layout.boxes) {
    const style = `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
    if (absent(box.box_id)) {
      html += `<div class="ghost-box" data-key="box-${escape_html(box.box_id)}" style="${style}"><p class="mono">${escape_html(box.function_name)}</p><p class="ghost-says">not called in this attempt</p></div>`;
      continue;
    }
    const state = state_by_id.get(box.box_id) ?? "done";
    const is_focus = box.box_id === focus;
    const classes = box_classes_for(box, c, state, is_focus, pinned_box);
    html += `<article class="${classes.join(" ")}" data-key="box-${escape_html(box.box_id)}" data-box-id="${escape_html(box.box_id)}" style="${style}"><div class="box-face">${box_face_html(box, c, state, is_focus)}</div></article>`;
  }
  return html;
}

/* ======================= the cards (screen §11, §12) ======================= */

/** A card's blocks. In compare each line carries the program's mark (§5.6). */
function card_blocks_html(
  blocks: ReadonlyArray<CardBlockOnRunMap | CompareCardBlock>,
  program: string,
): string {
  if (blocks.length === 0) {
    return "";
  }
  const body = (block: CardBlockOnRunMap | CompareCardBlock) =>
    "lines" in block
      ? block.lines
          .map((line) => `<pre class="card-line${line.whether_differs ? " line-differs" : ""}">${escape_html(text_with_its_marks_drawn(line.text, program))}</pre>`)
          .join("")
      : `<pre>${escape_html(text_with_its_marks_drawn(block.text, program))}</pre>`;
  return `<div class="card-blocks">${blocks
    .map(
      (block) =>
        `<div class="card-block${block.whether_error ? " is-error" : ""}"><p class="mini-heading">${escape_html(block.heading)}</p>${body(block)}</div>`,
    )
    .join("")}</div>`;
}

/**
 * What the card's data blocks show at this step: walking a finished run shows the call's data
 * as it was at the step (nothing from before it went in or after it came out at that step),
 * and at rest or while live it shows the whole recorded data.
 */
function card_blocks_at_this_step(
  box: RunMapBox,
  c: MapPaintContents,
): { blocks: CardBlockOnRunMap[]; state_line: string } {
  if (c.whether_live || c.whether_at_rest) {
    return { blocks: box.card_blocks, state_line: "" };
  }
  const state = box_state(box, c);
  if (state === "not-yet") {
    return { blocks: [], state_line: "Not gone in yet, at this step." };
  }
  const blocks: CardBlockOnRunMap[] = [];
  for (const block of box.card_blocks) {
    if (block.line_steps && block.line_steps.length > 0) {
      const visible = block.line_steps
        .filter((line) => line.shown_from_step_index <= c.step_index)
        .map((line) => line.text);
      if (visible.length > 0) {
        blocks.push({ ...block, text: visible.join("\n"), line_steps: undefined });
      }
      continue;
    }
    if (
      block.shown_from_step_index !== undefined &&
      block.shown_from_step_index !== null &&
      block.shown_from_step_index > c.step_index
    ) {
      continue;
    }
    if (state === "alive" && (block.heading === "came out" || block.heading === "error")) {
      continue;
    }
    blocks.push(block);
  }
  return {
    blocks,
    state_line: state === "alive" ? "Has not come out yet, at this step." : "",
  };
}

function card_of_box_html(box: RunMapBox, c: MapPaintContents): string {
  const flipped = c.compare_boxes?.[box.box_id] ?? null;
  const program = flipped ? flipped.program : box.program;
  if (flipped) {
    return `<p class="card-name">${escape_html(box.card_full_name)}</p>
    <p class="card-where">${escape_html(box.card_where_words)}</p>${card_blocks_html(flipped.card_blocks, program)}${card_code_html(box.card_code, program)}`;
  }
  const at_step = card_blocks_at_this_step(box, c);
  const state_line = at_step.state_line
    ? `<p class="card-step-state">${escape_html(at_step.state_line)}</p>`
    : "";
  return `<p class="card-name">${escape_html(box.card_full_name)}</p>
    <p class="card-where">${escape_html(box.card_where_words)}</p>${state_line}${card_blocks_html(at_step.blocks, program)}${card_code_html(box.card_code, program)}`;
}

/**
 * The card's code block (screen §11.10–12, WB21): every line of the function with its number,
 * a grey band behind a marked line, and the bold words at its end. A card with no code says the
 * words it has instead: the code was not kept, or only the code as it is now can be shown.
 */
function card_code_html(code: CodeOfTheCardShown | undefined, program: string): string {
  if (!code) {
    return "";
  }
  if (!code.lines || code.lines.length === 0) {
    return code.words ? `<p class="card-code-words">${escape_html(code.words)}</p>` : "";
  }
  const words_by_line = new Map<number, string>();
  for (const band of code.bands ?? []) {
    words_by_line.set(band.line_number, band.words);
  }
  return `<div class="card-code"><p class="mini-heading">THE CODE OF THIS FUNCTION</p>${code.lines
    .map((line) => {
      const words = words_by_line.get(line.line_number);
      return `<span class="code-line${words ? " is-marked" : ""}"><i>${line.line_number}</i>${escape_html(
        text_with_its_marks_drawn(line.text, program),
      )}${words ? ` <b class="code-band-words">${escape_html(words)}</b>` : ""}</span>`;
    })
    .join("")}</div>`;
}

function output_done_at(c: MapPaintContents): boolean {
  const first_out = c.layout.input_and_output?.first_call_ended_step_index ?? null;
  if (c.whether_live) {
    return first_out !== null;
  }
  return c.whether_at_rest || (first_out !== null && first_out <= c.step_index);
}

function io_block_html(which: "input" | "output", c: MapPaintContents): string {
  const io = c.layout.input_and_output;
  const program = io?.program ?? "";
  if (which === "input") {
    return `<div class="io-block" data-io="input"><p class="io-heading">Input at start <span class="io-sub">what call 1 was given</span></p>
      <pre class="io-data">${escape_html(text_with_its_marks_drawn(io?.input_whole_text ?? "", program))}</pre></div>`;
  }
  const done = output_done_at(c);
  const says = c.whether_live
    ? "nothing yet: call 1 has not come out"
    : `Not yet, at this step.${io?.output_comes_at_words ? ` ${io.output_comes_at_words}` : ""}`;
  return `<div class="io-block" data-io="output"><p class="io-heading">Output at end <span class="io-sub">what call 1 gave back</span></p>
    ${done ? `<pre class="io-data">${escape_html(text_with_its_marks_drawn(io?.output_whole_text ?? "", program))}</pre>` : `<p class="not-yet-says">${escape_html(says)}</p>`}</div>`;
}

function editable_input_html(c: MapPaintContents): string {
  const recorded = c.layout.input_and_output?.input_whole_text ?? "";
  return `<div class="io-block" data-io="input">
    <p class="io-heading">Input at start <span class="io-sub">what call 1 was given</span></p>
    <p class="edit-hint">✎ Type in the box to change the input, then run again with it.</p>
    <textarea class="io-edit is-live" data-key="input-edit" spellcheck="false" aria-label="Input at start, editable">${escape_html(recorded)}</textarea>
    <p class="io-actions">
      <button class="small-button is-main" type="button" data-map-act="run-input" disabled>Run with this input</button>
      <button class="small-button" type="button" data-map-act="undo-input" disabled>Undo changes</button>
      <span class="io-shortcut">Ctrl+Enter runs</span>
    </p>
    <p class="io-message" aria-live="polite">Nothing changed yet, so there is nothing new to run.</p>
  </div>`;
}

/** The input card's body: editable for a kept run, read-only for a temporary run (it has no thing to run again). */
export function input_card_body_html(c: MapPaintContents): string {
  return c.whether_temporary_run ? io_block_html("input", c) : editable_input_html(c);
}

function card_content_for_target(
  target: MapInstance["pinned"],
  c: MapPaintContents,
): string {
  if (!target) {
    return "";
  }
  if (target.kind === "input") {
    return input_card_body_html(c);
  }
  if (target.kind === "output") {
    return io_block_html("output", c);
  }
  const box = c.layout.boxes.find((b) => b.box_id === target.box_id);
  if (!box) {
    return "";
  }
  return card_of_box_html(box, c);
}

function top_line_of_a_card(
  inst: MapInstance,
  which: "pinned" | "following",
  target: NonNullable<MapInstance["pinned"]>,
  c: MapPaintContents,
): string {
  const minimized = which === "pinned" ? inst.pinned_minimized : inst.following_minimized;
  const tag = `<span class="pinned-tag${which === "following" ? " is-following" : ""}">${which}</span>`;
  const pin_button =
    which === "following"
      ? `<button class="small-button" type="button" data-map-act="pin-card" title="Pin this card">📌 pin</button>`
      : "";
  let go = "";
  if (target.kind === "box" && !c.whether_live && !c.compare_boxes) {
    const box = c.layout.boxes.find((b) => b.box_id === target.box_id);
    if (box) {
      go = `<button class="small-button" type="button" data-map-act="go-to-step" data-step="${box.went_in_step_index}">go to this step</button>`;
    }
  }
  const minimize_button = `<button class="small-button" type="button" data-map-act="minimize-card" data-card-kind="${which}">${minimized ? "restore" : "minimize"}</button>`;
  const close_button = `<button class="small-button" type="button" data-map-act="close-card" data-card-kind="${which}">× close (Esc)</button>`;
  return `<p class="card-top">${tag}${pin_button}${go}<span class="card-actions">${minimize_button}${close_button}</span></p>`;
}

function pinned_card_html(inst: MapInstance, c: MapPaintContents): string {
  if (!inst.pinned) {
    return "";
  }
  const body = card_content_for_target(inst.pinned, c);
  if (!body) {
    return "";
  }
  return `${top_line_of_a_card(inst, "pinned", inst.pinned, c)}<div class="card-body">${body}</div>`;
}

function following_card_html(inst: MapInstance, c: MapPaintContents): string {
  if (!inst.following_card_target) {
    return "";
  }
  const body = card_content_for_target(inst.following_card_target, c);
  if (!body) {
    return "";
  }
  return `${top_line_of_a_card(inst, "following", inst.following_card_target, c)}<div class="card-body">${body}</div>`;
}

/* ======================= moving and zooming (screen §6.10–17) ======================= */

function world_size(inst: MapInstance): { w: number; h: number } {
  const layout = inst.contents?.layout;
  return { w: Math.max(1, layout?.world_width ?? 1), h: Math.max(1, layout?.world_height ?? 1) };
}

function usable_width(inst: MapInstance): number {
  let covered = 0;
  if (!inst.pinned_card.hidden) {
    covered += PINNED_WIDTH + 20;
  }
  if (!inst.following_card.hidden) {
    covered += PINNED_WIDTH + 20;
  }
  if (!inst.compare_card.hidden) {
    covered += PINNED_WIDTH + 20;
  }
  return Math.max(120, inst.viewport.clientWidth - covered);
}

function apply_view(inst: MapInstance): void {
  const { w, h } = world_size(inst);
  const view_w = inst.viewport.clientWidth;
  const view_h = inst.viewport.clientHeight;
  inst.shift_x = clamp(inst.shift_x, 160 - w * inst.scale, Math.max(160, view_w - 160));
  inst.shift_y = clamp(inst.shift_y, 160 - h * inst.scale, Math.max(160, view_h - 160));
  inst.world.style.transform = `translate(${inst.shift_x}px, ${inst.shift_y}px) scale(${inst.scale})`;
  const level = level_of(inst.scale);
  inst.world.dataset.level = level;
  inst.world.style.setProperty("--inverse-scale", String(1 / inst.scale));
  inst.zoom_readout.textContent = `${Math.round(inst.scale * 100)}%`;
  inst.zoom_level.textContent = LEVEL_WORDS[level];
  draw_minimap(inst);
}

function stop_animation(inst: MapInstance): void {
  if (inst.animation !== null) {
    cancel_frame(inst.animation);
  }
  inst.animation = null;
}

/** Moves the program makes itself glide for a quarter of a second; moves by hand are instant (§8.14). */
function glide_to(inst: MapInstance, target_scale: number, target_x: number, target_y: number): void {
  stop_animation(inst);
  const start = performance.now();
  const from = { scale: inst.scale, x: inst.shift_x, y: inst.shift_y };
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / 250);
    const ease = 1 - Math.pow(1 - t, 3);
    inst.scale = from.scale + (target_scale - from.scale) * ease;
    inst.shift_x = from.x + (target_x - from.x) * ease;
    inst.shift_y = from.y + (target_y - from.y) * ease;
    apply_view(inst);
    inst.animation = t < 1 ? next_frame(tick) : null;
  };
  inst.animation = next_frame(tick);
}

function zoom_at(inst: MapInstance, new_scale: number, at_x: number, at_y: number): void {
  stop_animation(inst);
  const s = clamp(new_scale, MIN_SCALE, MAX_SCALE);
  inst.shift_x = at_x - (at_x - inst.shift_x) * (s / inst.scale);
  inst.shift_y = at_y - (at_y - inst.shift_y) * (s / inst.scale);
  inst.scale = s;
  apply_view(inst);
}

/** Scale that shows the whole run in the window. There is no 18% floor on this fit. */
export function scale_of_the_whole_run_fit_with_no_eighteen_percent_floor(
  world_width: number,
  world_height: number,
  window_width: number,
  window_height: number,
): number {
  if (!(world_width > 0) || !(world_height > 0) || !(window_width > 0) || !(window_height > 0)) {
    return 1;
  }
  const fitted = Math.min(window_width / world_width, window_height / world_height) * 0.95;
  return Math.min(fitted, MAX_SCALE);
}

function whole_run_view(inst: MapInstance): { s: number; x: number; y: number } {
  const { w, h } = world_size(inst);
  const width = usable_width(inst);
  const height = inst.viewport.clientHeight;
  const s = scale_of_the_whole_run_fit_with_no_eighteen_percent_floor(w, h, width, height);
  if (s === 1 && (!(w > 0) || !(h > 0) || !(width > 0) || !(height > 0))) {
    return { s: 1, x: 20, y: 20 };
  }
  return { s, x: (width - w * s) / 2, y: (height - h * s) / 2 };
}

function show_whole_run(inst: MapInstance, instantly: boolean): void {
  const view = whole_run_view(inst);
  if (instantly) {
    stop_animation(inst);
    inst.scale = view.s;
    inst.shift_x = view.x;
    inst.shift_y = view.y;
    apply_view(inst);
  } else {
    glide_to(inst, view.s, view.x, view.y);
  }
}

/** Bring one box into the part of the map the pinned card does not cover (§11.15). */
function bring_into_view(inst: MapInstance, box_id: string, target_scale?: number): void {
  const box = inst.contents?.layout.boxes.find((b) => b.box_id === box_id);
  if (!box) {
    return;
  }
  const s = target_scale ?? inst.scale;
  const left = box.x * s + inst.shift_x;
  const right = (box.x + box.width) * s + inst.shift_x;
  const top = box.y * s + inst.shift_y;
  const bottom = (box.y + box.height) * s + inst.shift_y;
  const margin = 60;
  const needs_move =
    target_scale !== undefined ||
    left < margin ||
    right > usable_width(inst) - margin ||
    top < margin ||
    bottom > inst.viewport.clientHeight - margin;
  if (!needs_move) {
    return;
  }
  glide_to(
    inst,
    s,
    usable_width(inst) / 2 - (box.x + box.width / 2) * s,
    inst.viewport.clientHeight / 2 - (box.y + box.height / 2) * s,
  );
}

function hands_moved_the_map(inst: MapInstance): void {
  stop_animation(inst);
  if (inst.following) {
    inst.following = false;
    inst.follow_button.hidden = false;
  }
}

function glide_zoom(inst: MapInstance, factor: number): void {
  hands_moved_the_map(inst);
  const s = clamp(inst.scale * factor, MIN_SCALE, MAX_SCALE);
  const cx = usable_width(inst) / 2;
  const cy = inst.viewport.clientHeight / 2;
  glide_to(inst, s, cx - (cx - inst.shift_x) * (s / inst.scale), cy - (cy - inst.shift_y) * (s / inst.scale));
}

/* ======================= the whole run, small (screen §6.15) ======================= */

/** The small whole-run picture fits at most 420 pixels wide and 150 high (screen §6.16, MAP4). */
export function scale_of_the_small_whole_run_picture(
  world_width: number,
  world_height: number,
  options: { whether_to_keep_the_10_1_width?: boolean } = {},
): number {
  if (!(world_width > 0) || !(world_height > 0)) {
    return 1;
  }
  const widest = options.whether_to_keep_the_10_1_width ? 210 : 420;
  return Math.min(widest / world_width, 150 / world_height);
}

function draw_minimap(inst: MapInstance): void {
  const c = inst.contents;
  if (!c) {
    inst.minimap.innerHTML = "";
    inst.minimap_base_html = "";
    inst.minimap_base_key = "";
    return;
  }
  const { w, h } = world_size(inst);
  const k = scale_of_the_small_whole_run_picture(w, h);
  inst.minimap.setAttribute("width", String(Math.round(w * k)));
  inst.minimap.setAttribute("height", String(Math.round(h * k)));
  const focus = focus_box_id(c);
  const focus_box = focus ? c.layout.boxes.find((box) => box.box_id === focus) : undefined;
  const x = (-inst.shift_x / inst.scale) * k;
  const y = (-inst.shift_y / inst.scale) * k;
  const vw = (inst.viewport.clientWidth / inst.scale) * k;
  const vh = (inst.viewport.clientHeight / inst.scale) * k;
  const base_key = `${c.identity}:${c.layout.boxes.length}:${c.layout.areas.length}:${w}:${h}`;
  if (inst.minimap_base_key !== base_key) {
    let base = "";
    for (const area of c.layout.areas) {
      base += `<rect x="${area.left * k}" y="${area.top * k}" width="${area.width * k}" height="${area.height * k}" rx="2" fill="${area.whether_tend ? "#d2d2d2" : "#e6e6e6"}" />`;
    }
    for (const box of c.layout.boxes) {
      base += `<rect x="${box.x * k}" y="${box.y * k}" width="${box.width * k}" height="${box.height * k}" fill="#fff" stroke="#333" stroke-width="0.6" />`;
    }
    inst.minimap_base_html = base;
    inst.minimap_base_key = base_key;
    const fx = focus_box ? focus_box.x * k : 0;
    const fy = focus_box ? focus_box.y * k : 0;
    const fw = focus_box ? focus_box.width * k : 0;
    const fh = focus_box ? focus_box.height * k : 0;
    inst.minimap.innerHTML = `<g class="minimap-base">${base}</g><rect class="minimap-focus" x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="#111" /><rect class="minimap-view" x="${x}" y="${y}" width="${vw}" height="${vh}" />`;
    return;
  }
  const focus_el = inst.minimap.querySelector?.(".minimap-focus");
  if (focus_el?.setAttribute) {
    focus_el.setAttribute("x", String(focus_box ? focus_box.x * k : 0));
    focus_el.setAttribute("y", String(focus_box ? focus_box.y * k : 0));
    focus_el.setAttribute("width", String(focus_box ? focus_box.width * k : 0));
    focus_el.setAttribute("height", String(focus_box ? focus_box.height * k : 0));
  }
  const view_el = inst.minimap.querySelector?.(".minimap-view");
  if (view_el?.setAttribute) {
    view_el.setAttribute("x", String(x));
    view_el.setAttribute("y", String(y));
    view_el.setAttribute("width", String(vw));
    view_el.setAttribute("height", String(vh));
  }
}

function jump_from_minimap(inst: MapInstance, event: Dom): void {
  const { w, h } = world_size(inst);
  const k = scale_of_the_small_whole_run_picture(w, h);
  const rect = inst.minimap.getBoundingClientRect();
  hands_moved_the_map(inst);
  inst.shift_x = inst.viewport.clientWidth / 2 - ((event.clientX - rect.left) / k) * inst.scale;
  inst.shift_y = inst.viewport.clientHeight / 2 - ((event.clientY - rect.top) / k) * inst.scale;
  apply_view(inst);
}

/* ======================= hover and pin ======================= */

function hide_hover_now(inst: MapInstance): void {
  if (inst.hover_timer) {
    clearTimeout(inst.hover_timer);
  }
  if (inst.hover_close_timer) {
    clearTimeout(inst.hover_close_timer);
  }
  inst.hover_card.hidden = true;
  inst.hover_target = null;
}

/** Beside the box: right of a box in the left half, left of one in the right half; a few pixels over its edge (§11.3–4). */
function place_card_beside(inst: MapInstance, anchor: Dom): void {
  const box = anchor.getBoundingClientRect();
  const view = inst.viewport.getBoundingClientRect();
  const card_w = inst.hover_card.offsetWidth;
  const card_h = inst.hover_card.offsetHeight;
  const box_center_x = box.left + box.width / 2 - view.left;
  let left = box_center_x < usable_width(inst) / 2 ? box.right - view.left - 4 : box.left - view.left - card_w + 4;
  left = clamp(left, 8, inst.viewport.clientWidth - card_w - 8);
  let top = box.top - view.top + box.height / 2 - card_h / 2;
  top = clamp(top, 8, inst.viewport.clientHeight - card_h - 8);
  inst.hover_card.style.left = `${left}px`;
  inst.hover_card.style.top = `${top}px`;
}

/** Hover words on an input or output node. A temporary run never offers to change the input. */
export function pin_words_when_the_pointer_rests_on_an_input_or_output_node(
  target: "input" | "output",
  whether_temporary_run: boolean,
): string {
  if (target === "input" && !whether_temporary_run) {
    return "Click the node to open this card and change it.";
  }
  return "Click the node to open this card.";
}

function open_hover(inst: MapInstance, target: string, anchor: Dom): void {
  const c = inst.contents;
  if (!c) {
    return;
  }
  if (target === "input" || target === "output") {
    const pin_words = pin_words_when_the_pointer_rests_on_an_input_or_output_node(
      target,
      c.whether_temporary_run === true,
    );
    inst.hover_card.innerHTML = `${io_block_html(target, c)}<p class="card-hint">${pin_words}</p>`;
  } else {
    const box = c.layout.boxes.find((b) => b.box_id === target);
    if (!box) {
      return;
    }
    inst.hover_card.innerHTML = `${card_of_box_html(box, c)}<p class="card-hint">Click the box to open this card.</p>`;
  }
  inst.hover_card.hidden = false;
  place_card_beside(inst, anchor);
  inst.hover_target = target;
}

function remember_the_calls_shown_for_the_poll(inst: MapInstance): void {
  const pinned_box = inst.pinned?.kind === "box" ? inst.pinned.box_id : null;
  const following_box =
    inst.following_card_target?.kind === "box" ? inst.following_card_target.box_id : null;
  set_the_call_whose_card_is_shown_on_whiteboard_session(pinned_box);
  set_the_call_whose_following_card_is_shown_on_whiteboard_session(following_box);
  inst.callbacks.open_or_close_the_inside_of_a_call?.(pinned_box ?? following_box);
}

function repaint_cards(
  inst: MapInstance,
  options: { resetPinned?: boolean; resetFollowing?: boolean } = {},
): void {
  const c = inst.contents;
  if (!c) {
    inst.pinned_card.hidden = true;
    inst.following_card.hidden = true;
    inst.pinned_card.innerHTML = "";
    inst.following_card.innerHTML = "";
    set_class_flag(inst.viewport, "has-pinned-card", false);
    return;
  }
  let card_target_cleared = false;
  let pinned_cleared = false;
  const pinned_html = pinned_card_html(inst, c);
  const pinned_before_scroll = Number(inst.pinned_card.scrollTop ?? 0);
  if (!pinned_html) {
    if (inst.pinned) {
      card_target_cleared = true;
      pinned_cleared = true;
    }
    inst.pinned = null;
    inst.pinned_minimized = false;
    inst.pinned_card.hidden = true;
    inst.pinned_card.innerHTML = "";
  } else {
    patch_whiteboard_region_in_place_from_html(inst.pinned_card, pinned_html);
    inst.pinned_card.hidden = false;
    inst.pinned_card.className = `pinned-card${inst.pinned_minimized ? " is-minimized" : ""}`;
    inst.pinned_card.scrollTop = options.resetPinned ? 0 : pinned_before_scroll;
    if (inst.pinned?.kind === "input") {
      check_input_edit(inst, inst.pinned_card);
    }
  }
  const following_html = following_card_html(inst, c);
  const following_before_scroll = Number(inst.following_card.scrollTop ?? 0);
  if (!following_html) {
    if (inst.following_card_target) {
      card_target_cleared = true;
    }
    inst.following_card_target = null;
    inst.following_minimized = false;
    inst.following_card.hidden = true;
    inst.following_card.innerHTML = "";
  } else {
    patch_whiteboard_region_in_place_from_html(inst.following_card, following_html);
    inst.following_card.hidden = false;
    inst.following_card.className = `following-card${inst.following_minimized ? " is-minimized" : ""}`;
    inst.following_card.scrollTop = options.resetFollowing ? 0 : following_before_scroll;
    if (inst.following_card_target?.kind === "input") {
      check_input_edit(inst, inst.following_card);
    }
  }
  set_class_flag(inst.viewport, "has-pinned-card", !inst.pinned_card.hidden);
  if (card_target_cleared) {
    remember_the_calls_shown_for_the_poll(inst);
    if (pinned_cleared) {
      update_selected_box_on_world(inst);
    }
  }
}

function update_selected_box_on_world(inst: MapInstance): void {
  if (!inst.contents) {
    return;
  }
  const pinned_box = inst.pinned?.kind === "box" ? inst.pinned.box_id : null;
  for (const box of inst.contents.layout.boxes) {
    const element = inst.world.querySelector(`[data-box-id="${css_escape(box.box_id)}"]`);
    if (!element) {
      continue;
    }
    const had_overflowing =
      element.classList?.contains?.("is-overflowing") === true ||
      String(element.className ?? "").split(/\s+/).includes("is-overflowing");
    const classes = box_classes_for(
      box,
      inst.contents,
      box_state(box, inst.contents),
      box.box_id === focus_box_id(inst.contents),
      pinned_box,
    );
    if (had_overflowing) {
      classes.push("is-overflowing");
    }
    element.className = classes.join(" ");
  }
}

function open_following_for(
  inst: MapInstance,
  target: NonNullable<MapInstance["pinned"]>,
): void {
  const previous = inst.following_card_target;
  const same =
    previous !== null &&
    (target.kind === "box"
      ? previous.kind === "box" && previous.box_id === target.box_id
      : previous.kind === target.kind);
  inst.following_card_target = target;
  if (!same) {
    inst.following_minimized = false;
  }
  inst.compare_card.hidden = true;
  hide_hover_now(inst);
  remember_the_calls_shown_for_the_poll(inst);
  repaint_cards(inst, { resetFollowing: !same });
  if (target.kind === "box") {
    bring_into_view(inst, target.box_id);
  }
}

function pin_the_following_card(inst: MapInstance): void {
  if (!inst.following_card_target) {
    return;
  }
  const pinned_target = inst.following_card_target;
  inst.pinned = pinned_target;
  inst.following_card_target = null;
  inst.following_minimized = false;
  inst.pinned_minimized = false;
  remember_the_calls_shown_for_the_poll(inst);
  repaint_cards(inst, { resetPinned: true, resetFollowing: true });
  update_selected_box_on_world(inst);
  if (pinned_target.kind === "box") {
    bring_into_view(inst, pinned_target.box_id);
  }
}

function close_pinned_card(inst: MapInstance): void {
  inst.pinned = null;
  inst.pinned_minimized = false;
  remember_the_calls_shown_for_the_poll(inst);
  repaint_cards(inst, { resetPinned: true });
  update_selected_box_on_world(inst);
}

function close_following_card(inst: MapInstance): void {
  inst.following_card_target = null;
  inst.following_minimized = false;
  remember_the_calls_shown_for_the_poll(inst);
  repaint_cards(inst, { resetFollowing: true });
}

function open_compare_card(inst: MapInstance, box_id: string): void {
  const html = inst.callbacks.compare_card_html_for_box?.(box_id);
  if (!html) {
    return;
  }
  hide_hover_now(inst);
  inst.pinned = null;
  inst.following_card_target = null;
  remember_the_calls_shown_for_the_poll(inst);
  inst.pinned_card.hidden = true;
  inst.following_card.hidden = true;
  set_class_flag(inst.viewport, "has-pinned-card", false);
  inst.compare_card.innerHTML = `<p class="card-top"><span class="pinned-tag">every attempt</span><button class="small-button" type="button" data-map-act="close-card">× close (Esc)</button></p>${html}`;
  inst.compare_card.hidden = false;
  inst.compare_card.scrollTop = 0;
  set_class_flag(inst.viewport, "has-pinned-card", false);
  bring_into_view(inst, box_id);
}

/* The input card: a text box from the start; Run stays grey until the text differs and is valid JSON (§12.1–6). */
function check_input_edit(inst: MapInstance, card: Dom): void {
  const c = inst.contents;
  const box = card.querySelector(".io-edit");
  if (!c || !box) {
    return;
  }
  const recorded = c.layout.input_and_output?.input_whole_text ?? "";
  const run_button = card.querySelector('[data-map-act="run-input"]');
  const undo_button = card.querySelector('[data-map-act="undo-input"]');
  const message = card.querySelector(".io-message");
  const changed = box.value !== recorded;
  undo_button.disabled = !changed;
  message.className = "io-message";
  if (!changed) {
    run_button.disabled = true;
    message.textContent = "Nothing changed yet, so there is nothing new to run.";
    return;
  }
  try {
    JSON.parse(box.value);
    run_button.disabled = false;
    message.textContent = `Changed. Running makes attempt ${c.next_attempt_number} of ${c.thing_name} with this input. Attempt ${c.attempt_number} stays exactly as it is.`;
  } catch (error) {
    run_button.disabled = true;
    message.className = "io-message is-wrong";
    message.textContent = `Not valid JSON yet, so it cannot run: ${(error as Error).message}`;
  }
}

function run_edited_input(inst: MapInstance, card: Dom): void {
  const box = card.querySelector(".io-edit");
  const run_button = card.querySelector('[data-map-act="run-input"]');
  if (!box || !run_button || run_button.disabled) {
    return;
  }
  inst.callbacks.run_with_edited_input?.(JSON.parse(box.value));
}

/* ======================= building one map once ======================= */

const SKELETON = `<div class="map-viewport" data-map-viewport>
  <div class="map-world" data-map-world></div>
  <div class="map-tools">
    <button class="small-button" type="button" data-map-act="fit" title="Key 0">whole run</button>
    <button class="small-button" type="button" data-map-act="zoom-out" title="Key −">−</button>
    <span class="zoom-readout" data-zoom-readout></span>
    <button class="small-button" type="button" data-map-act="zoom-in" title="Key +">+</button>
    <span class="zoom-level" data-zoom-level></span>
  </div>
  <button class="follow-button" type="button" data-map-act="follow" hidden>follow the run (F)</button>
  <svg class="minimap" aria-label="The whole run, small. Click or drag to jump."></svg>
  <aside class="hover-card" hidden></aside>
  <aside class="pinned-card" hidden></aside>
  <aside class="following-card" hidden></aside>
  <aside class="compare-card" hidden></aside>
</div>`;

function create_instance(name: string, host: Dom): MapInstance {
  host.innerHTML = SKELETON;
  const viewport = host.querySelector("[data-map-viewport]");
  const inst: MapInstance = {
    name,
    host,
    viewport,
    world: host.querySelector("[data-map-world]"),
    minimap: host.querySelector(".minimap"),
    follow_button: host.querySelector(".follow-button"),
    hover_card: host.querySelector(".hover-card"),
    pinned_card: host.querySelector(".pinned-card"),
    following_card: host.querySelector(".following-card"),
    compare_card: host.querySelector(".compare-card"),
    zoom_readout: host.querySelector("[data-zoom-readout]"),
    zoom_level: host.querySelector("[data-zoom-level]"),
    scale: 1,
    shift_x: 0,
    shift_y: 0,
    following: true,
    animation: null,
    contents: null,
    callbacks: {},
    pinned: null,
    following_card_target: null,
    pinned_minimized: false,
    following_minimized: false,
    pinned_scroll_top: 0,
    following_scroll_top: 0,
    minimap_base_html: "",
    minimap_base_key: "",
    hover_timer: null,
    hover_close_timer: null,
    hover_target: null,
    drag: null,
    minimap_dragging: false,
    last_follow_box_id: null,
    last_walk_step_index: null,
  };
  wire_instance(inst);
  return inst;
}

function wire_instance(inst: MapInstance): void {
  const { viewport, world, hover_card, pinned_card, following_card, minimap } = inst;
  const window_like = (globalThis as Dom).window ?? globalThis;

  /* Trackpad: two fingers arrive as wheel messages; a pinch arrives as a wheel message with ctrlKey set (§6.10–11). */
  viewport.addEventListener(
    "wheel",
    (event: Dom) => {
      if (event.target.closest(".pinned-card, .following-card, .hover-card, .compare-card") && !event.ctrlKey) {
        return;
      }
      event.preventDefault();
      hide_hover_now(inst);
      const unit = event.deltaMode === 1 ? 16 : 1;
      const rect = viewport.getBoundingClientRect();
      if (event.ctrlKey) {
        hands_moved_the_map(inst);
        zoom_at(inst, inst.scale * Math.exp(-event.deltaY * unit * 0.01), event.clientX - rect.left, event.clientY - rect.top);
      } else {
        let dx = event.deltaX * unit;
        let dy = event.deltaY * unit;
        if (event.shiftKey && dx === 0) {
          dx = dy;
          dy = 0;
        }
        hands_moved_the_map(inst);
        inst.shift_x -= dx;
        inst.shift_y -= dy;
        apply_view(inst);
      }
    },
    { passive: false },
  );
  let scale_at_gesture_start = 1;
  viewport.addEventListener("gesturestart", (event: Dom) => {
    event.preventDefault();
    scale_at_gesture_start = inst.scale;
  });
  viewport.addEventListener("gesturechange", (event: Dom) => {
    event.preventDefault();
    const rect = viewport.getBoundingClientRect();
    hands_moved_the_map(inst);
    zoom_at(inst, scale_at_gesture_start * event.scale, event.clientX - rect.left, event.clientY - rect.top);
  });

  /* Mouse: drag the empty background to slide the map. */
  viewport.addEventListener("pointerdown", (event: Dom) => {
    if (
      event.button !== 0 ||
      event.target.closest(".map-box, .io-node, .map-tools, .minimap, .pinned-card, .following-card, .hover-card, .compare-card, .follow-button")
    ) {
      return;
    }
    inst.drag = { x: event.clientX, y: event.clientY, shift_x: inst.shift_x, shift_y: inst.shift_y };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-dragging");
  });
  viewport.addEventListener("pointermove", (event: Dom) => {
    if (!inst.drag) {
      return;
    }
    hands_moved_the_map(inst);
    inst.shift_x = inst.drag.shift_x + (event.clientX - inst.drag.x);
    inst.shift_y = inst.drag.shift_y + (event.clientY - inst.drag.y);
    apply_view(inst);
  });
  const end_drag = () => {
    inst.drag = null;
    viewport.classList.remove("is-dragging");
  };
  viewport.addEventListener("pointerup", end_drag);
  viewport.addEventListener("pointercancel", end_drag);

  minimap.addEventListener("pointerdown", (event: Dom) => {
    inst.minimap_dragging = true;
    minimap.setPointerCapture(event.pointerId);
    jump_from_minimap(inst, event);
  });
  minimap.addEventListener("pointermove", (event: Dom) => {
    if (inst.minimap_dragging) {
      jump_from_minimap(inst, event);
    }
  });
  minimap.addEventListener("pointerup", () => {
    inst.minimap_dragging = false;
  });
  minimap.addEventListener("click", (event: Dom) => {
    jump_from_minimap(inst, event);
  });

  /* Hover: about a third of a second at rest opens the card; passing over opens nothing (§11.1, §7.31). */
  world.addEventListener("pointerover", (event: Dom) => {
    const anchor = event.target.closest(".map-box, .io-node");
    if (!anchor || inst.drag) {
      return;
    }
    if (inst.hover_close_timer) {
      clearTimeout(inst.hover_close_timer);
    }
    const target = anchor.dataset.boxId ?? anchor.dataset.ioNode;
    const pinned_target = inst.pinned?.kind === "box" ? inst.pinned.box_id : inst.pinned?.kind;
    const following_target =
      inst.following_card_target?.kind === "box"
        ? inst.following_card_target.box_id
        : inst.following_card_target?.kind;
    if (!target || target === inst.hover_target || target === pinned_target || target === following_target) {
      return;
    }
    if (inst.hover_timer) {
      clearTimeout(inst.hover_timer);
    }
    inst.hover_timer = setTimeout(() => open_hover(inst, target, anchor), 330);
  });
  world.addEventListener("pointerout", (event: Dom) => {
    if (!event.target.closest(".map-box, .io-node")) {
      return;
    }
    if (inst.hover_timer) {
      clearTimeout(inst.hover_timer);
    }
    inst.hover_close_timer = setTimeout(() => hide_hover_now(inst), 330);
  });
  hover_card.addEventListener("pointerenter", () => {
    if (inst.hover_close_timer) {
      clearTimeout(inst.hover_close_timer);
    }
  });
  hover_card.addEventListener("pointerleave", () => {
    inst.hover_close_timer = setTimeout(() => hide_hover_now(inst), 330);
  });

  /* Click pins (§11.14); in compare it opens the card with every attempt (§5.6). Double-click zooms to the box (§6.12). */
  world.addEventListener("click", (event: Dom) => {
    const box = event.target.closest(".map-box");
    if (box) {
      const box_id = box.dataset.boxId;
      if (inst.callbacks.compare_card_html_for_box) {
        open_compare_card(inst, box_id);
      } else {
        open_following_for(inst, { kind: "box", box_id });
      }
      return;
    }
    const node = event.target.closest(".io-node");
    if (node && inst.callbacks.compare_card_html_for_box) {
      // Compare: the same kind of card, for the input or the output (§5.6).
      open_compare_card(inst, node.dataset.ioNode === "input" ? "io:input" : "io:output");
    } else if (node) {
      open_following_for(inst, { kind: node.dataset.ioNode === "input" ? "input" : "output" });
    }
  });
  world.addEventListener("dblclick", (event: Dom) => {
    const box = event.target.closest(".map-box");
    if (box) {
      hands_moved_the_map(inst);
      bring_into_view(inst, box.dataset.boxId, 1);
    }
  });

  /* Buttons inside the map: tools, follow, cards. */
  viewport.addEventListener("click", (event: Dom) => {
    const button = event.target.closest("[data-map-act]");
    if (!button) {
      return;
    }
    const act = button.dataset.mapAct;
    if (act === "fit") {
      hands_moved_the_map(inst);
      show_whole_run(inst, false);
    } else if (act === "zoom-in") {
      glide_zoom(inst, 1.3);
    } else if (act === "zoom-out") {
      glide_zoom(inst, 1 / 1.3);
    } else if (act === "follow") {
      start_following(inst);
    } else if (act === "pin-card") {
      pin_the_following_card(inst);
    } else if (act === "minimize-card") {
      const kind = button.dataset.cardKind;
      if (kind === "following") {
        inst.following_minimized = !inst.following_minimized;
      } else {
        inst.pinned_minimized = !inst.pinned_minimized;
      }
      repaint_cards(inst);
    } else if (act === "close-card") {
      const kind = button.dataset.cardKind;
      if (kind === "following") {
        close_following_card(inst);
      } else if (button.closest(".compare-card")) {
        inst.compare_card.hidden = true;
      } else {
        close_pinned_card(inst);
      }
    } else if (act === "go-to-step") {
      inst.callbacks.go_to_step?.(Number(button.dataset.step));
    } else if (act === "undo-input") {
      const input_card = button.closest(".following-card") ? following_card : pinned_card;
      const box = input_card.querySelector(".io-edit");
      box.value = inst.contents?.layout.input_and_output?.input_whole_text ?? "";
      check_input_edit(inst, input_card);
      box.focus();
    } else if (act === "run-input") {
      const input_card = button.closest(".following-card") ? following_card : pinned_card;
      run_edited_input(inst, input_card);
    }
  });
  for (const card of [pinned_card, following_card]) {
    card.addEventListener("input", () => check_input_edit(inst, card));
    card.addEventListener("keydown", (event: Dom) => {
      if (!event.target.closest(".io-edit")) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        run_edited_input(inst, card);
      } else if (event.key === "Escape") {
        // While typing, every key belongs to the text; Escape leaves the box (§12.7).
        event.stopPropagation();
        event.target.blur();
      }
    });
  }

  window_like.addEventListener?.("resize", () => apply_view(inst));
}

/**
 * MAP1: a finished run opens at 100 percent (scale 1) with step 1's box at the top left of the
 * visible map. It is not shrunk to fit the whole run; the small whole-run picture shows the shape.
 * `whether_to_shrink_the_whole_run_instead` is the fault a gate row switches on: the old opening
 * that fits the whole run into the window.
 */
export function opening_view_of_a_finished_run(
  layout: CallTreeLayoutModel,
  options: { whether_to_shrink_the_whole_run_instead?: boolean } = {},
): {
  scale: number;
  shift_x: number;
  shift_y: number;
} {
  const first_box_id = layout.steps[0]?.box_id;
  const first_box = first_box_id ? layout.boxes.find((box) => box.box_id === first_box_id) : undefined;
  if (options.whether_to_shrink_the_whole_run_instead) {
    const scale = Math.min(
      800 / Math.max(1, layout.world_width),
      600 / Math.max(1, layout.world_height),
      1,
    );
    return {
      scale,
      shift_x: first_box ? 20 - first_box.x * scale : 20,
      shift_y: first_box ? 20 - first_box.y * scale : 20,
    };
  }
  return {
    scale: 1,
    shift_x: first_box ? 20 - first_box.x : 20,
    shift_y: first_box ? 20 - first_box.y : 20,
  };
}

function open_a_finished_run_at_step_one(inst: MapInstance): void {
  if (!inst.contents) {
    return;
  }
  const view = opening_view_of_a_finished_run(inst.contents.layout);
  inst.scale = view.scale;
  inst.shift_x = view.shift_x;
  inst.shift_y = view.shift_y;
  apply_view(inst);
}

/**
 * MAP2: follow goes to step 1 at 100 percent zoom. `whether_to_keep_the_opening_zoom` is the fault
 * a gate row switches on: follow keeps the whole-run fit and the last step.
 */
export function follow_view_of_a_finished_run(
  layout: CallTreeLayoutModel,
  options: { whether_to_keep_the_opening_zoom?: boolean } = {},
): {
  scale: number;
  box_id: string | undefined;
} {
  if (options.whether_to_keep_the_opening_zoom) {
    const fit = Math.min(
      800 / Math.max(1, layout.world_width),
      600 / Math.max(1, layout.world_height),
      1,
    );
    return { scale: fit, box_id: layout.steps[Math.min(1, layout.steps.length - 1)]?.box_id };
  }
  return { scale: 1, box_id: layout.steps[0]?.box_id };
}

function start_following(inst: MapInstance): void {
  inst.following = true;
  inst.follow_button.hidden = true;
  inst.last_follow_box_id = null;
  if (inst.contents && !inst.contents.whether_live) {
    const view = follow_view_of_a_finished_run(inst.contents.layout);
    if (view.box_id) {
      // Follow goes to step 1 at 100 percent zoom: the session walk moves, the strip and map
      // repaint, and the viewport shows step 1's box at scale 1 (MAP2, screen §6.9, §8.14).
      inst.callbacks.go_to_step?.(0);
      inst.following = true;
      inst.follow_button.hidden = true;
      inst.last_follow_box_id = null;
      const latest_view = inst.contents ? follow_view_of_a_finished_run(inst.contents.layout) : view;
      const box_id = latest_view.box_id ?? view.box_id;
      inst.last_follow_box_id = box_id;
      bring_into_view(inst, box_id, latest_view.scale);
      return;
    }
  }
  follow_now(inst);
}

/** The map follows the call that is working (live, §8.14) or the box of the step (walking, §10.7). */
function follow_now(inst: MapInstance): void {
  const c = inst.contents;
  if (!c || !inst.following) {
    return;
  }
  let target: string | null = null;
  if (c.whether_live) {
    target = c.layout.boxes.find((b) => b.live_state === "working")?.box_id ?? null;
  } else {
    target = focus_box_id(c);
  }
  if (!target || target === inst.last_follow_box_id) {
    return;
  }
  inst.last_follow_box_id = target;
  // Only to keep the box on the screen, at the zoom the map has (§8.14, §10.7; the try's re-centring
  // at 90% on every step differs from the words, and the words win).
  bring_into_view(inst, target);
}

/* ======================= the entry points ======================= */

function call_box_of_current_step(c: MapPaintContents): string | null {
  const focus = focus_box_id(c);
  if (focus) {
    return focus;
  }
  return c.layout.steps[c.step_index]?.box_id ?? null;
}

function sync_following_card_to_step(inst: MapInstance, c: MapPaintContents): boolean {
  if (!inst.following_card_target) {
    return false;
  }
  const box_id = call_box_of_current_step(c);
  if (!box_id) {
    return false;
  }
  if (inst.following_card_target.kind === "box" && inst.following_card_target.box_id === box_id) {
    return false;
  }
  inst.following_card_target = { kind: "box", box_id };
  remember_the_calls_shown_for_the_poll(inst);
  return true;
}

function mark_box_overflow(article: Dom): void {
  const clip = article.querySelector?.(".moments-clip");
  if (!clip) {
    if (article.classList) {
      article.classList.remove("is-overflowing");
    }
    return;
  }
  const scroll_height = Number(clip.scrollHeight ?? 0);
  const client_height = Number(clip.clientHeight ?? 0);
  const overflows = scroll_height > client_height + 1;
  if (article.classList) {
    if (overflows) {
      article.classList.add("is-overflowing");
    } else {
      article.classList.remove("is-overflowing");
    }
  }
}

/** One box's overflow hint state for a machine check without a browser. */
export function mark_box_overflow_for_a_machine_check(article: {
  classList?: { add: (name: string) => void; remove: (name: string) => void };
  querySelector?: (selector: string) => { scrollHeight?: number; clientHeight?: number } | null;
}): void {
  mark_box_overflow(article);
}

function mark_boxes_whose_moments_overflow(inst: MapInstance): void {
  if (typeof inst.world.querySelectorAll !== "function") {
    return;
  }
  for (const article of inst.world.querySelectorAll(".map-box")) {
    mark_box_overflow(article);
  }
}

function arrow_classes_for(
  edge: { to_box_id: string; whether_crossing: boolean },
  to_state: BoxState | undefined,
  to_box: RunMapBox | undefined,
  c: MapPaintContents,
  focus: string | null,
): { classes: string; marker: "head" | "head_big" } {
  const classes = ["arrow"];
  if (edge.whether_crossing) {
    classes.push("is-crossing");
  }
  if (to_state === "not-yet") {
    classes.push("is-not-yet");
  }
  const lit = c.whether_live ? Boolean(to_box && to_box.live_state !== null) : edge.to_box_id === focus;
  if (lit) {
    classes.push("is-lit");
  }
  return { classes: classes.join(" "), marker: edge.whether_crossing || lit ? "head_big" : "head" };
}

/**
 * Walking one step changes only what the step changes: the box faces and classes whose state,
 * focus or visible moments differ, the arrows, the output node and the cards. Every other box
 * stays the same element; the whole map is never parsed and diffed again for a step.
 */
function update_walk_step_in_dom(
  inst: MapInstance,
  old_contents: MapPaintContents,
  new_contents: MapPaintContents,
): void {
  const c = new_contents;
  const old_focus = focus_box_id(old_contents);
  const new_focus = focus_box_id(c);
  const pinned_box = inst.pinned?.kind === "box" ? inst.pinned.box_id : null;
  const old_states = new Map<string, BoxState>();
  for (const box of old_contents.layout.boxes) {
    old_states.set(box.box_id, box_state(box, old_contents));
  }
  const new_states = new Map<string, BoxState>();
  for (const box of c.layout.boxes) {
    new_states.set(box.box_id, box_state(box, c));
  }
  for (const box of c.layout.boxes) {
    const element = inst.world.querySelector(`[data-box-id="${css_escape(box.box_id)}"]`);
    if (!element) {
      continue;
    }
    const old_state = old_states.get(box.box_id) ?? "done";
    const new_state = new_states.get(box.box_id) ?? "done";
    const old_focus_here = old_focus === box.box_id;
    const new_focus_here = new_focus === box.box_id;
    const moments_become_visible = box.moments.some(
      (line) =>
        line.shown_from_step_index !== null &&
        (line.shown_from_step_index > old_contents.step_index) !==
          (line.shown_from_step_index > c.step_index),
    );
    const face_changed =
      old_state !== new_state ||
      old_focus_here !== new_focus_here ||
      moments_become_visible ||
      old_contents.whether_at_rest !== c.whether_at_rest ||
      old_contents.whether_live !== c.whether_live;
    const had_overflowing =
      element.classList?.contains?.("is-overflowing") === true ||
      String(element.className ?? "").split(/\s+/).includes("is-overflowing");
    const classes = box_classes_for(box, c, new_state, new_focus_here, pinned_box);
    if (had_overflowing && !face_changed) {
      classes.push("is-overflowing");
    }
    element.className = classes.join(" ");
    if (face_changed) {
      const face = element.querySelector(".box-face");
      if (face) {
        face.innerHTML = box_face_html(box, c, new_state, new_focus_here);
      }
      mark_box_overflow(element);
    }
  }
  for (const edge of c.layout.edges) {
    const element = inst.world.querySelector(`[data-key="edge-${css_escape(edge.to_box_id)}"]`);
    if (!element) {
      continue;
    }
    const to_state = new_states.get(edge.to_box_id);
    const to_box = c.layout.boxes.find((box) => box.box_id === edge.to_box_id);
    const arrow = arrow_classes_for(edge, to_state, to_box, c, new_focus);
    element.setAttribute("class", arrow.classes);
    element.setAttribute("marker-end", `url(#${inst.name}-${arrow.marker})`);
  }
  const old_output_done = output_done_at(old_contents);
  const new_output_done = output_done_at(c);
  if (old_output_done !== new_output_done) {
    const output_edge = inst.world.querySelector('[data-key="edge-output"]');
    if (output_edge) {
      output_edge.setAttribute("class", `arrow is-io${new_output_done ? "" : " is-not-yet"}`);
      output_edge.setAttribute("marker-end", `url(#${inst.name}-head_big)`);
    }
    const output_node = inst.world.querySelector('[data-key="io-output"]');
    if (output_node) {
      const differs = c.compare_io?.output.whether_differs ? " io-differs" : "";
      output_node.className = `io-node is-output${new_output_done ? "" : " is-not-yet"}${differs}`;
      const peek = output_node.querySelector(".io-node-peek");
      if (peek) {
        const io = c.layout.input_and_output;
        const words = new_output_done
          ? io?.output_peek_text ?? ""
          : c.whether_live
            ? "nothing yet: call 1 has not come out"
            : "not yet, at this step";
        peek.textContent = text_with_its_marks_drawn(words, io?.program ?? "");
      }
    }
  }
}

/** One map per place it is shown: "run" for the run page, "compare" for the compare tab. */
export function paint_map_into_host(
  name: string,
  host: MinimalElement | null,
  contents: MapPaintContents | null,
  callbacks: MapCallbacks,
): void {
  if (!host) {
    return;
  }
  if (!is_real_page_element(host)) {
    // The Vitest stand-in document has no layout engine: it gets the step words only.
    host.textContent = contents ? `${contents.layout.boxes.length} boxes` : "";
    return;
  }
  let inst = instances.get(name);
  if (!inst || inst.host !== host) {
    inst = create_instance(name, host);
    instances.set(name, inst);
  }
  inst.callbacks = callbacks;
  active_instance_name = name;
  if (!contents) {
    inst.contents = null;
    inst.world.innerHTML = "";
    inst.pinned = null;
    inst.following_card_target = null;
    remember_the_calls_shown_for_the_poll(inst);
    inst.pinned_card.hidden = true;
    inst.following_card.hidden = true;
    inst.compare_card.hidden = true;
    set_class_flag(inst.viewport, "has-pinned-card", false);
    hide_hover_now(inst);
    draw_minimap(inst);
    return;
  }
  const previous = inst.contents;
  const is_new = !previous || previous.identity !== contents.identity;
  const was_live = previous?.whether_live ?? false;
  const same_layout_object =
    previous !== null &&
    previous.layout === contents.layout &&
    previous.identity === contents.identity &&
    previous.whether_live === contents.whether_live &&
    previous.compare_boxes === contents.compare_boxes &&
    previous.compare_io === contents.compare_io &&
    previous.whether_temporary_run === contents.whether_temporary_run &&
    previous.attempt_number === contents.attempt_number &&
    previous.next_attempt_number === contents.next_attempt_number &&
    previous.thing_name === contents.thing_name;
  const step_only =
    !is_new &&
    previous !== null &&
    same_layout_object &&
    (previous.step_index !== contents.step_index ||
      previous.whether_at_rest !== contents.whether_at_rest);
  if (is_new) {
    inst.pinned = null;
    inst.following_card_target = null;
    inst.pinned_minimized = false;
    inst.following_minimized = false;
    remember_the_calls_shown_for_the_poll(inst);
    inst.pinned_card.hidden = true;
    inst.following_card.hidden = true;
    inst.compare_card.hidden = true;
    set_class_flag(inst.viewport, "has-pinned-card", false);
    hide_hover_now(inst);
    inst.world.innerHTML = "";
    inst.following = true;
    inst.follow_button.hidden = true;
    inst.last_follow_box_id = null;
  }
  if (step_only && previous) {
    inst.contents = contents;
    const following_target_changed = sync_following_card_to_step(inst, contents);
    update_walk_step_in_dom(inst, previous, contents);
    repaint_cards(inst, { resetFollowing: following_target_changed });
    if (!contents.whether_live && !contents.whether_at_rest && inst.last_walk_step_index !== contents.step_index) {
      inst.following = true;
      inst.follow_button.hidden = true;
    }
    inst.last_walk_step_index = contents.step_index;
    draw_minimap(inst);
    follow_now(inst);
    return;
  }
  inst.contents = contents;
  inst.world.className = `map-world${contents.whether_live ? " is-live" : ""}`;
  const inserted = patch_whiteboard_region_in_place_from_html(inst.world, world_html(inst, contents)) as Dom[];
  if (contents.whether_live && !is_new) {
    // A box fades in over about a third of a second; its arrow and area over about half (§8.1–3).
    for (const element of inserted) {
      const list = element.classList;
      if (list && (list.contains("map-box") || list.contains("area") || list.contains("arrow"))) {
        element.style.opacity = "0";
        next_frame(() => {
          element.style.opacity = "";
        });
      }
    }
  }
  mark_boxes_whose_moments_overflow(inst);
  const step_changed =
    previous !== null &&
    (previous.step_index !== contents.step_index ||
      previous.whether_at_rest !== contents.whether_at_rest);
  const following_target_changed = step_changed ? sync_following_card_to_step(inst, contents) : false;
  repaint_cards(inst, { resetFollowing: following_target_changed });
  if (is_new) {
    if (contents.whether_live) {
      inst.scale = 1;
      inst.shift_x = 20;
      inst.shift_y = 20;
      apply_view(inst);
    } else {
      // MAP1: a finished run opens at 100 percent, step 1's box at the top left, not shrunk to fit.
      open_a_finished_run_at_step_one(inst);
      inst.following = false;
      inst.follow_button.hidden = false;
    }
  } else if (was_live && !contents.whether_live) {
    apply_view(inst); // A finished run keeps its arrangement; it is never re-centred (§7.25).
  } else {
    draw_minimap(inst);
  }
  if (!contents.whether_live && !contents.whether_at_rest && inst.last_walk_step_index !== contents.step_index) {
    inst.following = true;
    inst.follow_button.hidden = true;
  }
  inst.last_walk_step_index = contents.step_index;
  follow_now(inst);
}

/* The keyboard reaches the map that is showing (screen §6.12, §10.5, §11.19). */

function active_instance(): MapInstance | null {
  return active_instance_name ? instances.get(active_instance_name) ?? null : null;
}

export function map_keyboard_zoom(direction: "in" | "out"): void {
  const inst = active_instance();
  if (inst?.contents) {
    glide_zoom(inst, direction === "in" ? 1.3 : 1 / 1.3);
  }
}

export function map_keyboard_whole_run(): void {
  const inst = active_instance();
  if (inst?.contents) {
    hands_moved_the_map(inst);
    show_whole_run(inst, false);
  }
}

export function map_keyboard_follow(): void {
  const inst = active_instance();
  if (inst?.contents) {
    start_following(inst);
  }
}

/** Escape closes the hover card, then the pinned card (§11.19). Returns whether anything closed. */
export function map_keyboard_escape(): boolean {
  const inst = active_instance();
  if (!inst) {
    return false;
  }
  const open =
    !inst.hover_card.hidden ||
    !inst.following_card.hidden ||
    !inst.pinned_card.hidden ||
    !inst.compare_card.hidden;
  hide_hover_now(inst);
  if (inst.following_card_target) {
    close_following_card(inst);
  } else if (inst.pinned) {
    close_pinned_card(inst);
  }
  inst.compare_card.hidden = true;
  return open;
}

/** "to the end" shows the whole run (§10.5). */
export function map_show_whole_run_for(name: string): void {
  const inst = instances.get(name);
  if (inst?.contents) {
    show_whole_run(inst, false);
  }
}

export function set_active_map_name(name: string | null): void {
  active_instance_name = name;
}
