/**
 * Layout engine (DL11, screen §7, §3.25, §5.3): from dev log rows, the run page's map,
 * the tiny picture on a home tile, and the compare tab's shared map.
 *
 * Placement (screen §7.19–24): the first call of the run sits in the first column at the top;
 * a call sits one column right of the call that made it; the first call a caller makes sits
 * level with the caller; each later call of that caller sits below everything the earlier
 * ones drew. Order comes from `called_by` and `position`, never from arrival (DL11).
 * Geometry is the part-14 picture (try_10 map, try_11a round nodes, try_13 tiny pictures).
 *
 * Rejected: rows counted inside each caller only (children of two callers land on one spot);
 * areas grouped by part over the whole run (screen §7.17 makes a second area on re-entry);
 * an area rectangle stretched over another part's box (§7.14: behind its own part's boxes only);
 * a tiny picture made by scaling the run page's drawing down (300-pixel boxes become specks; the
 * tiny picture keeps the map's arrangement, rows by the same rule, with boxes sized for a tile, §3.25);
 * layout in the browser (WB20).
 */

import { number_after_the_last_dash_in_a_call_id } from "../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type { DevLogPlaceRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { moment_kind_entry } from "../dev_log_machinery/moment_kinds/list_of_moment_kinds";

export type DevLogLineForLayout = {
  call?: string;
  called_by?: string;
  position?: string;
  part?: string;
  where?: string;
  moment?: string;
  display_line_number?: number;
  logical_line_id?: string;
  /** The program that made this line: a value number counts within one program (DL36). */
  program?: string;
  outcome?: string | null;
  outcome_error_message?: string | null;
  payload?: Record<string, unknown> | null;
  /** The new line shape: the fields of table 1.4. */
  data?: Record<string, unknown> | null;
  /** The place row of this line's build, when the store returned it. */
  place_row?: DevLogPlaceRow | null;
  /** Milliseconds since 1970, on the new line shape. */
  time?: number;
};

/* ---------- the part-14 geometry (try_10_map_round_2 + try_11a_input_and_output_as_round_nodes) ---------- */

export const RUN_MAP_GEOMETRY = {
  column_width: 300,
  column_gap: 84,
  row_step: 182,
  box_height: 144,
  margin: 56,
  area_pad: 14,
  area_label: 28,
  node_space: 240,
  /** A crossing's words wrap inside this width (§7.13). */
  crossing_label_width: 170,
  /** The gap before a column that a crossing line arrives in: the words fit between the boxes
     and their areas, so they never lie over a box. */
  crossing_column_gap: 224,
  /** Zoomed out to names only, a part's name grows and sits above its area (§6.13). This much more
     room above each later area keeps that name off the box above it. */
  area_name_room_when_zoomed_out: 20,
} as const;

/** Calls of one function by one caller become one pile: even two of them (screen §9.8, 10.2-pile). */
const PILE_WHEN_MORE_THAN = 1;

/* ---------- which kind of part a part is (screen §7.16) ---------- */

/**
 * Parts whose code is the workbench's own, never Tend: the story runner and the made-up
 * businesses it creates (try_06 parts), and the parts the laptop visual seed records.
 * Every other part name is read as a component of Tend.
 */
export const PARTS_THAT_ARE_WORKBENCH_MACHINERY: ReadonlySet<string> = new Set([
  "story runner",
  "test businesses",
  "seed story",
  "seed businesses",
  "seed records",
]);

export function describe_part_for_map_area(part: string): {
  part_name: string;
  kind_words: string;
  whether_tend: boolean;
} {
  const whether_tend = !PARTS_THAT_ARE_WORKBENCH_MACHINERY.has(part);
  return {
    part_name: part,
    kind_words: whether_tend
      ? "a component of Tend"
      : "workbench machinery, not Tend",
    whether_tend,
  };
}

/* ---------- reading calls and steps from the record ---------- */

/**
 * What one step is, in the screen's words: the moment kind's own `words_for_the_screen` from the
 * one list of moment kinds (DL41), such as "went in", "branch taken", "round" or "came out".
 * An old saved run's `changed` line, which the list does not hold, keeps the word "changed".
 */
export type WalkStepKind = string;

export type WalkStepFromRecord = {
  call_id: string;
  call_number: number;
  kind: WalkStepKind;
};

/** A step as the map walks it: which drawn box it belongs to, and the strip's words (§10.4). */
export type WalkStepOnMap = WalkStepFromRecord & {
  box_id: string;
  /** "Step 42: call 22 went in." (try_10 step-says). */
  words: string;
};

export type ChangeSavedByCall = {
  field_name_in_product_words: string;
  value_before: unknown;
  value_after: unknown;
  step_index: number;
};

/**
 * One stored moment of a call that is neither its going in, its coming out, a saved change nor a
 * refusal: the kinds of table 1.4 drawn as one line each in the box (screen §7.5-6).
 */
export type RecordedMomentOfAKind = {
  moment: string;
  data: Record<string, unknown>;
  /**
   * The name of the line's place row: the field a field_changed line is about, the variable of a
   * local_changed line (:351-352).
   */
  name: string;
  /** The line of the moment's place row: its band in the card sits there (:1839). */
  place_line: number;
  /** The walk step this moment was recorded at; data before this step is not shown. */
  step_index: number;
};

export type RecordedCall = {
  call_id: string;
  call_number: number;
  made_by_call_id: string;
  order_under_caller: number;
  part: string;
  /** The program that made this call: its value numbers are counted within it (DL36). */
  program: string;
  function_name: string;
  /** Empty until a recorded slot carries the class name. */
  class_name: string;
  where_line: string;
  /** The file of the call's place, and its line: where the function is written. */
  file_of_the_function: string;
  place_line: number;
  changes: ChangeSavedByCall[];
  refusal: { rule: string; words: string } | null;
  /** The other kinds' moments of this call, in display order, one line each in the box. */
  moments_of_other_kinds: RecordedMomentOfAKind[];
  /** The data of the line that opened the call (table 1.4: given, on, level). */
  went_in_data: Record<string, unknown> | null;
  /** The data of the line that closed the call (answer, left_by_error, on, saved). */
  came_out_data: Record<string, unknown> | null;
  went_in_step_index: number;
  /** Step of "came out" or "threw"; null while the call is alive. */
  ended_step_index: number | null;
  whether_threw: boolean;
  children: RecordedCall[];
  depth: number;
};

export type RecordedRun = {
  roots: RecordedCall[];
  calls_in_tree_order: RecordedCall[];
  by_call_id: Map<string, RecordedCall>;
  steps: WalkStepFromRecord[];
  whether_run_ended: boolean;
  run_outcome: string | null;
  run_error_message: string | null;
  /** Milliseconds read from the UUID v7 id of the `run ended` line (WR10), when present. */
  run_ended_at_ms: number | null;
  /** Milliseconds read from the UUID v7 id of the newest line, when present. */
  last_record_at_ms: number | null;
};

function is_run_ended_moment(moment: string): boolean {
  return moment === "run ended" || moment === "run_ended";
}

/** UUID v7 keeps the millisecond it was minted in its first 48 bits (WR10). */
export function milliseconds_from_time_ordered_id(id: string | undefined): number | null {
  if (!id) {
    return null;
  }
  const hex = id.replace(/-/g, "");
  if (hex.length < 12 || hex[12] !== "7") {
    return null;
  }
  const ms = Number.parseInt(hex.slice(0, 12), 16);
  return Number.isFinite(ms) ? ms : null;
}

function function_name_of_went_in(line: DevLogLineForLayout): string {
  const place_name = line.place_row?.function_name;
  if (typeof place_name === "string" && place_name.trim()) {
    return place_name;
  }
  const data_name = line.data?.name;
  if (typeof data_name === "string" && data_name.trim()) {
    return data_name;
  }
  const name = line.payload?.name;
  if (typeof name === "string" && name.trim()) {
    return name;
  }
  return String(line.where ?? "");
}

function whether_a_moment_opens_a_call(moment: string): boolean {
  return moment === "function_went_in" || moment === "outside_call_went_in";
}

function whether_a_moment_closes_a_call(moment: string): boolean {
  return moment === "function_came_out" || moment === "outside_call_came_out";
}

/** The data of a line, on the new shape, or its old payload. */
function data_or_payload(line: DevLogLineForLayout): Record<string, unknown> {
  return (line.data ?? line.payload ?? {}) as Record<string, unknown>;
}

/**
 * The words the owner reads for a refused mark's reason kind (DL12, screen §9.2): the law's own
 * words where it gives them (an empty change entry, :381), else the reason kind itself.
 */
function words_for_the_owner_of_a_refusal_reason(reason_kind: string): string {
  if (reason_kind === "change_entry_has_neither_old_nor_new") {
    return "a saved change had no old or new value";
  }
  return reason_kind;
}

function display_order(a: DevLogLineForLayout, b: DevLogLineForLayout): number {
  return Number(a.display_line_number ?? 0) - Number(b.display_line_number ?? 0);
}

function compare_calls_by_position_then_number_after_the_last_dash(
  a: RecordedCall,
  b: RecordedCall,
): number {
  const by_position = a.order_under_caller - b.order_under_caller;
  if (by_position !== 0) {
    return by_position;
  }
  const by_number =
    number_after_the_last_dash_in_a_call_id(a.call_id) -
    number_after_the_last_dash_in_a_call_id(b.call_id);
  if (by_number !== 0) {
    return by_number;
  }
  return a.call_id < b.call_id ? -1 : a.call_id > b.call_id ? 1 : 0;
}

/**
 * One pass over the record: calls from `function_went_in` lines, their tree from
 * `called_by` + `position` (DL11), and one walk step per recorded moment (screen §10.2).
 * Machinery lines (call 0, `run ended`) are never boxes.
 */
export function read_recorded_run_from_dev_log_lines(
  lines: readonly DevLogLineForLayout[],
): RecordedRun {
  const ordered = [...lines].sort(display_order);
  const by_call_id = new Map<string, RecordedCall>();
  const steps: WalkStepFromRecord[] = [];
  /** Calls whose ending is a bare `threw` moment, which a later moment may undo (§10.2, RS9). */
  const ended_by_a_bare_threw = new Set<string>();
  let whether_run_ended = false;
  let run_outcome: string | null = null;
  let run_error_message: string | null = null;
  let run_ended_at_ms: number | null = null;
  let last_record_at_ms: number | null = null;

  for (const line of ordered) {
    const moment = String(line.moment ?? "");
    const call_id = String(line.call ?? "");
    const at_ms =
      typeof line.time === "number"
        ? line.time
        : milliseconds_from_time_ordered_id(line.logical_line_id);
    if (at_ms !== null && (last_record_at_ms === null || at_ms > last_record_at_ms)) {
      last_record_at_ms = at_ms;
    }
    if (is_run_ended_moment(moment)) {
      whether_run_ended = true;
      const data = data_or_payload(line);
      const outcome = line.outcome ?? data.outcome;
      run_outcome = outcome ? String(outcome) : run_outcome;
      const error_message = line.outcome_error_message ?? data.error_message;
      run_error_message = error_message ? String(error_message) : run_error_message;
      run_ended_at_ms = at_ms ?? run_ended_at_ms;
      continue;
    }
    if (!call_id || call_id === "0") {
      continue;
    }
    if (whether_a_moment_opens_a_call(moment)) {
      if (by_call_id.has(call_id)) {
        continue;
      }
      by_call_id.set(call_id, {
        call_id,
        // Numbered 1, 2, 3 in tree order once the tree is built; never taken from the call id.
        call_number: 0,
        made_by_call_id:
          !line.called_by || line.called_by === "0" ? "" : String(line.called_by),
        order_under_caller: Number(line.position ?? 0),
        part: String(line.part ?? ""),
        program: String(line.program ?? ""),
        function_name: function_name_of_went_in(line),
        class_name: String(line.place_row?.class_name ?? ""),
        where_line: line.place_row
          ? `${line.place_row.file}:${line.place_row.line}`
          : String(line.where ?? ""),
        file_of_the_function: String(line.place_row?.file ?? ""),
        place_line: Number(line.place_row?.line ?? 0),
        changes: [],
        refusal: null,
        moments_of_other_kinds: [],
        went_in_data: data_or_payload(line),
        came_out_data: null,
        went_in_step_index: steps.length,
        ended_step_index: null,
        whether_threw: false,
        children: [],
        depth: 0,
      });
      steps.push({ call_id, call_number: 0, kind: "went in" });
      continue;
    }
    const call = by_call_id.get(call_id);
    if (!call) {
      continue;
    }
    if (whether_a_moment_closes_a_call(moment)) {
      /* The real came-out line is the call's ending, also when a bare `threw` moment came
         before it: a throw the call caught inside itself never ended it. */
      ended_by_a_bare_threw.delete(call_id);
      call.ended_step_index = steps.length;
      call.came_out_data = data_or_payload(line);
      // An error is also a came-out line that carries `left_by_error` (table 1.4).
      call.whether_threw = call.came_out_data.left_by_error !== undefined;
      // `refused` is a mark on this line, not a moment of its own (DL12): the answer was a
      // refusal shaped { ok: false, outcome: "refused", reason_kind }, and make_this_line
      // stored the reason kind as data.refused.
      const refused_reason = (data_or_payload(line) as Record<string, unknown>).refused;
      if (typeof refused_reason === "string" && refused_reason !== "") {
        call.refusal = {
          rule: refused_reason,
          words: words_for_the_owner_of_a_refusal_reason(refused_reason),
        };
      }
      steps.push({ call_id, call_number: 0, kind: "came out" });
      continue;
    }
    if (moment === "changed") {
      const data = data_or_payload(line);
      call.changes.push({
        field_name_in_product_words: String(data.field_name_in_product_words ?? ""),
        value_before: data.value_before,
        value_after: data.value_after,
        step_index: steps.length,
      });
      steps.push({ call_id, call_number: 0, kind: "changed" });
      continue;
    }
    if (moment === "refused") {
      // An old saved run's separate refused moment (before piece 10.2): RS9 keeps it readable,
      // with the same mark it had. A new run never writes this moment (DL12).
      const data = data_or_payload(line);
      call.refusal = {
        rule: String(data.rule_id_or_plan_rule_name ?? ""),
        words: String(data.refusal_message_in_product_words ?? ""),
      };
      continue;
    }
    // Every other kind of table 1.4 that lands in this call is one walk step (screen §10.2),
    // and is kept in display order for its one line in the box (§7.5-6). The list of kinds is
    // the one list (DL41): a moment it does not hold (an old name) is not drawn as a new kind.
    const kind_entry = moment_kind_entry(moment);
    if (kind_entry && kind_entry.what_it_does_to_a_call === "neither") {
      if (moment === "threw") {
        /* An old saved run wrote `threw` instead of a came-out line with `left_by_error`
           (RS9), so it ends the call until the record says otherwise: a `caught` moment of
           the same call, or its real came-out line, shows the throw was caught inside. */
        if (call.ended_step_index === null || ended_by_a_bare_threw.has(call_id)) {
          call.ended_step_index = steps.length;
          call.came_out_data = data_or_payload(line);
          call.whether_threw = true;
          ended_by_a_bare_threw.add(call_id);
        }
      } else if (moment === "caught" && ended_by_a_bare_threw.has(call_id)) {
        // A throw this call caught inside itself never ended it: it is alive again.
        call.ended_step_index = null;
        call.came_out_data = null;
        call.whether_threw = false;
        ended_by_a_bare_threw.delete(call_id);
      }
      call.moments_of_other_kinds.push({
        moment,
        place_line: Number(line.place_row?.line ?? 0),
        data: data_or_payload(line),
        name: String(line.place_row?.name ?? ""),
        step_index: steps.length,
      });
      steps.push({ call_id, call_number: 0, kind: kind_entry.words_for_the_screen });
    }
  }

  /* The tree: a call hangs under the call that made it, in the order it was made (DL11).
     A call whose caller is not on record yet is held back (screen §8.4). */
  const roots: RecordedCall[] = [];
  for (const call of by_call_id.values()) {
    if (!call.made_by_call_id) {
      roots.push(call);
      continue;
    }
    by_call_id.get(call.made_by_call_id)?.children.push(call);
  }
  const by_order = compare_calls_by_position_then_number_after_the_last_dash;
  roots.sort(by_order);
  const calls_in_tree_order: RecordedCall[] = [];
  const walk = (call: RecordedCall, depth: number) => {
    call.depth = depth;
    calls_in_tree_order.push(call);
    call.children.sort(by_order);
    for (const child of call.children) {
      walk(child, depth + 1);
    }
  };
  for (const root of roots) {
    walk(root, 0);
  }
  /* The number on the screen is the call's place in tree order: 1, 2, 3 (never the call id). */
  calls_in_tree_order.forEach((call, index) => {
    call.call_number = index + 1;
  });
  for (const step of steps) {
    step.call_number = by_call_id.get(step.call_id)?.call_number ?? 0;
  }

  /* A call held back (its caller is not on record yet) has no box, so it has no steps either:
     steps are re-numbered over the calls that are drawn. */
  const drawn = new Set(calls_in_tree_order.map((call) => call.call_id));
  const new_index_of_old = new Map<number, number>();
  const drawn_steps: WalkStepFromRecord[] = [];
  steps.forEach((step, index) => {
    if (drawn.has(step.call_id)) {
      new_index_of_old.set(index, drawn_steps.length);
      drawn_steps.push(step);
    }
  });
  for (const call of calls_in_tree_order) {
    call.went_in_step_index = new_index_of_old.get(call.went_in_step_index) ?? 0;
    call.ended_step_index =
      call.ended_step_index === null ? null : new_index_of_old.get(call.ended_step_index) ?? null;
    for (const change of call.changes) {
      change.step_index = new_index_of_old.get(change.step_index) ?? change.step_index;
    }
    for (const moment of call.moments_of_other_kinds) {
      moment.step_index = new_index_of_old.get(moment.step_index) ?? moment.step_index;
    }
  }

  return {
    roots,
    calls_in_tree_order,
    by_call_id,
    steps: drawn_steps,
    whether_run_ended,
    run_outcome,
    run_error_message,
    run_ended_at_ms,
    last_record_at_ms,
  };
}

/* ---------- what is drawn: one box per call, or one per pile ---------- */

type DrawnBoxNode = {
  box_id: string;
  head: RecordedCall;
  /** Every call the box stands for: one, or the whole pile in order. */
  members: RecordedCall[];
  children: DrawnBoxNode[];
  depth: number;
  row: number;
};

function same_function(a: RecordedCall, b: RecordedCall): boolean {
  return a.function_name === b.function_name && a.part === b.part;
}

/** Turn the call tree into drawn boxes: even two calls in a row to one function make one pile (screen §9.8, 10.2-pile). */
function drawn_box_tree(roots: RecordedCall[], pile_when_more_than = PILE_WHEN_MORE_THAN): DrawnBoxNode[] {
  const build = (call: RecordedCall, depth: number): DrawnBoxNode => {
    const node: DrawnBoxNode = {
      box_id: call.call_id,
      head: call,
      members: [call],
      children: [],
      depth,
      row: 0,
    };
    const kids = call.children;
    let start = 0;
    while (start < kids.length) {
      let end = start + 1;
      while (end < kids.length && same_function(kids[start]!, kids[end]!)) {
        end += 1;
      }
      if (end - start > pile_when_more_than) {
        /* One box stands for the whole run of calls (§9.8). Any call a member made still hangs
           under the pile, so nothing is left out (§9.4). */
        const members = kids.slice(start, end);
        node.children.push({
          box_id: members[0]!.call_id,
          head: members[0]!,
          members,
          children: members.flatMap((member) =>
            member.children.map((grandchild) => build(grandchild, depth + 2)),
          ),
          depth: depth + 1,
          row: 0,
        });
      } else {
        for (let index = start; index < end; index += 1) {
          node.children.push(build(kids[index]!, depth + 1));
        }
      }
      start = end;
    }
    return node;
  };
  return roots.map((root) => build(root, 0));
}

/**
 * Screen §7.21: the first call a caller makes sits level with it; each later call sits
 * below everything the earlier ones drew. Returns how many rows the whole run uses.
 */
function assign_rows_by_the_placement_rule(roots: DrawnBoxNode[]): number {
  let rows_used = 0;
  const place = (node: DrawnBoxNode, row: number): number => {
    node.row = row;
    let next_free = row + 1;
    node.children.forEach((child, index) => {
      const child_row = index === 0 ? row : next_free;
      next_free = Math.max(next_free, place(child, child_row));
    });
    rows_used = Math.max(rows_used, next_free);
    return next_free;
  };
  for (const root of roots) {
    place(root, rows_used);
  }
  return rows_used;
}

function boxes_in_tree_order(roots: DrawnBoxNode[]): DrawnBoxNode[] {
  const out: DrawnBoxNode[] = [];
  const walk = (node: DrawnBoxNode) => {
    out.push(node);
    node.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

/* ---------- the run page's map ---------- */

export type MomentLineOnBox = {
  /** The kind's words for the screen (list_of_moment_kinds.ts): the small lighter label of the line. */
  label: string;
  text: string;
  whether_refused: boolean;
  /** Steps before this one do not show this line (changed appears when it was saved). */
  shown_from_step_index: number | null;
};

/**
 * The last line of a box, where its answer is (§7.5, §9.1–3). "came out" with data waits for the
 * recorded slot of Option A; until then a call that came out shows no ending line.
 * `program` is the program of the call: a mark in the text is looked up by it (DL36).
 */
export type EndingLineOnBox =
  | { kind: "error"; text: string; program: string }
  | { kind: "never_came_out"; program: string }
  | { kind: "came_out"; text: string; program: string };

export type CardBlockOnRunMap = {
  heading: string;
  text: string;
  whether_error: boolean;
  /** A changed block appears only from the step it was saved; absent when always shown. */
  shown_from_step_index?: number | null;
  /** A grouped new-kind block holds moments of different steps; each line appears from its step. */
  line_steps?: Array<{ text: string; shown_from_step_index: number }>;
};

export type RunMapBox = {
  box_id: string;
  call_number: number;
  number_label: string;
  class_name: string;
  function_name: string;
  part: string;
  /** The program of the call this box stands for: its value numbers are counted within it (DL36). */
  program: string;
  x: number;
  y: number;
  width: number;
  height: number;
  whether_crossing: boolean;
  whether_pile: boolean;
  pile_size: number;
  whether_threw: boolean;
  /** The call where the error happened: the first call to end with an error (§3.25). */
  whether_error_started_here: boolean;
  whether_refused: boolean;
  moments: MomentLineOnBox[];
  ending: EndingLineOnBox | null;
  /** "called 12 times in a row" for a pile (§9.10); empty otherwise. */
  pile_words: string;
  /** Every call this box stands for: one, or the whole pile. */
  member_call_ids: string[];
  /** While the run is live: "working" (running its own code) or "waiting" (§8.5–8); null once out. */
  live_state: "working" | "waiting" | null;
  went_in_step_index: number;
  /** Step at which this box (or the last call of its pile) came out; null while alive. */
  ended_step_index: number | null;
  /** The card of screen §11: full name, where line, data blocks. */
  card_full_name: string;
  card_where_words: string;
  card_blocks: CardBlockOnRunMap[];
  /** The card's code, on the box whose call is the one whose card is shown; no other box has it. */
  card_code?: CodeOfTheCardShown;
};

export type RunMapEdge = {
  from_box_id: string;
  to_box_id: string;
  path_d: string;
  whether_crossing: boolean;
  crossing_words: string;
  /** Where the crossing's words sit: their left edge, the line their last line rests on, their width. */
  label_left: number;
  label_bottom: number;
  label_width: number;
};

export type RunMapArea = {
  /** The first box drawn inside the area: a stable name for it while it grows (§8.3). */
  first_box_id: string;
  part_name: string;
  kind_words: string;
  whether_tend: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
};

export type RunMapInputAndOutput = {
  node_left: number;
  input_top: number;
  output_top: number;
  input_arrow_d: string;
  output_arrow_d: string;
  /** One line under each node; empty until the record carries the data. */
  input_peek_text: string;
  output_peek_text: string;
  input_whole_text: string;
  output_whole_text: string;
  /** The program of call 1, whose given and answer these texts are (DL36). */
  program: string;
  /** Step at which call 1 comes out; null while it is alive. */
  first_call_ended_step_index: number | null;
  /** "Call 1 comes out at step 47." for the output card while walking (§10.13); null while alive. */
  output_comes_at_words: string | null;
};

export type CallTreeLayoutModel = {
  layout_version: 2;
  world_width: number;
  world_height: number;
  boxes: RunMapBox[];
  edges: RunMapEdge[];
  areas: RunMapArea[];
  input_and_output: RunMapInputAndOutput | null;
  steps: WalkStepOnMap[];
};

/** A stored-value mark the copy wrote: the page resolves it to its text (DL36). */
const STORED_VALUE_MARK_TEXT = /^\{"\$stored_value":\d+\}$/;

/**
 * JSON text with any exact stored-value mark left as the mark instead of being escaped inside
 * a JSON string: a mark inside a copied object is never drawn escaped in the box or the card.
 */
function json_with_stored_value_marks_kept(value: unknown, space?: number): string {
  const kept: string[] = [];
  const protect = (one: unknown): unknown => {
    if (typeof one === "string") {
      if (STORED_VALUE_MARK_TEXT.test(one)) {
        const token = `__WB_STORED_VALUE_MARK_${kept.length}__`;
        kept.push(one);
        return token;
      }
      return one;
    }
    if (Array.isArray(one)) {
      return one.map(protect);
    }
    if (one && typeof one === "object") {
      const copy: Record<string, unknown> = {};
      for (const [key, field] of Object.entries(one as Record<string, unknown>)) {
        copy[key] = protect(field);
      }
      return copy;
    }
    return one;
  };
  let text: string;
  try {
    text = JSON.stringify(protect(value), null, space) ?? "";
  } catch {
    return String(value);
  }
  kept.forEach((mark, index) => {
    text = text.replaceAll(`"__WB_STORED_VALUE_MARK_${index}__"`, mark);
  });
  return text;
}

function one_line_json(value: unknown): string {
  try {
    const text = json_with_stored_value_marks_kept(value);
    return text === "" && value !== undefined ? String(value) : text;
  } catch {
    return String(value);
  }
}

/**
 * Card text is for reading: each copied object or list segment with nested data or more than
 * one entry gets two-space indentation; the words and values themselves never change. Marks and
 * quoted product text stay whole.
 */
function pretty_card_text(text: string): string {
  if (STORED_VALUE_MARK_TEXT.test(text)) {
    return text;
  }
  const marks: string[] = [];
  const with_tokens = text.replace(/\{"\$stored_value":\d+\}/g, (mark) => {
    const token = `__WB_STORED_VALUE_MARK_${marks.length}__`;
    marks.push(mark);
    return token;
  });
  const format_segment = (segment: string): string => {
    let out = "";
    let depth = 0;
    let in_string = false;
    let quote = "";
    let escaped = false;
    const indent = () => "  ".repeat(Math.max(0, depth));
    for (let index = 0; index < segment.length; index += 1) {
      const character = segment[index]!;
      if (in_string) {
        out += character;
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === quote) {
          in_string = false;
        }
        continue;
      }
      if (character === '"' || character === "'") {
        in_string = true;
        quote = character;
        out += character;
        continue;
      }
      if (character === "{" || character === "[") {
        out += character;
        depth += 1;
        const next = segment[index + 1] ?? "";
        if (next !== "}" && next !== "]") {
          out += `\n${indent()}`;
        }
        continue;
      }
      if (character === "}" || character === "]") {
        depth -= 1;
        const previous = segment[index - 1] ?? "";
        if (previous !== "{" && previous !== "[") {
          out += `\n${indent()}`;
        }
        out += character;
        continue;
      }
      if (character === ",") {
        out += `,\n${indent()}`;
        continue;
      }
      out += character;
    }
    return out;
  };
  let out = "";
  let index = 0;
  let changed = false;
  while (index < with_tokens.length) {
    const character = with_tokens[index]!;
    if (character === '"' || character === "'") {
      const quote = character;
      let end = index + 1;
      let escaped = false;
      while (end < with_tokens.length) {
        const next = with_tokens[end]!;
        if (escaped) {
          escaped = false;
        } else if (next === "\\") {
          escaped = true;
        } else if (next === quote) {
          end += 1;
          break;
        }
        end += 1;
      }
      out += with_tokens.slice(index, end);
      index = end;
      continue;
    }
    const marker_bracket =
      character === "[" &&
      /^\[(function\b|promise\b|hidden:|same object|could not|bytes:)/.test(with_tokens.slice(index));
    if ((character === "{" || character === "[") && !marker_bracket) {
      let depth = 0;
      let end = index;
      let in_string = false;
      let quote = "";
      let escaped = false;
      let top_level_commas = 0;
      let max_depth = 0;
      for (; end < with_tokens.length; end += 1) {
        const next = with_tokens[end]!;
        if (in_string) {
          if (escaped) {
            escaped = false;
          } else if (next === "\\") {
            escaped = true;
          } else if (next === quote) {
            in_string = false;
          }
          continue;
        }
        if (next === '"' || next === "'") {
          in_string = true;
          quote = next;
        } else if (next === "{" || next === "[") {
          depth += 1;
          max_depth = Math.max(max_depth, depth);
        } else if (next === "}" || next === "]") {
          depth -= 1;
          if (depth === 0) {
            end += 1;
            break;
          }
        } else if (next === "," && depth === 1) {
          top_level_commas += 1;
        }
      }
      if (depth === 0) {
        const segment = with_tokens.slice(index, end);
        if (top_level_commas > 0 || max_depth > 1) {
          out += format_segment(segment);
          changed = true;
        } else {
          out += segment;
        }
        index = end;
        continue;
      }
    }
    out += character;
    index += 1;
  }
  marks.forEach((mark, index) => {
    out = out.replaceAll(`__WB_STORED_VALUE_MARK_${index}__`, mark);
  });
  return changed ? out : text;
}

function text_of_a_value_for_a_card(value: unknown): string {
  return typeof value === "string"
    ? pretty_card_text(value)
    : json_with_stored_value_marks_kept(value, 2);
}

/** Screen §7.13: what a crossing arrow says. */
export function crossing_words_between_parts(from_part: string, to_part: string): string {
  if (!from_part || !to_part || from_part === to_part) {
    return "";
  }
  const from = describe_part_for_map_area(from_part);
  const to = describe_part_for_map_area(to_part);
  if (from.whether_tend !== to.whether_tend) {
    return to.whether_tend
      ? "this call crosses from the workbench into Tend"
      : "this call crosses from Tend into the workbench";
  }
  return `this call crosses from ${from_part} into ${to_part}`;
}

function number_label_for(node: DrawnBoxNode): string {
  if (node.members.length > 1) {
    return `${node.members[0]!.call_number} to ${node.members[node.members.length - 1]!.call_number}`;
  }
  return String(node.head.call_number);
}

function who_made_it_words(node: DrawnBoxNode, by_call_id: Map<string, RecordedCall>): string {
  const head = node.head;
  if (!head.made_by_call_id) {
    return `call ${number_label_for(node)}, started the run`;
  }
  const caller = by_call_id.get(head.made_by_call_id);
  return `call ${number_label_for(node)}, called by call ${caller?.call_number ?? head.made_by_call_id}`;
}

/** The data of a went-in line, as §7.5's "went in" line shows it. */
function text_of_what_the_call_was_given(data: Record<string, unknown>): string {
  const parts: string[] = [];
  if (data.given !== undefined && text_of_a_data_value(data.given) !== "") {
    parts.push(`given ${text_of_a_data_value(data.given)}`);
  }
  if (data.on !== undefined) {
    parts.push(`on ${text_of_a_data_value(data.on)}`);
  }
  if (data.level !== undefined) {
    parts.push(`level ${text_of_a_data_value(data.level)}`);
  }
  return parts.join(" · ");
}

/** The data of a came-out line, as §7.5's "came out" line shows it. */
function text_of_what_the_call_answered(data: Record<string, unknown>): string {
  const parts: string[] = [];
  if (data.left_by_error !== undefined) {
    parts.push(`left by error: ${text_of_a_data_value(data.left_by_error)}`);
  }
  if (data.answer !== undefined) {
    parts.push(text_of_a_data_value(data.answer));
  }
  if (data.on !== undefined) {
    parts.push(`on ${text_of_a_data_value(data.on)}`);
  }
  return parts.join(" · ");
}

/** One key to a line, for a card block (§11.9). Nested objects and lists are indented by two spaces. */
function lines_of_data_for_a_card(data: Record<string, unknown>): string {
  return Object.entries(data)
    .map(([key, value]) => `${key}: ${text_of_a_value_for_a_card(value)}`)
    .join("\n");
}

function moments_for_box(node: DrawnBoxNode): MomentLineOnBox[] {
  if (node.members.length > 1) {
    return [];
  }
  const call = node.head;
  const out: MomentLineOnBox[] = [];
  if (call.went_in_data) {
    out.push({
      label: "went in",
      text: text_of_what_the_call_was_given(call.went_in_data),
      whether_refused: false,
      shown_from_step_index: null,
    });
  }
  for (const moment of call.moments_of_other_kinds) {
    out.push({
      label: words_for_the_screen_of_a_moment(moment.moment),
      text: text_of_a_moment_of_another_kind(moment),
      whether_refused: moment.data.refused !== undefined,
      shown_from_step_index: moment.step_index,
    });
  }
  for (const change of call.changes) {
    out.push({
      label: "changed",
      text: `${change.field_name_in_product_words}: ${one_line_json(change.value_before)} → ${one_line_json(change.value_after)}`,
      whether_refused: false,
      shown_from_step_index: change.step_index,
    });
  }
  for (const entry of saved_entries_in(call.came_out_data)) {
    out.push({
      label: "changed",
      text: changed_line_words_of_a_saved_entry(entry),
      whether_refused: false,
      shown_from_step_index: call.ended_step_index,
    });
  }
  if (call.refusal) {
    out.push({
      label: "refused",
      text: refusal_line_words(call.refusal),
      whether_refused: true,
      shown_from_step_index: call.ended_step_index,
    });
  }
  return out;
}

/** The small lighter label of a box line: the kind's own words from the one list of kinds (DL41). */
function words_for_the_screen_of_a_moment(moment: string): string {
  return moment_kind_entry(moment)?.words_for_the_screen ?? moment;
}

/** A data value as its line reads it: a copy is already text, anything else is written as JSON. */
function text_of_a_data_value(value: unknown): string {
  return typeof value === "string" ? value : one_line_json(value);
}

/**
 * One moment's data, written for its one box line (screen §7.5-6). A field_changed line reads
 * the field its place row names, the old value, an arrow and the new value, then the object's
 * copy text, so the object's number (`Order #2`) is part of the line. Every other kind reads
 * its data in the order table 1.4 lists it.
 */
function text_of_a_moment_of_another_kind(moment: RecordedMomentOfAKind): string {
  const data = moment.data;
  if (moment.moment === "field_changed") {
    const field = moment.name || "field";
    const before = data.old === undefined ? "" : text_of_a_data_value(data.old);
    const after =
      data.deleted === true ? "deleted" : data.new === undefined ? "" : text_of_a_data_value(data.new);
    const change =
      data.old === undefined && data.new === undefined && data.deleted !== true
        ? field
        : `${field}: ${before} → ${after}`;
    return data.on === undefined ? change : `${change} · ${text_of_a_data_value(data.on)}`;
  }
  if (moment.moment === "local_changed") {
    const name = moment.name || "local";
    const before = data.old === undefined ? "" : `${text_of_a_data_value(data.old)} → `;
    const line = `${name}: ${before}${text_of_a_data_value(data.new)}`;
    return data.belongs_to === undefined
      ? line
      : `${line} · belongs to ${text_of_a_data_value(data.belongs_to)}`;
  }
  if (moment.moment === "getter_read") {
    return [
      `on ${text_of_a_data_value(data.on)}`,
      data.left_by_error !== undefined
        ? `left by error ${text_of_a_data_value(data.left_by_error)}`
        : `answer ${text_of_a_data_value(data.answer)}`,
    ].join(" · ");
  }
  if (moment.moment === "setter_write") {
    const parts = [
      `on ${text_of_a_data_value(data.on)}`,
      `given ${text_of_a_data_value(data.given)}`,
    ];
    if (data.left_by_error !== undefined) {
      parts.push(`left by error ${text_of_a_data_value(data.left_by_error)}`);
    }
    return parts.join(" · ");
  }
  if (moment.moment === "constructor_born") {
    const parts = [`object ${text_of_a_data_value(data.object)}`];
    if (data.given !== undefined && String(data.given) !== "") {
      parts.push(`given ${text_of_a_data_value(data.given)}`);
    }
    if (data.made_through !== undefined) {
      parts.push(`made through ${text_of_a_data_value(data.made_through)}`);
    }
    if (data.checked_by !== undefined) {
      parts.push(`checked by ${text_of_a_data_value(data.checked_by)}`);
    }
    return parts.join(" · ");
  }
  return Object.entries(data)
    .map(([key, value]) => `${key} ${text_of_a_data_value(value)}`)
    .join(" · ");
}

/** The error's message is the one on the `run ended` line (DL18), when the run ended with an error. */
function error_words_of_run(run: RecordedRun): string {
  return run.run_outcome === "error" && run.run_error_message ? run.run_error_message : "";
}

/** The error of one call: the came-out line's own error, or the run's message when it has none. */
function error_text_of_a_threw_call(call: RecordedCall, run: RecordedRun): string {
  const thrown = call.came_out_data?.left_by_error ?? call.came_out_data?.error;
  return thrown !== undefined && thrown !== null && String(thrown) !== ""
    ? String(thrown)
    : error_words_of_run(run);
}

function ending_for_box(node: DrawnBoxNode, run: RecordedRun): EndingLineOnBox | null {
  if (node.members.length > 1) {
    return null;
  }
  const call = node.head;
  if (call.whether_threw) {
    return { kind: "error", text: error_text_of_a_threw_call(call, run), program: call.program };
  }
  if (call.ended_step_index === null) {
    return run.whether_run_ended ? { kind: "never_came_out", program: call.program } : null;
  }
  if (call.came_out_data) {
    return { kind: "came_out", text: text_of_what_the_call_answered(call.came_out_data), program: call.program };
  }
  return null;
}

/**
 * What call 1 was given and gave back, whole (§7.28–29, §12), read from its own lines.
 */
function whole_input_and_output_of_run(run: RecordedRun): { input: string; output: string } {
  const first = run.calls_in_tree_order[0];
  return {
    input: first?.went_in_data ? text_of_what_the_call_was_given(first.went_in_data) : "",
    output:
      first?.came_out_data && !first.whether_threw
        ? text_of_what_the_call_answered(first.came_out_data)
        : "",
  };
}

/** The first line of a whole value, for the line under a node (§7.28). */
function peek_of(whole: string): string {
  return whole.split("\n")[0] ?? "";
}

function card_blocks_for_box(node: DrawnBoxNode, run: RecordedRun): CardBlockOnRunMap[] {
  if (node.members.length > 1) {
    return [];
  }
  const call = node.head;
  const blocks: CardBlockOnRunMap[] = [];
  if (call.went_in_data) {
    blocks.push({
      heading: "went in",
      text: lines_of_data_for_a_card(call.went_in_data),
      whether_error: false,
    });
  }
  for (const change of call.changes) {
    blocks.push({
      heading: "changed",
      text: `${change.field_name_in_product_words}\n  from  ${text_of_a_value_for_a_card(change.value_before)}\n  to    ${text_of_a_value_for_a_card(change.value_after)}`,
      whether_error: false,
      shown_from_step_index: change.step_index,
    });
  }
  for (const entry of saved_entries_in(call.came_out_data)) {
    blocks.push({
      heading: "changed",
      text: changed_block_words_of_a_saved_entry(entry),
      whether_error: false,
      shown_from_step_index: call.ended_step_index,
    });
  }
  if (call.refusal) {
    blocks.push({
      heading: "refused",
      text:
        call.refusal.rule === call.refusal.words
          ? call.refusal.rule
          : `${call.refusal.rule}\n${call.refusal.words}`,
      whether_error: false,
      shown_from_step_index: call.ended_step_index,
    });
  }
  blocks.push(...card_blocks_of_the_new_kinds(call));
  if (call.came_out_data && !call.whether_threw) {
    blocks.push({
      heading: "came out",
      text: lines_of_data_for_a_card(call.came_out_data),
      whether_error: false,
    });
  }
  if (call.whether_threw) {
    blocks.push({ heading: "error", text: error_text_of_a_threw_call(call, run), whether_error: true });
  } else if (call.ended_step_index === null && run.whether_run_ended) {
    blocks.push({ heading: "came out", text: "never came out", whether_error: false });
  }
  return blocks;
}

/**
 * One block for each new kind the call recorded, headed by the kind's `words_for_the_screen`
 * and holding every moment of that kind, one line each with its data (:1839, screen 11.9): the
 * two writes of one local are lines of ONE local changed block, never one block for each.
 */
function card_blocks_of_the_new_kinds(call: RecordedCall): CardBlockOnRunMap[] {
  const moments_by_kind = new Map<string, RecordedMomentOfAKind[]>();
  for (const moment of call.moments_of_other_kinds) {
    moments_by_kind.set(moment.moment, [...(moments_by_kind.get(moment.moment) ?? []), moment]);
  }
  return [...moments_by_kind.entries()].map(([moment, moments]) => {
    const line_texts = moments.map((one) => lines_of_data_for_a_card(one.data));
    return {
      heading: words_for_the_screen_of_a_moment(moment),
      text: line_texts.join("\n"),
      whether_error: false,
      line_steps: moments.map((one, index) => ({
        text: line_texts[index] ?? "",
        shown_from_step_index: one.step_index,
      })),
    };
  });
}

/* ---------- the code of one call's card (screen §11.10–12, WB21) ---------- */

/** One numbered line of a card's code block: the line's number in the file, and its stored text. */
export type CardCodeLine = { line_number: number; text: string };

/** One marked line of a card's code block: the line it sits on, and the bold words at its end. */
export type CardCodeBand = { line_number: number; words: string };

/**
 * The code of the call whose card is shown (the poll answer's `code_of_the_card_shown`, :1129):
 * the build it was read from, the function's file and first and last line, every line of the
 * function with its number and the stored text, and one band for each recorded moment of the
 * call. When no code can be shown it holds the card's words instead (`words`), and no code block.
 */
export type CodeOfTheCardShown = {
  build?: string;
  file?: string;
  function_first_line?: number;
  function_last_line?: number;
  lines?: CardCodeLine[];
  bands?: CardCodeBand[];
  /** The card's words when it draws no code block: the code was not kept, or only the present code can be shown. */
  words?: string;
};

/** The code record of one build, as `CODE_RECORD_OF_ONE_BUILD` answers it (:776). */
export type CodeRecordForTheCard = {
  file_texts: Array<{ file: string; text: string }>;
  functions: Array<{
    file: string;
    function_name: string;
    class_name: string;
    start_line: number;
    end_line: number;
  }>;
  places?: DevLogPlaceRow[];
};

/** Screen 11.12 (:1840), word for word: a run saved before the workbench kept its code. */
export const THE_CODE_WAS_NOT_KEPT_WORDS = "This attempt ran before the workbench kept its code.";

/** Screen 11.12 (:1840): only the code as it is now can be shown. */
export const THE_FILE_HAS_CHANGED_WORDS =
  "The file has changed since this attempt, so only the code as it is now can be shown.";

/**
 * The fault a gate row switches on to prove its check: the card is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a real poll never does.
 */
export type CardFaultForOneGateRow =
  | "none"
  | "read_the_file_as_it_is_now"
  | "show_file_changed_or_empty_block";

let card_fault_for_the_gate_row: CardFaultForOneGateRow = "none";

export function switch_the_card_fault_for_one_gate_row(fault: CardFaultForOneGateRow): void {
  card_fault_for_the_gate_row = fault;
}

/** The fields a saved mark names, one for each saved change entry. */
function field_names_saved_in(data: Record<string, unknown> | null | undefined): string[] {
  const saved = data?.saved;
  if (saved === undefined || saved === null) {
    return [];
  }
  const entries: unknown[] = Array.isArray(saved) ? saved : [saved];
  const names: string[] = [];
  for (const entry of entries) {
    if (entry && typeof entry === "object") {
      const record = entry as Record<string, unknown>;
      const named = ["field", "field_name_in_product_words", "field_name"].find(
        (key) => typeof record[key] === "string" && String(record[key]),
      );
      names.push(named ? String(record[named]) : one_line_json(entry));
    } else if (typeof entry === "string" && entry) {
      names.push(entry);
    }
  }
  return names;
}

/** The saved change entries of a came-out line, as the saved mark holds them (:381). */
function saved_entries_in(
  data: Record<string, unknown> | null | undefined,
): Array<Record<string, unknown>> {
  const saved = data?.saved;
  if (saved === undefined || saved === null) {
    return [];
  }
  const entries: unknown[] = Array.isArray(saved) ? saved : [saved];
  return entries.filter(
    (entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object",
  );
}

/**
 * "field: old → new", the field, what it was, an arrow, and what it became (screen §7.5). A new
 * row has no old and a deleted row no new (:381), so that side of the arrow is empty.
 */
function changed_line_words_of_a_saved_entry(entry: Record<string, unknown>): string {
  const before = entry.old === undefined ? "" : `${text_of_a_data_value(entry.old)} `;
  const after = entry.new === undefined ? "" : ` ${text_of_a_data_value(entry.new)}`;
  return `${String(entry.field ?? "")}: ${before}→${after}`;
}

/** The card's CHANGED block for one entry (screen §11.9): the field, then from and to what is there. */
function changed_block_words_of_a_saved_entry(entry: Record<string, unknown>): string {
  const lines = [String(entry.field ?? "")];
  if (entry.old !== undefined) {
    lines.push(`  from  ${text_of_a_value_for_a_card(entry.old)}`);
  }
  if (entry.new !== undefined) {
    lines.push(`  to    ${text_of_a_value_for_a_card(entry.new)}`);
  }
  return lines.join("\n");
}

/** The box line of a refused mark: the reason kind, and the owner's words when they differ from it. */
function refusal_line_words(refusal: { rule: string; words: string }): string {
  return refusal.rule === refusal.words ? refusal.rule : `${refusal.rule} · ${refusal.words}`;
}

/**
 * The bands of one call's card (screen 11.11, :1839): "◂ calls N" on the called call's
 * `called_at_line`, "◂ came out" on this call's `left_from_line`, and "◂ changed <field>" on the
 * place line of the call that saved. One band per line: a line that did several things says them
 * in one band, as "◂ calls 8, and came out".
 */
function bands_of_the_card(
  run: RecordedRun,
  call: RecordedCall,
  first_line: number,
  last_line: number,
): CardCodeBand[] {
  const by_line = new Map<number, string[]>();
  const add = (line: number, words: string): void => {
    if (!Number.isFinite(line) || line < first_line || line > last_line) {
      return;
    }
    by_line.set(line, [...(by_line.get(line) ?? []), words]);
  };
  const children_of_the_call = [...run.by_call_id.values()]
    .filter((child) => child.made_by_call_id === call.call_id)
    .sort((left, right) => left.order_under_caller - right.order_under_caller);
  for (const child of children_of_the_call) {
    const called_at = Number(child.went_in_data?.called_at_line ?? 0);
    // The moment's own line when the mark says it, else the place row's line (:1129).
    add(called_at || child.place_line, `◂ calls ${child.call_number}`);
    for (const field of field_names_saved_in(child.came_out_data)) {
      add(child.place_line, `◂ changed ${field}`);
    }
  }
  const left_from = Number(call.came_out_data?.left_from_line ?? 0);
  if (left_from) {
    add(left_from, "◂ came out");
  }
  const saved_by_this_call = field_names_saved_in(call.came_out_data);
  if (saved_by_this_call.length > 0) {
    // The outside call that ran the save: the last call this one made.
    const where_the_save_ran =
      children_of_the_call[children_of_the_call.length - 1]?.place_line ?? call.place_line;
    for (const field of saved_by_this_call) {
      add(where_the_save_ran, `◂ changed ${field}`);
    }
  }
  /* From piece 10.5 each new kind's moment has a band on its place row's line: "◂ changed
     <field>" for a field change, "◂ <words_for_the_screen> <name>" for the others, such as
     "◂ getter read total" (:1839). */
  for (const moment of call.moments_of_other_kinds) {
    const words =
      moment.moment === "field_changed"
        ? `◂ changed ${moment.name}`
        : `◂ ${words_for_the_screen_of_a_moment(moment.moment)} ${moment.name}`;
    add(moment.place_line, words);
  }
  return [...by_line.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([line_number, words]) => ({
      line_number,
      words: words
        .map((one, index) => (index === 0 ? one : `, and ${one.replace(/^◂ /, "")}`))
        .join(""),
    }));
}

/**
 * The code of one call's card, from the stored code record of the attempt's build: the function's
 * file and lines, every line of it numbered with the STORED text, and one band per recorded
 * moment of the call. The file as it is on disk is never read: the record is the code as it was
 * when the attempt ran (WB21, screen 11.12). A run with no record says exactly that its code was
 * not kept, and has no code block.
 */
export function build_code_of_the_card_shown(
  run: RecordedRun,
  call_id: string,
  code_record: CodeRecordForTheCard | undefined,
  options?: { build?: string },
): CodeOfTheCardShown | undefined {
  const call = run.by_call_id.get(call_id);
  if (!call) {
    return undefined;
  }
  const record_has_something =
    Boolean(code_record) &&
    ((code_record!.file_texts?.length ?? 0) > 0 || (code_record!.functions?.length ?? 0) > 0);
  if (!record_has_something) {
    if (card_fault_for_the_gate_row === "show_file_changed_or_empty_block") {
      // The fault: a run with no record is drawn as one whose file changed, with an empty block.
      return { words: THE_FILE_HAS_CHANGED_WORDS, lines: [] };
    }
    // Screen 11.12: no code record, so the card says so and draws no code block.
    return { words: THE_CODE_WAS_NOT_KEPT_WORDS };
  }
  const function_rows = code_record!.functions;
  const function_row =
    function_rows.find(
      (row) =>
        row.function_name === call.function_name &&
        row.class_name === call.class_name &&
        (!call.file_of_the_function || row.file === call.file_of_the_function),
    ) ??
    function_rows.find(
      (row) => row.function_name === call.function_name && row.class_name === call.class_name,
    ) ??
    function_rows.find((row) => row.function_name === call.function_name);
  const file_text = function_row
    ? code_record!.file_texts.find((one) => one.file === function_row.file)?.text
    : undefined;
  if (!function_row || file_text === undefined) {
    // The record is there but not this function's code: only the code as it is now can be shown.
    return { words: THE_FILE_HAS_CHANGED_WORDS };
  }
  /* The fault: the function's lines are taken from the place table the run carries (the file as
     the run reads it now) instead of the stored function row of the build. */
  const read_the_file_as_it_is_now =
    card_fault_for_the_gate_row === "read_the_file_as_it_is_now" && call.place_line > 0;
  const first_line = read_the_file_as_it_is_now ? call.place_line : function_row.start_line;
  const last_line = read_the_file_as_it_is_now ? call.place_line : function_row.end_line;
  return {
    build: String(options?.build ?? ""),
    file: function_row.file,
    function_first_line: first_line,
    function_last_line: last_line,
    lines: file_text
      .split("\n")
      .slice(first_line - 1, last_line)
      .map((text, index) => ({ line_number: first_line + index, text })),
    bands: bands_of_the_card(run, call, first_line, last_line),
  };
}

/** The code of one call, to hang on its box: the call, and the card built for it. */
export type CardOfOneCallForLayout = { call_id: string; code: CodeOfTheCardShown };

/** The call where the error happened: the first, in step order, to end with an error. */
function call_where_error_started(calls: readonly RecordedCall[]): string | null {
  let first: RecordedCall | null = null;
  for (const call of calls) {
    if (call.whether_threw && call.ended_step_index !== null) {
      if (!first || call.ended_step_index < (first.ended_step_index ?? Infinity)) {
        first = call;
      }
    }
  }
  return first ? first.call_id : null;
}

/** Build the run page's map from one attempt's record (screen §6–11). */
export function build_call_tree_layout_from_dev_log_lines(
  lines: readonly DevLogLineForLayout[],
): CallTreeLayoutModel {
  const run = read_recorded_run_from_dev_log_lines(lines);
  return build_run_map_layout_from_recorded_run(run);
}

export function build_run_map_layout_from_recorded_run(
  run: RecordedRun,
  options?: {
    whether_live?: boolean;
    pile_when_more_than?: number;
    whether_a_box_grows_for_its_name?: boolean;
    /** The card of one call is shown: its code is built and hung on its box. */
    card_of_one_call?: CardOfOneCallForLayout;
    /** More than one card is shown (pinned and following): each call's code hangs on its box. */
    cards_of_calls?: readonly CardOfOneCallForLayout[];
  },
): CallTreeLayoutModel {
  const g = RUN_MAP_GEOMETRY;
  const whether_live = options?.whether_live === true;
  const whether_a_box_grows_for_its_name = options?.whether_a_box_grows_for_its_name === true;
  const error_started_at = call_where_error_started(run.calls_in_tree_order);
  const roots = drawn_box_tree(run.roots, options?.pile_when_more_than ?? PILE_WHEN_MORE_THAN);
  const rows = assign_rows_by_the_placement_rule(roots);
  const ordered = boxes_in_tree_order(roots);
  let deepest = 0;
  for (const node of ordered) {
    deepest = Math.max(deepest, node.depth);
  }
  /* Areas: runs of boxes, in tree order, that stay in one part. Leaving a part and
     coming back makes a second area with the same name (§7.17). An area is drawn behind the boxes
     of its own part only (§7.14): when taking the next box would stretch the area's rectangle over
     a box of another part, that box starts a new area. Cells are columns (depth) and rows. */
  /* The boxes grouped once by part, each part in depth order: a run of one part has no other
     part to cover, so its test is nothing at all, and for another part only the boxes whose
     depth is inside the rectangle are looked at (found by a binary search, never a walk over
     every box). */
  const boxes_by_part = new Map<string, DrawnBoxNode[]>();
  for (const node of ordered) {
    const boxes = boxes_by_part.get(node.head.part) ?? [];
    boxes.push(node);
    boxes_by_part.set(node.head.part, boxes);
  }
  for (const boxes of boxes_by_part.values()) {
    boxes.sort((left, right) => left.depth - right.depth || left.row - right.row);
  }
  const would_cover_another_part = (cells: {
    low_depth: number;
    high_depth: number;
    low_row: number;
    high_row: number;
    part: string;
  }): boolean => {
    for (const [part, boxes] of boxes_by_part) {
      if (part === cells.part) {
        continue;
      }
      let low = 0;
      let high = boxes.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (boxes[middle]!.depth < cells.low_depth) {
          low = middle + 1;
        } else {
          high = middle;
        }
      }
      for (let index = low; index < boxes.length && boxes[index]!.depth <= cells.high_depth; index += 1) {
        const other = boxes[index]!;
        if (other.row >= cells.low_row && other.row <= cells.high_row) {
          return true;
        }
      }
    }
    return false;
  };
  const groups: Array<{
    part: string;
    nodes: DrawnBoxNode[];
    low_depth: number;
    high_depth: number;
    low_row: number;
    high_row: number;
  }> = [];
  for (const node of ordered) {
    const last = groups[groups.length - 1];
    /* The group's own box of cells is kept as it grows, never worked out again from every node. */
    const cells = last
      ? {
          low_depth: Math.min(last.low_depth, node.depth),
          high_depth: Math.max(last.high_depth, node.depth),
          low_row: Math.min(last.low_row, node.row),
          high_row: Math.max(last.high_row, node.row),
          part: last.part,
        }
      : undefined;
    if (last && last.part === node.head.part && cells && !would_cover_another_part(cells)) {
      last.nodes.push(node);
      last.low_depth = cells.low_depth;
      last.high_depth = cells.high_depth;
      last.low_row = cells.low_row;
      last.high_row = cells.high_row;
    } else {
      groups.push({
        part: node.head.part,
        nodes: [node],
        low_depth: node.depth,
        high_depth: node.depth,
        low_row: node.row,
        high_row: node.row,
      });
    }
  }

  /* §7.22: rows are spaced so boxes never touch, with extra room above the first box of an area
     for the area's name. The first row already has it; each later row where an area begins gets
     one more area-name height, and the room a grown name needs when zoomed out, so an area's name
     never lies over the area above it. (The part-14
     picture adds the room only once, at the top; the words win.) */
  const area_start_rows = [...new Set(groups.map((group) => group.nodes[0]!.row))]
    .filter((row) => row > 0)
    .sort((a, b) => a - b);
  const room_above_one_area = g.area_label + g.area_name_room_when_zoomed_out;
  /* The gap before a column widens when a crossing line arrives in that column, so the line is
     long enough for its words. Columns stay aligned down the whole map (§7.20). */
  const columns_a_crossing_arrives_in = new Set<number>();
  for (const node of ordered) {
    for (const child of node.children) {
      if (crossing_words_between_parts(node.head.part, child.head.part)) {
        columns_a_crossing_arrives_in.add(child.depth);
      }
    }
  }
  const gap_before_column = (depth: number) =>
    columns_a_crossing_arrives_in.has(depth) ? g.crossing_column_gap : g.column_gap;
  /* Each column's left edge once: the columns are the same down the whole map, so a box's x is a
     lookup, not a walk over every column before it. */
  const left_by_column: number[] = [g.margin + g.node_space];
  for (let column = 1; column <= deepest; column += 1) {
    left_by_column[column] = left_by_column[column - 1]! + g.column_width + gap_before_column(column);
  }
  const x_of = (node: DrawnBoxNode) => left_by_column[node.depth]!;
  /* Every box has the same width and height, tall enough for a name on three lines: a name wraps
     and is never cut off, and no box grows for its own name (screen §7.4, MAP3). */
  const height_a_box_needs_for_its_name = (name: string): number => {
    // At the box's inner width, in the page's fixed-width type of 12.5px, a name takes this many lines.
    const characters_per_line = Math.max(1, Math.floor((g.column_width - 16) / (12.5 * 0.62)));
    const lines = Math.max(1, Math.ceil(name.length / characters_per_line));
    // The box's other content (number row, margins, moments) keeps its room; the name's lines are added.
    const room_for_the_rest_of_the_box = 96;
    return room_for_the_rest_of_the_box + lines * Math.ceil(12.5 * 1.25);
  };
  const height_of_node = (node: DrawnBoxNode) =>
    whether_a_box_grows_for_its_name
      ? Math.max(g.box_height, height_a_box_needs_for_its_name(node.head.function_name))
      : g.box_height;
  const row_gap = g.row_step - g.box_height;
  /* Each row's tallest box and top edge once: a box's y is a lookup, not a walk over every row
     and every box before it. */
  const tallest_by_row: number[] = Array.from({ length: rows }, () => g.box_height);
  for (const node of ordered) {
    tallest_by_row[node.row] = Math.max(tallest_by_row[node.row]!, height_of_node(node));
  }
  const top_by_row: number[] = [];
  {
    let top = g.margin + g.area_label;
    let area_starts_met = 0;
    let next_area_start = 0;
    for (let row = 0; row < rows; row += 1) {
      while (next_area_start < area_start_rows.length && area_start_rows[next_area_start]! <= row) {
        area_starts_met += 1;
        next_area_start += 1;
      }
      top_by_row[row] = top + room_above_one_area * area_starts_met;
      top += tallest_by_row[row]! + row_gap;
    }
  }
  const y_of = (node: DrawnBoxNode) => top_by_row[node.row] ?? g.margin + g.area_label;

  const world_width =
    ordered.length === 0
      ? 0
      : left_by_column[deepest]! + g.column_width + g.margin;
  let stacked_rows_height = 0;
  for (let row = 0; row < rows; row += 1) {
    stacked_rows_height += tallest_by_row[row]! + (row < rows - 1 ? row_gap : 0);
  }
  const world_height =
    ordered.length === 0
      ? 0
      : g.margin * 2 + g.area_label + stacked_rows_height + room_above_one_area * area_start_rows.length;

  const parent_of = new Map<string, DrawnBoxNode>();
  for (const node of ordered) {
    for (const child of node.children) {
      parent_of.set(child.box_id, node);
    }
  }

  /* While live, a call is alive from going in until coming out. It is working when none of the
     calls it made is alive, and waiting when one is (§8.5–8). */
  const alive = (node: DrawnBoxNode) => node.members.some((m) => m.ended_step_index === null);
  const live_state_of = (node: DrawnBoxNode): RunMapBox["live_state"] => {
    if (!whether_live || !alive(node)) {
      return null;
    }
    return node.children.some(alive) ? "waiting" : "working";
  };

  const boxes: RunMapBox[] = ordered.map((node) => {
    const parent = parent_of.get(node.box_id);
    const last = node.members[node.members.length - 1]!;
    const ended_step_index =
      node.members.length > 1
        ? node.members.every((m) => m.ended_step_index !== null)
          ? Math.max(...node.members.map((m) => m.ended_step_index ?? 0))
          : null
        : last.ended_step_index;
    const full_name = node.head.class_name
      ? `${node.head.class_name}.${node.head.function_name}`
      : node.head.function_name;
    const where_parts: string[] = [];
    if (node.head.where_line && node.head.where_line !== "0") {
      where_parts.push(`line ${node.head.where_line}`);
    }
    where_parts.push(who_made_it_words(node, run.by_call_id));
    return {
      box_id: node.box_id,
      call_number: node.head.call_number,
      number_label: number_label_for(node),
      class_name: node.head.class_name,
      function_name: node.head.function_name,
      part: node.head.part,
      program: node.head.program,
      x: x_of(node),
      y: y_of(node),
      width: g.column_width,
      height: height_of_node(node),
      whether_crossing: Boolean(parent && parent.head.part !== node.head.part),
      whether_pile: node.members.length > 1,
      pile_size: node.members.length,
      whether_threw: node.members.some((m) => m.whether_threw),
      whether_error_started_here: node.members.some((m) => m.call_id === error_started_at),
      whether_refused: node.members.some((m) => m.refusal !== null),
      moments: moments_for_box(node),
      ending: ending_for_box(node, run),
      pile_words: node.members.length > 1 ? `called ${node.members.length} times in a row` : "",
      member_call_ids: node.members.map((m) => m.call_id),
      live_state: live_state_of(node),
      went_in_step_index: node.head.went_in_step_index,
      ended_step_index,
      card_full_name: full_name,
      card_where_words: where_parts.join(" · "),
      card_blocks: card_blocks_for_box(node, run),
    };
  });
  for (const card_of_one_call of [
    ...(options?.card_of_one_call ? [options.card_of_one_call] : []),
    ...(options?.cards_of_calls ?? []),
  ]) {
    // Only the box of each call whose card is shown carries its code (:1129).
    const box_of_the_card = boxes.find((box) =>
      box.member_call_ids.includes(card_of_one_call.call_id),
    );
    if (box_of_the_card) {
      box_of_the_card.card_code = card_of_one_call.code;
    }
  }

  /* Lines: from the middle of the caller's right edge to the called box's left edge,
     level with its function name; a smooth curve that leaves and arrives level (§7.8–10). */
  const edges: RunMapEdge[] = [];
  for (const node of ordered) {
    const parent = parent_of.get(node.box_id);
    if (!parent) {
      continue;
    }
    const x1 = x_of(parent) + g.column_width;
    const y1 = y_of(parent) + height_of_node(parent) / 2;
    const x2 = x_of(node) - 10;
    const y2 = y_of(node) + 32;
    const bend = (x2 - x1) / 2;
    const crossing_words = crossing_words_between_parts(parent.head.part, node.head.part);
    edges.push({
      from_box_id: parent.box_id,
      to_box_id: node.box_id,
      path_d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
      whether_crossing: Boolean(crossing_words),
      crossing_words,
      // The words end just before the arrowhead and sit just above the line's last, level
      // stretch, wrapping upward inside the widened gap (§7.13).
      label_left: x2 - 6 - g.crossing_label_width,
      label_bottom: y2 - 6,
      label_width: g.crossing_label_width,
    });
  }

  const areas: RunMapArea[] = groups.map((group) => {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const node of group.nodes) {
      left = Math.min(left, x_of(node));
      top = Math.min(top, y_of(node));
      right = Math.max(right, x_of(node) + g.column_width);
      bottom = Math.max(bottom, y_of(node) + height_of_node(node));
    }
    const described = describe_part_for_map_area(group.part);
    return {
      first_box_id: group.nodes[0]!.box_id,
      part_name: described.part_name,
      kind_words: described.kind_words,
      whether_tend: described.whether_tend,
      left: left - g.area_pad,
      top: top - g.area_pad - g.area_label,
      width: right - left + g.area_pad * 2,
      height: bottom - top + g.area_pad * 2 + g.area_label,
    };
  });

  /* The input and output nodes sit left of the first call (§7.27–28, try_11a). */
  let input_and_output: RunMapInputAndOutput | null = null;
  const first = roots[0];
  if (first) {
    const first_x = x_of(first);
    const first_y = y_of(first);
    const node_left = g.margin + 6;
    const input_y = first_y + 32;
    const output_y = first_y + height_of_node(first) + 96;
    const whole = whole_input_and_output_of_run(run);
    input_and_output = {
      node_left,
      input_top: input_y - 32,
      output_top: output_y - 32,
      input_arrow_d: `M ${node_left + 134} ${input_y} L ${first_x - 10} ${input_y}`,
      output_arrow_d: `M ${first_x} ${first_y + height_of_node(first) - 16} C ${first_x - 70} ${first_y + height_of_node(first) - 16}, ${node_left + 190} ${output_y}, ${node_left + 136} ${output_y}`,
      input_peek_text: peek_of(whole.input),
      output_peek_text: peek_of(whole.output),
      input_whole_text: whole.input,
      output_whole_text: whole.output,
      program: first.head.program,
      first_call_ended_step_index: first.head.ended_step_index,
      output_comes_at_words:
        first.head.ended_step_index === null
          ? null
          : `Call ${first.head.call_number} comes out at step ${first.head.ended_step_index + 1}.`,
    };
  }

  const box_of_call = new Map<string, string>();
  for (const node of ordered) {
    for (const member of node.members) {
      box_of_call.set(member.call_id, node.box_id);
    }
  }
  const steps: WalkStepOnMap[] = run.steps.map((step, index) => ({
    ...step,
    box_id: box_of_call.get(step.call_id) ?? step.call_id,
    words: `Step ${index + 1}: call ${step.call_number} ${step.kind}.`,
  }));

  return {
    layout_version: 2,
    world_width,
    world_height,
    boxes,
    edges,
    areas,
    input_and_output,
    steps,
  };
}

/* ---------- the tiny picture on a home tile (screen §3.25, try_13_home_shared.js) ---------- */

export type HomeTinyPicture = {
  view_box_width: number;
  view_box_height: number;
  box_width: number;
  box_height: number;
  line_paths: string[];
  boxes: Array<{ x: number; y: number; whether_failed: boolean }>;
  input_dot: { cx: number; cy: number; r: number; line_d: string };
  /** Absent while the run is still running. */
  output_dot: { cx: number; cy: number; r: number; line_d: string } | null;
};

/**
 * The run's map, made small: calls are small white rectangles joined by thin lines; a filled
 * dot at the left is the input, a hollow dot under it the output. Same path, same picture.
 */
export function build_home_tiny_picture_from_dev_log_lines(
  lines: readonly DevLogLineForLayout[],
  whether_still_running: boolean,
): HomeTinyPicture | null {
  const run = read_recorded_run_from_dev_log_lines(lines);
  const ordered = boxes_in_tree_order(drawn_box_tree(run.roots));
  if (ordered.length === 0) {
    return null;
  }
  const error_started_at = call_where_error_started(run.calls_in_tree_order);
  const BOX_W = 26;
  const BOX_H = 8;
  const COL = 36;
  const ROW = 12;
  const LEFT = 22;
  const TOP = 6;
  const depths = ordered.map((node) => node.depth);
  const rows: number[] = [];
  let row = 0;
  depths.forEach((depth, index) => {
    if (index > 0 && depth <= depths[index - 1]!) {
      row += 1;
    }
    rows.push(row);
  });
  const columns = Math.max(...depths) + 1;
  const width = LEFT + columns * COL + 4;
  const height = Math.max(TOP + (row + 1) * ROW + 4, 46);
  const x = (index: number) => LEFT + depths[index]! * COL;
  const y = (index: number) => TOP + rows[index]! * ROW;
  const line_paths: string[] = [];
  const boxes: HomeTinyPicture["boxes"] = [];
  depths.forEach((depth, index) => {
    if (index > 0) {
      let parent = index - 1;
      while (parent > 0 && depths[parent] !== depth - 1) {
        parent -= 1;
      }
      line_paths.push(
        `M ${x(parent) + BOX_W} ${y(parent) + BOX_H / 2} C ${x(parent) + BOX_W + 5} ${y(parent) + BOX_H / 2}, ${x(index) - 5} ${y(index) + BOX_H / 2}, ${x(index)} ${y(index) + BOX_H / 2}`,
      );
    }
    boxes.push({
      x: x(index),
      y: y(index),
      // "The call where an error happened is filled dark" (§3.25): only where it started.
      whether_failed: ordered[index]!.members.some((member) => member.call_id === error_started_at),
    });
  });
  const middle = TOP + BOX_H / 2;
  return {
    view_box_width: width,
    view_box_height: height,
    box_width: BOX_W,
    box_height: BOX_H,
    line_paths,
    boxes,
    input_dot: { cx: 9, cy: middle, r: 4.5, line_d: `M 13.5 ${middle} L ${LEFT} ${middle}` },
    output_dot: whether_still_running
      ? null
      : {
          cx: 9,
          cy: middle + 16,
          r: 4.5,
          line_d: `M ${LEFT} ${TOP + BOX_H} C ${LEFT - 4} ${TOP + BOX_H + 6}, 16 ${middle + 16}, 13.5 ${middle + 16}`,
        },
  };
}

/** How many calls a run made (screen §3.23 "8 calls"). */
export function count_calls_in_dev_log_lines(lines: readonly DevLogLineForLayout[]): number {
  return read_recorded_run_from_dev_log_lines(lines).calls_in_tree_order.length;
}

/* ---------- compare: one shared map for several attempts of one thing (screen §5) ---------- */

export type CompareMarkKind =
  | "data_differs"
  | "called_only_in_this_attempt"
  | "not_called_in_this_attempt";

/** One line of a box as one attempt shows it in compare; `differs` marks it (§5.7). */
export type CompareMomentLine = MomentLineOnBox & {
  whether_differs: boolean;
  /** The part of the value that differs, with "…" before it (§5.7); the whole text when nothing matches. */
  differing_part_text: string;
};

/** What one shared box shows when one attempt is flipped to (§5.4). */
/** One line of a card in compare, marked when it differs from the same line in another attempt (§5.6). */
export type CompareCardLine = { text: string; whether_differs: boolean };

export type CompareCardBlock = {
  heading: string;
  whether_error: boolean;
  lines: CompareCardLine[];
};

export type CompareBoxForOneAttempt = {
  present: boolean;
  number_label: string;
  /** The program of this attempt's call in the box: its value numbers are counted within it (DL36). */
  program: string;
  /** For a pile: how many of its calls this attempt made, "called 4 times in a row" (§9.10). */
  pile_words: string;
  moments: CompareMomentLine[];
  ending: EndingLineOnBox | null;
  card_blocks: CompareCardBlock[];
  whether_threw: boolean;
  whether_refused: boolean;
  mark: CompareMarkKind | null;
};

/** The input or the output of one attempt in compare: whole, a line at a time, and whether it differs (§5.6–7). */
export type CompareInputOrOutput = {
  /** The program of this attempt's call 1, whose text this is (DL36). */
  program: string;
  peek_text: string;
  lines: CompareCardLine[];
  whether_differs: boolean;
};

export type CompareAttemptBoxContents = {
  recording_key: string;
  boxes_by_shared_box_id: Record<string, CompareBoxForOneAttempt>;
  input: CompareInputOrOutput;
  output: CompareInputOrOutput;
  /** The input and output arrows of this attempt: to and from the box of its own call 1, which may
     not be the shared map's first box when the attempts began with different functions (§5.9: no arrow leads to an outline). */
  input_arrow_d: string | null;
  output_arrow_d: string | null;
};

/** The arrows between the input and output nodes and one box, wherever that box sits. */
function input_and_output_arrows_to_box(
  io: RunMapInputAndOutput,
  box: { x: number; y: number; height: number },
): { input_arrow_d: string; output_arrow_d: string } {
  const x1 = io.node_left + 134;
  const y1 = io.input_top + 32;
  const x2 = box.x - 10;
  const y2 = box.y + 32;
  const bend = (x2 - x1) / 2;
  const input_arrow_d =
    y1 === y2 ? `M ${x1} ${y1} L ${x2} ${y2}` : `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
  const out_y = io.output_top + 32;
  const from_y = box.y + box.height - 16;
  const output_arrow_d = `M ${box.x} ${from_y} C ${box.x - 70} ${from_y}, ${io.node_left + 190} ${out_y}, ${io.node_left + 136} ${out_y}`;
  return { input_arrow_d, output_arrow_d };
}

/** A card's blocks as keyed lines: the nth block under one heading, then the line within it. */
function keyed_card_lines(blocks: readonly CardBlockOnRunMap[]): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Map<string, number>();
  for (const block of blocks) {
    const nth = seen.get(block.heading) ?? 0;
    seen.set(block.heading, nth + 1);
    block.text.split("\n").forEach((line, index) => out.set(`${block.heading}#${nth}#${index}`, line));
  }
  return out;
}

/** Marks each line that is not the same, at the same place, in every other attempt it is compared with. */
function mark_card_lines(
  mine: readonly CardBlockOnRunMap[],
  theirs: ReadonlyArray<readonly CardBlockOnRunMap[]>,
  whether_to_mark: boolean,
): CompareCardBlock[] {
  const their_lines = theirs.map(keyed_card_lines);
  const seen = new Map<string, number>();
  return mine.map((block) => {
    const nth = seen.get(block.heading) ?? 0;
    seen.set(block.heading, nth + 1);
    return {
      heading: block.heading,
      whether_error: block.whether_error,
      lines: block.text.split("\n").map((text, index) => ({
        text,
        whether_differs:
          whether_to_mark && their_lines.some((lines) => lines.get(`${block.heading}#${nth}#${index}`) !== text),
      })),
    };
  });
}

function compare_input_or_output(
  mine: string,
  theirs: readonly string[],
  whether_to_mark: boolean,
  program: string,
): CompareInputOrOutput {
  const their_lines = theirs.map((text) => text.split("\n"));
  const lines = mine === "" ? [] : mine.split("\n");
  return {
    program,
    peek_text: peek_of(mine),
    lines: lines.map((text, index) => ({
      text,
      whether_differs: whether_to_mark && their_lines.some((other) => other[index] !== text),
    })),
    whether_differs: whether_to_mark && theirs.some((text) => text !== mine),
  };
}

type SlotCall = { slot_id: string; call: RecordedCall };

/** Slot of a call: its caller's slot, its function, and its order among that caller's calls to that function (§5.3). */
function slots_of_run(run: RecordedRun): Map<string, SlotCall> {
  const out = new Map<string, SlotCall>();
  const visit = (calls: RecordedCall[], parent_slot: string) => {
    const seen = new Map<string, number>();
    for (const call of calls) {
      const order = seen.get(call.function_name) ?? 0;
      seen.set(call.function_name, order + 1);
      const slot_id = `${parent_slot}/${call.function_name}#${order}`;
      out.set(slot_id, { slot_id, call });
      visit(call.children, slot_id);
    }
  };
  visit(run.roots, "");
  return out;
}

function lines_of_call(call: RecordedCall, run: RecordedRun): { moments: MomentLineOnBox[]; ending: EndingLineOnBox | null } {
  const node: DrawnBoxNode = { box_id: call.call_id, head: call, members: [call], children: [], depth: 0, row: 0 };
  return { moments: moments_for_box(node), ending: ending_for_box(node, run) };
}

function differing_part(mine: string, theirs: string): string {
  let same = 0;
  while (same < mine.length && same < theirs.length && mine[same] === theirs[same]) {
    same += 1;
  }
  return same === 0 ? mine : `…${mine.slice(same)}`;
}

function ending_text(ending: EndingLineOnBox | null): string {
  if (!ending) {
    return "";
  }
  return ending.kind === "never_came_out" ? "never came out" : `${ending.kind}: ${ending.text}`;
}

/**
 * Match calls across attempts by the same caller and the same function, in the order the
 * caller made them, never by call number (§5.3). The shared map is placed by the same rule
 * as the run page, over the union of every attempt's calls. Each attempt is compared with the
 * first one selected; the first one carries the marks too, so both sides of a difference show (§5.10).
 */
export function build_compare_shared_layout_and_attempt_contents(
  lines_by_recording_key: Record<string, readonly DevLogLineForLayout[]>,
  list_of_recording_keys_in_flip_order: string[],
  which_recording_key_is_baseline: string,
  options?: { whether_to_mark: boolean },
): {
  shared_layout: CallTreeLayoutModel;
  attempts: CompareAttemptBoxContents[];
} {
  const whether_to_mark = options?.whether_to_mark !== false;
  const runs = new Map<string, RecordedRun>();
  const slots_by_key = new Map<string, Map<string, SlotCall>>();
  for (const key of list_of_recording_keys_in_flip_order) {
    const run = read_recorded_run_from_dev_log_lines(lines_by_recording_key[key] ?? []);
    runs.set(key, run);
    slots_by_key.set(key, slots_of_run(run));
  }
  const baseline_key = slots_by_key.has(which_recording_key_is_baseline)
    ? which_recording_key_is_baseline
    : list_of_recording_keys_in_flip_order[0] ?? "";

  /* The union tree: every slot any attempt filled, placed under its caller's slot,
     in the order the slot first appears, the first attempt read first. */
  const union_calls = new Map<string, RecordedCall>();
  const ordered_keys = [baseline_key, ...list_of_recording_keys_in_flip_order.filter((k) => k !== baseline_key)];
  let next_number = 1;
  const union_roots: RecordedCall[] = [];
  for (const key of ordered_keys) {
    for (const { slot_id, call } of slots_by_key.get(key)?.values() ?? []) {
      if (union_calls.has(slot_id)) {
        continue;
      }
      const parent_slot = slot_id.slice(0, slot_id.lastIndexOf("/"));
      const shared: RecordedCall = {
        ...call,
        call_id: slot_id,
        call_number: next_number++,
        made_by_call_id: parent_slot,
        changes: [],
        refusal: null,
        whether_threw: false,
        went_in_step_index: 0,
        ended_step_index: 0,
        children: [],
        depth: 0,
      };
      union_calls.set(slot_id, shared);
      const parent = parent_slot ? union_calls.get(parent_slot) : undefined;
      if (parent) {
        shared.order_under_caller = parent.children.length;
        parent.children.push(shared);
      } else {
        shared.order_under_caller = union_roots.length;
        union_roots.push(shared);
      }
    }
  }
  const union_run: RecordedRun = {
    roots: union_roots,
    calls_in_tree_order: [...union_calls.values()],
    by_call_id: union_calls,
    steps: [],
    whether_run_ended: true,
    run_outcome: null,
    run_error_message: null,
    run_ended_at_ms: null,
    last_record_at_ms: null,
  };
  const shared_layout = build_run_map_layout_from_recorded_run(union_run);
  // The shared map's own words are the union's: a box shows each attempt's words when flipped to.
  for (const box of shared_layout.boxes) {
    box.moments = [];
    box.ending = null;
    box.card_blocks = [];
    box.whether_threw = false;
    box.whether_error_started_here = false;
    box.whether_refused = false;
  }
  shared_layout.steps = [];

  type BoxLines = { present: boolean; program: string; numbers: number[]; moments: MomentLineOnBox[]; ending: EndingLineOnBox | null; card_blocks: CardBlockOnRunMap[]; whether_threw: boolean; whether_refused: boolean };
  const lines_for = (key: string, member_slot_ids: string[]): BoxLines => {
    const slots = slots_by_key.get(key);
    const run = runs.get(key)!;
    const here = member_slot_ids.map((id) => slots?.get(id)).filter((x): x is SlotCall => Boolean(x));
    if (here.length === 0) {
      return { present: false, program: "", numbers: [], moments: [], ending: null, card_blocks: [], whether_threw: false, whether_refused: false };
    }
    if (member_slot_ids.length > 1) {
      return {
        present: true,
        program: here[0]!.call.program,
        numbers: here.map((h) => h.call.call_number),
        moments: [],
        ending: null,
        card_blocks: [],
        whether_threw: here.some((h) => h.call.whether_threw),
        whether_refused: here.some((h) => h.call.refusal !== null),
      };
    }
    const call = here[0]!.call;
    const node: DrawnBoxNode = { box_id: call.call_id, head: call, members: [call], children: [], depth: 0, row: 0 };
    const { moments, ending } = lines_of_call(call, run);
    return {
      present: true,
      program: call.program,
      numbers: [call.call_number],
      moments,
      ending,
      card_blocks: card_blocks_for_box(node, run),
      whether_threw: call.whether_threw,
      whether_refused: call.refusal !== null,
    };
  };
  // A pile's data is how many times it was called; a single call's data is its lines.
  const signature = (lines: BoxLines) =>
    one_line_json([lines.numbers.length, lines.moments.map((m) => [m.label, m.text]), ending_text(lines.ending)]);

  const others_of = (key: string) =>
    key === baseline_key ? list_of_recording_keys_in_flip_order.filter((k) => k !== baseline_key) : [baseline_key];

  const attempts: CompareAttemptBoxContents[] = list_of_recording_keys_in_flip_order.map((recording_key) => {
    const boxes_by_shared_box_id: Record<string, CompareBoxForOneAttempt> = {};
    for (const box of shared_layout.boxes) {
      const mine = lines_for(recording_key, box.member_call_ids);
      const theirs = others_of(recording_key).map((key) => lines_for(key, box.member_call_ids));
      const theirs_present = theirs.filter((t) => t.present);
      let mark: CompareMarkKind | null = null;
      if (whether_to_mark && theirs.length > 0) {
        if (!mine.present && theirs.some((t) => t.present)) {
          mark = "not_called_in_this_attempt";
        } else if (mine.present && theirs.some((t) => !t.present)) {
          mark = "called_only_in_this_attempt";
        } else if (mine.present && theirs.some((t) => t.present && signature(t) !== signature(mine))) {
          mark = "data_differs";
        }
      }
      const moments: CompareMomentLine[] = mine.moments.map((line) => {
        const other_texts = theirs
          .filter((t) => t.present)
          .map((t) => t.moments.find((m) => m.label === line.label)?.text);
        const differing_from = other_texts.find((text) => text !== line.text);
        const whether_differs = mark === "data_differs" && other_texts.some((text) => text !== line.text);
        return {
          ...line,
          whether_differs,
          differing_part_text: whether_differs ? differing_part(line.text, differing_from ?? "") : line.text,
        };
      });
      const numbers = mine.numbers;
      boxes_by_shared_box_id[box.box_id] = {
        present: mine.present,
        number_label:
          numbers.length > 1 ? `${numbers[0]} to ${numbers[numbers.length - 1]}` : numbers.length === 1 ? String(numbers[0]) : "",
        program: mine.program,
        pile_words: box.member_call_ids.length > 1 && numbers.length > 0 ? `called ${numbers.length} times in a row` : "",
        moments,
        ending: mine.ending,
        card_blocks: mark_card_lines(
          mine.card_blocks,
          theirs_present.map((t) => t.card_blocks),
          whether_to_mark && mine.present,
        ),
        whether_threw: mine.whether_threw,
        whether_refused: mine.whether_refused,
        mark,
      };
    }
    // The box that holds this attempt's own call 1 (the first call of its run).
    const first_call = runs.get(recording_key)!.roots[0];
    const first_slot = first_call
      ? [...(slots_by_key.get(recording_key)?.values() ?? [])].find((slot) => slot.call === first_call)?.slot_id
      : undefined;
    const first_box = first_slot
      ? shared_layout.boxes.find((box) => box.member_call_ids.includes(first_slot))
      : undefined;
    const arrows =
      first_box && shared_layout.input_and_output
        ? input_and_output_arrows_to_box(shared_layout.input_and_output, first_box)
        : null;
    const whole = whole_input_and_output_of_run(runs.get(recording_key)!);
    const their_whole = others_of(recording_key).map((key) => whole_input_and_output_of_run(runs.get(key)!));
    const program_of_call_one = runs.get(recording_key)!.roots[0]?.program ?? "";
    return {
      recording_key,
      boxes_by_shared_box_id,
      input: compare_input_or_output(whole.input, their_whole.map((w) => w.input), whether_to_mark, program_of_call_one),
      output: compare_input_or_output(whole.output, their_whole.map((w) => w.output), whether_to_mark, program_of_call_one),
      input_arrow_d: arrows?.input_arrow_d ?? null,
      output_arrow_d: arrows?.output_arrow_d ?? null,
    };
  });

  return { shared_layout, attempts };
}
