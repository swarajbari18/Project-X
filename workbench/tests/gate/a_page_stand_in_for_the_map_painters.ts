import type { MinimalDocument, MinimalElement } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  build_map_paint_contents_for_the_run_page,
  read_last_run_slices,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  paint_map_into_host,
  type MapCallbacks,
  type MapPaintContents,
} from "../../whiteboard/paint_run_map_from_layout_payload";

/**
 * A stand-in page that is a real page to the map painter, so the card it draws can be read.
 *
 * `paint_map_into_host` returns early on the Vitest stand-in document, because that document has
 * no layout engine. This stand-in carries the two things the painter asks of a real page
 * (`ownerDocument` and `getBoundingClientRect`), answers the selectors the map builds itself
 * from, and keeps every listener so one click on a box can be delivered. The markup it is given
 * is kept as text, as the stand-in document does, and the pinned card's markup is then read.
 *
 * It is the page's own painter that is read: `paint_map_into_host`, then its click path, then
 * the pinned card's HTML, which is `card_of_box_html` of the box.
 */

type Listener = (event?: { type: string; key?: string; preventDefault?: () => void }) => void;

type StandInElement = MinimalElement & {
  listeners?: Map<string, Listener[]>;
  clientWidth?: number;
  clientHeight?: number;
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
  offsetWidth?: number;
  offsetHeight?: number;
  scrollTop?: number;
};

function with_a_listener_log(element: MinimalElement): StandInElement {
  const made = element as StandInElement;
  const listeners = new Map<string, Listener[]>();
  made.listeners = listeners;
  made.addEventListener = (type: string, listener: Listener) => {
    listeners.set(type, [...(listeners.get(type) ?? []), listener]);
  };
  return made;
}

function dispatch(
  element: StandInElement,
  type: string,
  event: { type: string } & Record<string, unknown>,
): void {
  for (const listener of element.listeners?.get(type) ?? []) {
    listener(event);
  }
}

/** One box of the map as a click reaches it: the world's click listener asks it by selector. */
function a_box_anchor(box_id: string): {
  dataset: { boxId: string };
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
} {
  return {
    dataset: { boxId: box_id },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 60 }),
  };
}

/** The words of the page's HTML, as the person reads them: tags out, the escaped letters back. */
export function words_of_the_pages_html(html: string): string {
  return html
    .replace(/<[^>]*>/g, "\n")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * The HTML the page's own map painter writes for the pinned card of every box, after the last
 * poll was applied, one entry per box. It is read from the painter, never from the layout's blocks.
 */
export function card_html_the_page_paints_for_every_box(): Array<{ box_id: string; card_html: string }> {
  const slices = read_last_run_slices();
  if (!slices.strip || !slices.map) {
    return [];
  }
  const box_ids = slices.map.layout.boxes.map((box) => box.box_id);
  if (box_ids.length === 0) {
    return [];
  }
  const stand_in_document = create_minimal_whiteboard_document() as MinimalDocument;

  const viewport = with_a_listener_log(stand_in_document.createElement("div"));
  viewport.clientWidth = 800;
  viewport.clientHeight = 600;
  viewport.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
  const world = with_a_listener_log(stand_in_document.createElement("div"));
  const minimap = with_a_listener_log(stand_in_document.createElement("svg"));
  const follow_button = with_a_listener_log(stand_in_document.createElement("button"));
  const hover_card = with_a_listener_log(stand_in_document.createElement("aside"));
  hover_card.offsetWidth = 300;
  hover_card.offsetHeight = 200;
  const pinned_card = with_a_listener_log(stand_in_document.createElement("aside"));
  const following_card = with_a_listener_log(stand_in_document.createElement("aside"));
  const compare_card = with_a_listener_log(stand_in_document.createElement("aside"));
  const zoom_readout = with_a_listener_log(stand_in_document.createElement("span"));
  const zoom_level = with_a_listener_log(stand_in_document.createElement("span"));

  const by_selector = new Map<string, StandInElement>([
    ["[data-map-viewport]", viewport],
    ["[data-map-world]", world],
    [".minimap", minimap],
    [".follow-button", follow_button],
    [".hover-card", hover_card],
    [".pinned-card", pinned_card],
    [".following-card", following_card],
    [".compare-card", compare_card],
    ["[data-zoom-readout]", zoom_readout],
    ["[data-zoom-level]", zoom_level],
  ]);
  const host = stand_in_document.createElement("div") as StandInElement & {
    ownerDocument?: object;
  };
  host.ownerDocument = {};
  host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
  host.querySelector = (selector: string) => by_selector.get(selector) ?? null;

  paint_map_into_host(
    "card-check",
    host,
    build_map_paint_contents_for_the_run_page(slices.strip, slices.map),
    {},
  );
  const card_htmls: Array<{ box_id: string; card_html: string }> = [];
  for (const box_id of box_ids) {
    dispatch(world, "click", {
      type: "click",
      target: { closest: (selector: string) => (selector.includes(".map-box") ? a_box_anchor(box_id) : null) },
    });
    card_htmls.push({
      box_id,
      card_html: following_card.innerHTML || pinned_card.innerHTML,
    });
  }
  return card_htmls;
}


/** A stand-in page a test can click on: boxes, nodes and the card buttons, with listeners kept. */
export function create_a_map_painter_stand_in_document(): {
  document: MinimalDocument;
  host: MinimalElement;
  world: MinimalElement;
  paint: (contents: MapPaintContents | null, callbacks?: MapCallbacks) => void;
  clickBox: (box_id: string) => void;
  clickIoNode: (which: "input" | "output") => void;
  clickMapAct: (act: string, data?: Record<string, string>) => void;
  dispatchOnViewport: (type: string, event: Record<string, unknown>) => void;
  cards: {
    hover: StandInElement;
    pinned: StandInElement;
    following: StandInElement;
    compare: StandInElement;
  };
  viewport: StandInElement;
  followButton: StandInElement;
  zoomReadout: StandInElement;
  minimap: MinimalElement;
} {
  const doc = create_minimal_whiteboard_document();
  const viewport = with_a_listener_log(doc.createElement("div"));
  viewport.clientWidth = 1400;
  viewport.clientHeight = 800;
  viewport.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1400, height: 800 });
  const world = with_a_listener_log(doc.createElement("div"));
  world.querySelectorAll = () => [];
  const minimap = with_a_listener_log(doc.createElement("svg"));
  const followButton = with_a_listener_log(doc.createElement("button"));
  const hover = with_a_listener_log(doc.createElement("aside"));
  hover.offsetWidth = 300;
  hover.offsetHeight = 200;
  const pinned = with_a_listener_log(doc.createElement("aside"));
  pinned.scrollTop = 0;
  const following = with_a_listener_log(doc.createElement("aside"));
  following.scrollTop = 0;
  const compare = with_a_listener_log(doc.createElement("aside"));
  const zoomReadout = with_a_listener_log(doc.createElement("span"));
  const zoomLevel = with_a_listener_log(doc.createElement("span"));
  const by_selector = new Map<string, StandInElement>([
    ["[data-map-viewport]", viewport],
    ["[data-map-world]", world],
    [".minimap", minimap],
    [".follow-button", followButton],
    [".hover-card", hover],
    [".pinned-card", pinned],
    [".following-card", following],
    [".compare-card", compare],
    ["[data-zoom-readout]", zoomReadout],
    ["[data-zoom-level]", zoomLevel],
  ]);
  const host = doc.createElement("div") as StandInElement & { ownerDocument?: object };
  host.ownerDocument = {};
  host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1400, height: 800 });
  host.querySelector = (selector: string) => by_selector.get(selector) ?? null;
  const paint = (contents: MapPaintContents | null, callbacks: MapCallbacks = {}) =>
    paint_map_into_host("run", host as MinimalElement, contents, callbacks);
  return {
    document: doc,
    host: host as MinimalElement,
    world: world as MinimalElement,
    paint,
    clickBox: (box_id: string) =>
      dispatch(world, "click", {
        type: "click",
        target: {
          closest: (selector: string) =>
            selector.includes(".map-box") ? a_box_anchor(box_id) : null,
        },
      }),
    clickIoNode: (which: "input" | "output") =>
      dispatch(world, "click", {
        type: "click",
        target: {
          dataset: { ioNode: which },
          closest: (selector: string) =>
            selector.includes(".io-node")
              ? { dataset: { ioNode: which } }
              : null,
        },
      }),
    clickMapAct: (act: string, data: Record<string, string> = {}) =>
      dispatch(viewport, "click", {
        type: "click",
        target: {
          closest: (selector: string) =>
            selector.includes("[data-map-act]")
              ? { dataset: { mapAct: act, ...data }, closest: () => null }
              : null,
        },
      }),
    dispatchOnViewport: (type: string, event: Record<string, unknown>) => {
      dispatch(viewport, type, { type, ...event });
    },
    cards: { hover, pinned, following, compare },
    viewport,
    followButton,
    zoomReadout,
    minimap,
  };
}
