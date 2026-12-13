import type { CompareFlipScreenSlice } from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";
import { paint_map_into_host } from "./paint_run_map_from_layout_payload";

/**
 * Compare tab (screen §5; try_14 mode 3, "one map you flip"): the key line, then one map where the
 * run page's map would be. Space shows the next selected attempt; 1–9 show one directly. Flipping
 * changes only what boxes and nodes show; the map keeps its place and zoom (§5.4). The program
 * matched the calls and decided every mark; the page shows the attempt flipped to.
 */

let last_slice: CompareFlipScreenSlice | null = null;

/** Space: the next attempt, in the order selected, then the first again; 1–9: that attempt (§5.4). */
export function flip_compare_attempt(how: "next" | number): void {
  const s = get_whiteboard_client_session();
  const count = last_slice?.list_of_recording_keys_in_flip_order.length ?? 0;
  if (count === 0) {
    return;
  }
  s.compare_flip_index = how === "next" ? (s.compare_flip_index + 1) % count : Math.min(Math.max(0, how), count - 1);
}

function key_line_html(slice: CompareFlipScreenSlice, index: number): string {
  const number = slice.attempt_numbers_in_flip_order[index] ?? 0;
  return `<span>Each attempt is compared with the first one you selected.</span>
    <span class="key-item"><span class="key-swatch swatch-differs"></span> the data differs</span>
    <span class="key-item"><span class="key-swatch swatch-only-here"></span> called only in this attempt</span>
    <span class="key-item"><span class="key-swatch swatch-ghost"></span> not called in this attempt</span>
    <span class="flip-says"><span class="flip-now">showing attempt ${number} · press Space to flip</span></span>`;
}

const lines_html = (lines: ReadonlyArray<{ text: string; whether_differs: boolean }>) =>
  lines.map((line) => `<pre class="${line.whether_differs ? "line-differs" : ""}">${escape_html(line.text)}</pre>`).join("");

/**
 * The card for one box, or for the input or the output ("io:input", "io:output"): every selected
 * attempt side by side, in the order selected, one column each. Each line carries the mark the
 * program gave it (§5.6); the page decides no mark.
 */
function compare_card_html(slice: CompareFlipScreenSlice, box_id: string): string {
  const columns_html = (columns: string[]) =>
    `<div class="card-two" style="grid-template-columns: repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))">${columns.join("")}</div>`;
  const heading = (index: number) => `<p class="mini-heading">attempt ${slice.attempt_numbers_in_flip_order[index] ?? 0}</p>`;
  if (box_id === "io:input" || box_id === "io:output") {
    const which = box_id === "io:input" ? "input" : "output";
    const columns = slice.attempts.map((attempt, index) => {
      const side = attempt[which];
      return `<div>${heading(index)}${side.lines.length === 0 ? "<pre></pre>" : lines_html(side.lines)}</div>`;
    });
    const title = which === "input" ? "Input at start · what call 1 was given" : "Output at end · what call 1 gave back";
    return `<p class="card-name">${escape_html(title)}</p>${columns_html(columns)}`;
  }
  const columns = slice.attempts.map((attempt, index) => {
    const here = attempt.boxes_by_shared_box_id[box_id];
    let body: string;
    if (!here || !here.present) {
      body = `<p class="state-text">not called in this attempt</p>`;
    } else if (here.card_blocks.length === 0) {
      body = `<p class="state-text">call ${escape_html(here.number_label)}${here.pile_words ? ` · ${escape_html(here.pile_words)}` : ""}</p>`;
    } else {
      body = here.card_blocks
        .map((block) => `<p class="mini-heading">${escape_html(block.heading)}</p>${lines_html(block.lines)}`)
        .join("");
    }
    return `<div>${heading(index)}${body}</div>`;
  });
  const box = slice.shared_layout?.boxes.find((b) => b.box_id === box_id);
  return `<p class="card-name">${escape_html(box?.card_full_name ?? "")}</p>${columns_html(columns)}`;
}

export function render_compare_flip_from_tick_payload(doc: MinimalDocument, slice: CompareFlipScreenSlice | null): void {
  if (slice) {
    last_slice = slice;
  }
  const mount = doc.getElementById("whiteboard-compare");
  if (!mount) {
    return;
  }
  const s = get_whiteboard_client_session();
  if (s.which_screen_is_visible !== "compare_tab" || !last_slice) {
    return;
  }
  const current = last_slice;
  const count = current.list_of_recording_keys_in_flip_order.length;
  const index = Math.min(s.compare_flip_index, Math.max(0, count - 1));
  const key_line = (mount as unknown as { querySelector(sel: string): unknown }).querySelector?.("[data-compare-key]");
  if (!key_line) {
    mount.innerHTML = `<div class="compare-key" data-compare-key></div><div class="middle" data-compare-map></div>`;
  }
  const real = mount as unknown as { querySelector(sel: string): never };
  const key_mount = real.querySelector?.("[data-compare-key]");
  if (key_mount) {
    patch_whiteboard_region_in_place_from_html(key_mount, key_line_html(current, index));
  }
  const flipped_key = current.list_of_recording_keys_in_flip_order[index] ?? "";
  const layout = current.shared_layout ?? current.own_layout_by_recording_key?.[flipped_key] ?? null;
  const contents = layout
    ? {
        identity: current.shared_layout
          ? `compare:${current.list_of_recording_keys_in_flip_order.join(",")}`
          : `compare:${flipped_key}`,
        layout,
        whether_live: false,
        step_index: Math.max(0, layout.steps.length - 1),
        whether_at_rest: true,
        compare_boxes: current.shared_layout ? current.attempts[index]?.boxes_by_shared_box_id ?? null : null,
        compare_io:
          current.shared_layout && current.attempts[index]
            ? {
                input: current.attempts[index]!.input,
                output: current.attempts[index]!.output,
                input_arrow_d: current.attempts[index]!.input_arrow_d,
                output_arrow_d: current.attempts[index]!.output_arrow_d,
              }
            : null,
        attempt_number: current.attempt_numbers_in_flip_order[index] ?? 0,
        thing_name: "",
        next_attempt_number: 0,
      }
    : null;
  paint_map_into_host("compare", real.querySelector?.("[data-compare-map]") ?? null, contents, {
    compare_card_html_for_box: current.shared_layout ? (box_id) => compare_card_html(current, box_id) : undefined,
  });
}
