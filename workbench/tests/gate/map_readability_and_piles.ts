import { make_the_whiteboard_layout_css } from "../../whiteboard/whiteboard_static_shell_bytes";
import { escape_html } from "../../whiteboard/patch_whiteboard_region_in_place_from_html";
import { LIST_OF_MOMENT_KINDS } from "../../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import {
  build_run_map_layout_from_recorded_run,
  read_recorded_run_from_dev_log_lines,
  RUN_MAP_GEOMETRY,
  type CallTreeLayoutModel,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import {
  box_face_html_for_a_machine_check,
  follow_view_of_a_finished_run,
  opening_view_of_a_finished_run,
  scale_of_the_small_whole_run_picture,
  type MapPaintContents,
} from "../../whiteboard/paint_run_map_from_layout_payload";

function line(over: Partial<DevLogLineForLayout> & { call: string; moment: string; display_line_number: number }): DevLogLineForLayout {
  return { called_by: "0", position: "0", data: {}, ...over };
}

/** A wide finished run: one caller with four children in a row. */
export function lines_of_a_wide_finished_run(): DevLogLineForLayout[] {
  const lines: DevLogLineForLayout[] = [line({ call: "1", moment: "function_went_in", display_line_number: 1, data: { name: "root_call" } })];
  let display = 2;
  for (let i = 0; i < 4; i += 1) {
    lines.push(line({ call: String(i + 2), called_by: "1", position: String(i + 1), moment: "function_went_in", display_line_number: display, data: { name: `child_${i}` } }));
    display += 1;
    lines.push(line({ call: String(i + 2), called_by: "1", position: String(i + 1), moment: "function_came_out", display_line_number: display }));
    display += 1;
  }
  lines.push(line({ call: "1", moment: "function_came_out", display_line_number: display }));
  return lines;
}

export function layout_of_a_wide_finished_run(): CallTreeLayoutModel {
  const run = read_recorded_run_from_dev_log_lines(lines_of_a_wide_finished_run());
  return build_run_map_layout_from_recorded_run(run, { whether_live: false });
}

export function assert_the_run_opens_at_one_hundred_percent_on_step_one(
  layout: CallTreeLayoutModel,
  view: { scale: number; shift_x: number; shift_y: number } = opening_view_of_a_finished_run(layout),
): void {
  if (view.scale !== 1) {
    throw new Error(`A finished run must open at scale 1 (100%); got ${view.scale}.`);
  }
  const firstBoxId = layout.steps[0]?.box_id;
  const firstBox = layout.boxes.find((box) => box.box_id === firstBoxId);
  if (!firstBox) {
    throw new Error("The first step has no box.");
  }
  if (firstBox.x * view.scale + view.shift_x !== 20 || firstBox.y * view.scale + view.shift_y !== 20) {
    throw new Error("Step 1's box must be at the top left of the visible map.");
  }
}

export function assert_follow_goes_to_step_one_at_one_hundred_percent(
  layout: CallTreeLayoutModel,
  view: { scale: number; box_id: string | undefined } = follow_view_of_a_finished_run(layout),
): void {
  if (view.scale !== 1) {
    throw new Error(`Follow must go to 100 percent zoom; got ${view.scale}.`);
  }
  if (view.box_id !== layout.steps[0]?.box_id) {
    throw new Error(`Follow must go to step 1's box; got ${view.box_id}.`);
  }
}

export function assert_the_small_picture_is_wider_than_the_10_1_one(
  worldWidth: number,
  worldHeight: number,
  options: { whether_to_keep_the_10_1_width?: boolean } = {},
): void {
  const now = scale_of_the_small_whole_run_picture(worldWidth, worldHeight, options);
  const before = scale_of_the_small_whole_run_picture(worldWidth, worldHeight, {
    whether_to_keep_the_10_1_width: true,
  });
  if (!(now > before)) {
    throw new Error(`The small whole-run picture must be wider than the 10.1 one; got ${now} against ${before}.`);
  }
  if (now * worldWidth > 420.0001 || now * worldHeight > 150.0001) {
    throw new Error("The small whole-run picture must fit at most 420 by 150 pixels.");
  }
}

export function assert_every_box_has_the_fixed_geometry(layout: CallTreeLayoutModel): void {
  if (RUN_MAP_GEOMETRY.column_width !== 300 || RUN_MAP_GEOMETRY.box_height !== 144 || RUN_MAP_GEOMETRY.row_step !== 182) {
    throw new Error(
      `Boxes must be 300 wide, 144 high, 182 apart; got ${RUN_MAP_GEOMETRY.column_width}, ${RUN_MAP_GEOMETRY.box_height}, ${RUN_MAP_GEOMETRY.row_step}.`,
    );
  }
  for (const box of layout.boxes) {
    if (box.width !== RUN_MAP_GEOMETRY.column_width || box.height !== RUN_MAP_GEOMETRY.box_height) {
      throw new Error(`Every box must have the same width and height; got ${box.width} by ${box.height}.`);
    }
  }
}

/** A function name of about 150 characters, far more than two lines of a 300-wide box can hold. */
export const a_function_name_long_enough_for_three_lines = `a_watched_function_named_${"at_three_lines_of_the_box_".repeat(4)}end`;

/** A run whose one function name is long enough to need three lines in a 300 by 144 box. */
export function lines_of_a_run_with_a_three_line_name(): DevLogLineForLayout[] {
  return [
    line({
      call: "1",
      moment: "function_went_in",
      display_line_number: 1,
      data: { name: a_function_name_long_enough_for_three_lines },
    }),
    line({ call: "1", moment: "function_came_out", display_line_number: 2 }),
  ];
}

export function layout_of_a_run_with_a_three_line_name(): CallTreeLayoutModel {
  return build_run_map_layout_from_recorded_run(
    read_recorded_run_from_dev_log_lines(lines_of_a_run_with_a_three_line_name()),
    { whether_live: false },
  );
}

/* ---------- reading the real stylesheet, so a box is measured and not only held against a constant ---------- */

type OneRuleOfTheStylesheet = { selector: string; declarations: string };

/** Every rule of the stylesheet, in order, with its selector and its declarations (comments dropped). */
function rules_of_the_stylesheet(cssText: string): OneRuleOfTheStylesheet[] {
  const withoutComments = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1]!.trim(),
    declarations: match[2]!,
  }));
}

/** The declarations of every rule whose selector list holds exactly this selector, in order. */
function declarations_of(selector: string, cssText: string): string {
  return rules_of_the_stylesheet(cssText)
    .filter((rule) => rule.selector.split(",").some((part) => part.trim() === selector))
    .map((rule) => rule.declarations)
    .join(";");
}

/** Every rule whose selector names this class, in order: a later rule can undo an earlier one. */
function rules_that_name(className: string, cssText: string): OneRuleOfTheStylesheet[] {
  return rules_of_the_stylesheet(cssText).filter((rule) =>
    rule.selector.split(",").some((part) => part.includes(className)),
  );
}

function one_declaration(declarations: string, property: string): string | undefined {
  const values = new Map<string, string>();
  for (const part of declarations.split(";")) {
    const colon = part.indexOf(":");
    if (colon !== -1) {
      values.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
    }
  }
  return values.get(property);
}

function pixels_of(text: string | undefined, what: string): number {
  const trimmed = text?.trim() ?? "";
  if (trimmed === "0") {
    // Zero is the one length CSS writes without a unit.
    return 0;
  }
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(trimmed);
  if (!match) {
    throw new Error(`The stylesheet must give ${what} as a pixel length; got ${JSON.stringify(text)}.`);
  }
  return Number(match[1]);
}

/** The top and bottom of a box shorthand (padding or margin), in pixels. */
function top_and_bottom_of(shorthand: string | undefined, what: string): { top: number; bottom: number } {
  if (!shorthand) {
    return { top: 0, bottom: 0 };
  }
  const sides = shorthand.split(/\s+/).map((side) => pixels_of(side, what));
  // 1 value: every side; 2: top and bottom then the sides; 3: top, sides, bottom; 4: top right bottom left.
  const top = sides[0]!;
  const bottom = sides.length === 1 || sides.length === 2 ? top : sides[2]!;
  return { top, bottom };
}

function border_width_of(declarations: string): number {
  const width = one_declaration(declarations, "border-width") ?? one_declaration(declarations, "border");
  return width === undefined ? 0 : pixels_of(width.split(/\s+/)[0], "a border width");
}

function font_size_of(declarations: string, inherited: number): number {
  const size = one_declaration(declarations, "font-size");
  return size === undefined ? inherited : pixels_of(size, "a font size");
}

function line_height_of(declarations: string, fontSize: number, inheritedMultiplier: number): number {
  const height = one_declaration(declarations, "line-height");
  if (height === undefined) {
    return fontSize * inheritedMultiplier;
  }
  if (height.endsWith("px")) {
    return pixels_of(height, "a line height");
  }
  // A bare line height is a multiple of the element's own font size.
  return fontSize * Number(height);
}

/**
 * Tall enough for a name on three lines, measured from the real stylesheet and the drawn box:
 * after the box's border and padding, the title's line and three lines of the name, with the
 * name's margins, must fit. The line heights are the stylesheet's own numbers: a bare line
 * height multiplies the element's font size, and a missing one inherits the page's.
 *
 * What this cannot measure: the Workers Vitest pool has no browser and no layout engine, so how
 * many lines the browser really breaks the name into, and where the last line ends, is not
 * computed here. That is the eye check on the whiteboard.
 */
export function assert_the_box_is_tall_enough_for_three_lines_of_name(
  layout: CallTreeLayoutModel,
  cssText: string = make_the_whiteboard_layout_css(),
): void {
  const box = layout.boxes[0];
  if (!box) {
    throw new Error("The run has no box.");
  }
  const pageRule = declarations_of("body", cssText);
  const pageFontSize = font_size_of(pageRule, 16);
  const pageLineHeight = Number(one_declaration(pageRule, "line-height") ?? "1.2");
  const boxRule = declarations_of(".call-box", cssText);
  const titleRule = declarations_of(".call-title", cssText);
  const nameRule = declarations_of(".function-name", cssText);
  const border = border_width_of(boxRule);
  const boxPadding = top_and_bottom_of(one_declaration(boxRule, "padding"), "the box's padding");
  const nameMargins = top_and_bottom_of(one_declaration(nameRule, "margin"), "the name's margin");
  const titleLine = line_height_of(titleRule, font_size_of(titleRule, pageFontSize), pageLineHeight);
  const nameLine = line_height_of(nameRule, font_size_of(nameRule, pageFontSize), pageLineHeight);
  const insideTheBox = box.height - 2 * border - boxPadding.top - boxPadding.bottom;
  const threeLinesNeed = titleLine + nameMargins.top + 3 * nameLine + nameMargins.bottom;
  if (insideTheBox < threeLinesNeed) {
    throw new Error(
      `A box must be tall enough for a name on three lines: ${box.height}px leaves ${insideTheBox}px inside its border and padding, but the title line and three name lines need ${threeLinesNeed}px.`,
    );
  }
}

/**
 * The name wraps and is never cut off (§7.4): the name's own rules let it wrap anywhere, and no
 * rule that styles the name or the boxes that hold it hides its overflow, cuts it with an
 * ellipsis or forbids it to wrap. Every rule is read, not only the first, because a later rule
 * overrides an earlier one.
 */
export function assert_the_name_rule_wraps_and_no_rule_cuts_it(
  cssText: string = make_the_whiteboard_layout_css(),
): void {
  const wrapping = /\boverflow-wrap:\s*anywhere|\bword-break:\s*break-all/;
  const cutting = /\btext-overflow\s*:|\bwhite-space:\s*nowrap|\boverflow(?:-[xy])?\s*:\s*hidden/;
  const nameRules = rules_that_name(".function-name", cssText);
  if (nameRules.length === 0) {
    throw new Error("The stylesheet must have a .function-name rule.");
  }
  const everyNameDeclaration = nameRules.map((rule) => rule.declarations).join(";");
  if (!wrapping.test(everyNameDeclaration)) {
    throw new Error(
      `A function name must wrap: .function-name needs overflow-wrap: anywhere; got ${everyNameDeclaration.trim()}.`,
    );
  }
  for (const className of [".function-name", ".call-box", ".box-face", ".map-box"]) {
    for (const rule of rules_that_name(className, cssText)) {
      const cut = cutting.exec(rule.declarations);
      if (cut) {
        throw new Error(`A function name must never be cut off; ${rule.selector} sets ${cut[0]}.`);
      }
    }
  }
}

/**
 * The drawn box itself holds the whole name, uncut, in exactly one function-name paragraph
 * (§7.4). Only a browser can say how the lines fall (see the height check above).
 */
export function assert_the_three_line_name_is_drawn_whole(layout: CallTreeLayoutModel): void {
  const box = layout.boxes[0];
  if (!box) {
    throw new Error("The run has no box.");
  }
  if (box.function_name !== a_function_name_long_enough_for_three_lines) {
    throw new Error(`The box must draw the run's own function name; got ${JSON.stringify(box.function_name)}.`);
  }
  const contents: MapPaintContents = {
    identity: "map3-row",
    layout,
    whether_live: false,
    step_index: 0,
    whether_at_rest: false,
    compare_boxes: null,
    compare_io: null,
    attempt_number: 1,
    thing_name: "the three-line name",
    next_attempt_number: 2,
  };
  const html = box_face_html_for_a_machine_check(box, contents);
  const nameParagraphs = [...html.matchAll(/<p class="function-name">([^<]*)<\/p>/g)];
  if (nameParagraphs.length !== 1) {
    throw new Error(
      `The drawn box must hold exactly one function-name paragraph; got ${nameParagraphs.length}: ${html.slice(0, 240)}`,
    );
  }
  const drawn = nameParagraphs[0]![1]!;
  const expected = escape_html(box.function_name);
  if (drawn !== expected) {
    throw new Error(
      `The drawn box must hold the whole function name, uncut; drawn ${JSON.stringify(drawn.slice(0, 160))} against ${JSON.stringify(expected.slice(0, 160))}.`,
    );
  }
}

/** The real stylesheet with the function name's font size made too big for its box: the height check's broken version. */
function css_with_the_name_too_big_for_its_box(): string {
  const cssText = make_the_whiteboard_layout_css();
  const nameRule = /\.function-name\s*\{[^}]*\}/.exec(cssText);
  if (!nameRule) {
    throw new Error("The stylesheet must have a .function-name rule, or the broken version cannot be made.");
  }
  const tooBig = nameRule[0].replace("font-size: 12.5px;", "font-size: 40px;");
  if (tooBig === nameRule[0]) {
    throw new Error("The .function-name rule must set font-size: 12.5px, or the broken version cannot be made.");
  }
  return cssText.slice(0, nameRule.index) + tooBig + cssText.slice(nameRule.index + nameRule[0].length);
}

/**
 * MAP3, run on the product: every box has the same fixed geometry, the box is tall enough for a
 * name on three lines measured from the real stylesheet, the name wraps and no rule cuts it, and
 * the drawn box holds the whole name. The options are broken versions, each alone: the old
 * cutting rule, boxes that grow for their own names, and a name too big for its box.
 */
export function assert_map3_holds(
  options: {
    whether_a_long_name_is_cut?: boolean;
    whether_a_box_grows_for_its_name?: boolean;
    whether_the_name_is_too_big_for_the_box?: boolean;
  } = {},
): void {
  const layout = build_run_map_layout_from_recorded_run(
    read_recorded_run_from_dev_log_lines(lines_of_a_run_with_a_three_line_name()),
    { whether_live: false, whether_a_box_grows_for_its_name: options.whether_a_box_grows_for_its_name },
  );
  assert_every_box_has_the_fixed_geometry(layout);
  const cssText = options.whether_the_name_is_too_big_for_the_box
    ? css_with_the_name_too_big_for_its_box()
    : make_the_whiteboard_layout_css({ whether_a_long_name_is_cut: options.whether_a_long_name_is_cut });
  assert_the_name_rule_wraps_and_no_rule_cuts_it(cssText);
  assert_the_box_is_tall_enough_for_three_lines_of_name(layout, cssText);
  assert_the_three_line_name_is_drawn_whole(layout);
}

/** One call that was given a value and answered with one: its box shows both (§7.5). */
export function lines_of_a_call_with_values(): DevLogLineForLayout[] {
  return [
    line({ call: "1", moment: "function_went_in", display_line_number: 1, data: { given: 'flower "rose"', on: "Garden #1{}" } }),
    line({ call: "1", moment: "function_came_out", display_line_number: 2, data: { answer: '"rose"', on: "Garden #1{}" } }),
  ];
}

export function layout_of_a_call_with_values(): CallTreeLayoutModel {
  return build_run_map_layout_from_recorded_run(
    read_recorded_run_from_dev_log_lines(lines_of_a_call_with_values()),
    { whether_live: false },
  );
}

/**
 * The box and its card show what the call was given and what it answered, drawn from the stored
 * lines: a "went in" line holding the given values and a "came out" ending holding the answer.
 */
export function assert_the_box_shows_what_went_in_and_came_out(layout: CallTreeLayoutModel): void {
  const box = layout.boxes[0];
  if (!box) {
    throw new Error("The run has no box.");
  }
  const wentIn = box.moments.find((moment) => moment.label === "went in");
  if (!wentIn || !wentIn.text.includes('flower "rose"')) {
    throw new Error(`The box must show what the call was given; got ${JSON.stringify(box.moments)}.`);
  }
  if (box.ending?.kind !== "came_out" || !box.ending.text.includes('"rose"')) {
    throw new Error(`The box must show what the call answered; got ${JSON.stringify(box.ending)}.`);
  }
  const headings = box.card_blocks.map((block) => block.heading);
  if (!headings.includes("went in") || !headings.includes("came out")) {
    throw new Error(`The card must hold the went-in and came-out blocks; got ${headings.join(", ")}.`);
  }
}

/** One line of each kind of the list, to see which depths draw it. */
export function one_line_of_each_listed_kind(): Array<{ moment_kind: string; least_view_depth_that_draws_it: string; line: DevLogLineForLayout }> {
  return LIST_OF_MOMENT_KINDS.map((entry, index) => ({
    moment_kind: entry.moment_kind,
    least_view_depth_that_draws_it: entry.least_view_depth_that_draws_it,
    line: line({ call: String(index + 1), moment: entry.moment_kind, display_line_number: index + 1 }),
  }));
}
export function lines_of_one_caller_calling_one_function_twice(): DevLogLineForLayout[] {
  return [
    line({ call: "1", moment: "function_went_in", display_line_number: 1, data: { name: "caller" } }),
    line({ call: "2", called_by: "1", position: "1", moment: "function_went_in", display_line_number: 2, data: { name: "twice_called" } }),
    line({ call: "2", called_by: "1", position: "1", moment: "function_came_out", display_line_number: 3 }),
    line({ call: "3", called_by: "1", position: "2", moment: "function_went_in", display_line_number: 4, data: { name: "twice_called" } }),
    line({ call: "3", called_by: "1", position: "2", moment: "function_came_out", display_line_number: 5 }),
    line({ call: "1", moment: "function_came_out", display_line_number: 6 }),
  ];
}

export function assert_two_calls_to_one_function_are_one_pile(layout: CallTreeLayoutModel): void {
  const piles = layout.boxes.filter((box) => box.whether_pile);
  if (piles.length !== 1 || piles[0]!.pile_size !== 2) {
    throw new Error(
      `Two calls of one function by one caller must be one pile of 2; got ${piles.length} pile(s) of ${piles.map((box) => box.pile_size).join(", ")}.`,
    );
  }
}

