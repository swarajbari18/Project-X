import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

export type RowWithDisplayLineNumber = DevLogLineRow & {
  display_line_number: number;
};

export type WhichDisplayAssignmentPathRan =
  | "fast_tail_append"
  | "shift_on_insert"
  | "fallback_renumber_whole_bucket";

/**
 * What a storage must do to the numbers it holds, and nothing more. A storage applies exactly this
 * plan and never rewrites rows the plan does not name.
 *
 * - `tail_append`: every incoming row comes after every held row. The incoming rows are stored
 *   with the numbers given; no held row changes.
 * - `shift_on_insert`: for each incoming row, in the order given (ascending rank), make room at
 *   rank `rank_k` by moving every held row numbered `rank_k` or higher up by one, then store the
 *   row at `rank_k`. Held rows numbered below the smallest rank are never touched.
 * - `renumber_the_rows_whose_number_changes`: the incoming rows change the order of rows already
 *   numbered, or shifting would touch more rows than the bucket holds. Only the held rows listed
 *   change number; the incoming rows are stored with the final numbers given.
 */
export type PlanForTheHeldDisplayNumbers =
  | { kind: "tail_append"; incoming_rows_with_their_numbers: RowWithDisplayLineNumber[] }
  | {
      kind: "shift_on_insert";
      insertions_in_ascending_rank_order: Array<{ rank_k: number; row: RowWithDisplayLineNumber }>;
    }
  | {
      kind: "renumber_the_rows_whose_number_changes";
      held_rows_whose_number_changes: Array<{
        program: string;
        number: number;
        number_before: number;
        number_after: number;
      }>;
      incoming_rows_with_their_numbers: RowWithDisplayLineNumber[];
    };

export type DisplayLineNumberAssignmentOutcome = {
  which_assignment_path_ran: WhichDisplayAssignmentPathRan;
  /** Full bucket after assignment, ordered by display_line_number ascending. */
  all_rows_in_display_order: RowWithDisplayLineNumber[];
  newly_assigned_incoming_count: number;
  /** What the storage applies to its held numbers; see the type. */
  plan_for_the_held_display_numbers: PlanForTheHeldDisplayNumbers;
};

/** One line's place in the bucket: the identity is (`program`, `number`) of table 1.2. */
export function row_identity_key(row: { program: string; number: number }): string {
  return `${row.program}\u0000${row.number}`;
}

/** The number after the last "-" in a call id, as a number; 0 when it has none. */
export function number_after_the_last_dash_in_a_call_id(call_id: string): number {
  const after_the_last_dash = call_id.slice(call_id.lastIndexOf("-") + 1);
  const number = Number(after_the_last_dash);
  return Number.isFinite(number) ? number : 0;
}

function compare_two_call_ids_as_plain_text(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function position_as_number(position: string): number {
  const number = Number(position);
  return Number.isFinite(number) ? number : 0;
}

/** A call's own place: who made it, at which position, read from its opening line. */
type CallMeta = { called_by: string; position: number };

function is_an_opening_moment(moment: string): boolean {
  return moment === "function_went_in" || moment === "outside_call_went_in";
}

function is_a_closing_moment(moment: string): boolean {
  return moment === "function_came_out" || moment === "outside_call_came_out";
}

/**
 * One call's lines in DL11 order: by position, and for the same position by the program's line
 * number (which is the order they were made). An opening line comes before other lines at the
 * same position, a closing line after them.
 */
function sort_lines_of_one_call(rows: DevLogLineRow[]): DevLogLineRow[] {
  return [...rows].sort((a, b) => {
    const by_position = position_as_number(a.position) - position_as_number(b.position);
    if (by_position !== 0) {
      return by_position;
    }
    const moment_order = (moment: string) =>
      is_an_opening_moment(moment) ? 0 : is_a_closing_moment(moment) ? 2 : 1;
    const by_moment = moment_order(a.moment) - moment_order(b.moment);
    if (by_moment !== 0) {
      return by_moment;
    }
    return a.number - b.number;
  });
}

/**
 * Depth-first call-tree order, in DL11 order: `called_by`, then `position`, then the number after
 * the last dash of the call id. A call's lines and the calls it made are merged by position, so
 * an inner call sits between the lines made before and after it. The source line number is never
 * used.
 *
 * A call whose caller has no rows yet is placed after every call whose caller is known, in a
 * fixed order, and moves under its caller once its rows arrive.
 */
export function build_call_tree_display_order(all_rows: DevLogLineRow[]): DevLogLineRow[] {
  if (all_rows.length === 0) {
    return [];
  }
  // Lines of no call (call "0": machinery such as `run ended`) are not part of the tree. They are
  // written after the work, so they come after it, in the order they were made.
  const rows_of_no_call = all_rows
    .filter((row) => row.call === "0")
    .sort((left, right) => left.number - right.number);
  const rows = all_rows.filter((row) => row.call !== "0");
  const rows_by_call = new Map<string, DevLogLineRow[]>();
  for (const row of rows) {
    const list = rows_by_call.get(row.call) ?? [];
    list.push(row);
    rows_by_call.set(row.call, list);
  }
  const call_meta = new Map<string, CallMeta>();
  for (const [call, list] of rows_by_call) {
    const opening = sort_lines_of_one_call(list).find((row) => is_an_opening_moment(row.moment));
    const sample = opening ?? sort_lines_of_one_call(list)[0]!;
    call_meta.set(call, {
      called_by: sample.called_by,
      position: position_as_number(sample.position),
    });
  }
  const children_by_parent = new Map<string, string[]>();
  const root_calls: string[] = [];
  const calls_whose_caller_has_no_rows: string[] = [];
  for (const [call, meta] of call_meta) {
    if (meta.called_by === "0" || meta.called_by === "") {
      root_calls.push(call);
    } else if (!rows_by_call.has(meta.called_by)) {
      calls_whose_caller_has_no_rows.push(call);
    } else {
      const siblings = children_by_parent.get(meta.called_by) ?? [];
      siblings.push(call);
      children_by_parent.set(meta.called_by, siblings);
    }
  }
  const sort_calls_by_position = (calls: string[]) => {
    calls.sort((a, b) => {
      const by_position = (call_meta.get(a)?.position ?? 0) - (call_meta.get(b)?.position ?? 0);
      if (by_position !== 0) {
        return by_position;
      }
      const by_number_after_last_dash =
        number_after_the_last_dash_in_a_call_id(a) - number_after_the_last_dash_in_a_call_id(b);
      if (by_number_after_last_dash !== 0) {
        return by_number_after_last_dash;
      }
      return compare_two_call_ids_as_plain_text(a, b);
    });
  };
  for (const siblings of children_by_parent.values()) {
    sort_calls_by_position(siblings);
  }
  sort_calls_by_position(root_calls);
  calls_whose_caller_has_no_rows.sort((a, b) => {
    const by_caller = compare_two_call_ids_as_plain_text(call_meta.get(a)!.called_by, call_meta.get(b)!.called_by);
    if (by_caller !== 0) {
      return by_caller;
    }
    const by_position = call_meta.get(a)!.position - call_meta.get(b)!.position;
    if (by_position !== 0) {
      return by_position;
    }
    const by_number_after_last_dash =
      number_after_the_last_dash_in_a_call_id(a) - number_after_the_last_dash_in_a_call_id(b);
    if (by_number_after_last_dash !== 0) {
      return by_number_after_last_dash;
    }
    return compare_two_call_ids_as_plain_text(a, b);
  });

  const ordered: DevLogLineRow[] = [];
  const visited_calls = new Set<string>();
  const visit_call = (call: string) => {
    if (visited_calls.has(call)) {
      return;
    }
    visited_calls.add(call);
    const children = children_by_parent.get(call) ?? [];
    const own_lines = sort_lines_of_one_call(rows_by_call.get(call) ?? []);
    // The opening line of this call took its position under its caller, not here: it comes
    // first. Every other line of the call, and the opening of every child call, takes the next
    // position of this call's own counter, so they are one sequence ordered by position.
    for (const row of own_lines.filter((line) => is_an_opening_moment(line.moment))) {
      ordered.push(row);
    }
    const items: Array<{ position: number; row?: DevLogLineRow; child?: string }> = [
      ...own_lines
        .filter((row) => !is_an_opening_moment(row.moment))
        .map((row) => ({ position: position_as_number(row.position), row })),
      ...children.map((child) => ({ position: call_meta.get(child)!.position, child })),
    ];
    items.sort((a, b) => {
      if (a.position !== b.position) {
        return a.position - b.position;
      }
      // Same position in bad data: a line before a call, then by the number after the last dash.
      if (Boolean(a.row) !== Boolean(b.row)) {
        return a.row ? -1 : 1;
      }
      return (
        number_after_the_last_dash_in_a_call_id(a.child ?? a.row?.call ?? "") -
        number_after_the_last_dash_in_a_call_id(b.child ?? b.row?.call ?? "")
      );
    });
    for (const item of items) {
      if (item.row) {
        ordered.push(item.row);
      } else if (item.child) {
        visit_call(item.child);
      }
    }
  };
  for (const root of root_calls) {
    visit_call(root);
  }
  for (const call of calls_whose_caller_has_no_rows) {
    visit_call(call);
  }
  const calls_still_unvisited = [...rows_by_call.keys()]
    .filter((call) => !visited_calls.has(call))
    .sort(compare_two_call_ids_as_plain_text);
  for (const call of calls_still_unvisited) {
    visit_call(call);
  }
  return [...ordered, ...rows_of_no_call];
}

function build_tree_order_index(rows: DevLogLineRow[]): Map<string, number> {
  const ordered = build_call_tree_display_order(rows);
  const index = new Map<string, number>();
  ordered.forEach((row, i) => {
    index.set(row_identity_key(row), i);
  });
  return index;
}

function compare_using_tree_index(a: DevLogLineRow, b: DevLogLineRow, tree_index: Map<string, number>): number {
  const index_a = tree_index.get(row_identity_key(a));
  const index_b = tree_index.get(row_identity_key(b));
  if (index_a === undefined || index_b === undefined) {
    throw new Error("Display numberer could not place a line in call-tree order for ranking.");
  }
  return index_a - index_b;
}

function strip_display_line_number(row: RowWithDisplayLineNumber): DevLogLineRow {
  const { display_line_number: _ignored, ...fields } = row;
  return fields;
}

function sort_rows_by_display_line_number(rows: RowWithDisplayLineNumber[]): RowWithDisplayLineNumber[] {
  return [...rows].sort((left, right) => left.display_line_number - right.display_line_number);
}

function every_incoming_ranks_after_all_existing(
  tree_index: Map<string, number>,
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): boolean {
  if (existing_rows.length === 0) {
    return true;
  }
  let max_existing_index = -1;
  for (const row of existing_rows) {
    max_existing_index = Math.max(max_existing_index, tree_index.get(row_identity_key(row)) ?? -1);
  }
  return incoming_rows.every((row) => (tree_index.get(row_identity_key(row)) ?? -1) > max_existing_index);
}

function assign_fast_tail_append(
  tree_index: Map<string, number>,
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  const max_existing = existing_rows.reduce((max, row) => Math.max(max, row.display_line_number), 0);
  const incoming_sorted = [...incoming_rows].sort((a, b) => compare_using_tree_index(a, b, tree_index));
  const newly_numbered = incoming_sorted.map((row, index) => ({
    ...row,
    display_line_number: max_existing + index + 1,
  }));
  return {
    which_assignment_path_ran: "fast_tail_append",
    all_rows_in_display_order: sort_rows_by_display_line_number([
      ...existing_rows.map((row) => ({ ...row })),
      ...newly_numbered,
    ]),
    newly_assigned_incoming_count: newly_numbered.length,
    plan_for_the_held_display_numbers: {
      kind: "tail_append",
      incoming_rows_with_their_numbers: newly_numbered,
    },
  };
}

function renumber_whole_bucket_after_merge_sort(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  const merged = build_call_tree_display_order([...existing_rows.map(strip_display_line_number), ...incoming_rows]);
  const all_rows_in_display_order = merged.map((row, index) => ({
    ...row,
    display_line_number: index + 1,
  }));
  const held_numbers_before = new Map(
    existing_rows.map((row) => [row_identity_key(row), row.display_line_number] as const),
  );
  const held_rows_whose_number_changes: Array<{
    program: string;
    number: number;
    number_before: number;
    number_after: number;
  }> = [];
  const incoming_rows_with_their_numbers: RowWithDisplayLineNumber[] = [];
  for (const row of all_rows_in_display_order) {
    const number_before = held_numbers_before.get(row_identity_key(row));
    if (number_before === undefined) {
      incoming_rows_with_their_numbers.push(row);
    } else if (number_before !== row.display_line_number) {
      held_rows_whose_number_changes.push({
        program: row.program,
        number: row.number,
        number_before,
        number_after: row.display_line_number,
      });
    }
  }
  return {
    which_assignment_path_ran: "fallback_renumber_whole_bucket",
    all_rows_in_display_order,
    newly_assigned_incoming_count: incoming_rows.length,
    plan_for_the_held_display_numbers: {
      kind: "renumber_the_rows_whose_number_changes",
      held_rows_whose_number_changes,
      incoming_rows_with_their_numbers,
    },
  };
}

/**
 * A shift can only open a gap for a new row. It cannot move rows that are already numbered.
 * When the incoming rows change where already-numbered rows belong (a caller arrives after the
 * calls it made), the rows already numbered no longer follow the order of the merged tree, so a
 * shift would number them wrongly.
 */
function incoming_rows_change_the_order_of_rows_already_numbered(
  tree_index: Map<string, number>,
  existing_rows: RowWithDisplayLineNumber[],
): boolean {
  if (existing_rows.length < 2) {
    return false;
  }
  const existing_in_stored_order = sort_rows_by_display_line_number(existing_rows);
  let highest_index_so_far = -1;
  for (const row of existing_in_stored_order) {
    const index = tree_index.get(row_identity_key(row)) ?? -1;
    if (index < highest_index_so_far) {
      return true;
    }
    highest_index_so_far = index;
  }
  return false;
}

/**
 * The real shift, in one pass over the stored rows. Each incoming row is inserted at its rank k
 * of the merged tree, and every stored row whose number is at or after k moves up by one.
 *
 * A stored row with number n moves once for every insertion whose rank is at or before its
 * number after the moves before that insertion. The ranks are ascending, so the i-th insertion
 * (from 1) moves the row only while `rank_i - i <= n - 1`; `rank_i - i` never decreases, so one
 * binary search finds how many insertions move it. No stored row is rescanned per incoming row.
 */
function assign_shift_on_insert(
  tree_index: Map<string, number>,
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  const insertions = incoming_rows
    .map((row) => ({ rank_k: (tree_index.get(row_identity_key(row)) ?? 0) + 1, row }))
    .sort((left, right) => left.rank_k - right.rank_k);
  const rank_minus_place = insertions.map((insertion, index) => insertion.rank_k - (index + 1));
  const count_of_moves_before = (number: number): number => {
    let low = 0;
    let high = rank_minus_place.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rank_minus_place[middle]! <= number - 1) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    return low;
  };
  const existing_after_the_shifts: RowWithDisplayLineNumber[] = existing_rows.map((row) => ({
    ...row,
    display_line_number: row.display_line_number + count_of_moves_before(row.display_line_number),
  }));
  const incoming_after_the_shifts: RowWithDisplayLineNumber[] = insertions.map((insertion) => ({
    ...insertion.row,
    display_line_number: insertion.rank_k,
  }));
  return {
    which_assignment_path_ran: "shift_on_insert",
    all_rows_in_display_order: sort_rows_by_display_line_number([
      ...existing_after_the_shifts,
      ...incoming_after_the_shifts,
    ]),
    newly_assigned_incoming_count: incoming_rows.length,
    plan_for_the_held_display_numbers: {
      kind: "shift_on_insert",
      insertions_in_ascending_rank_order: insertions.map((insertion) => ({
        rank_k: insertion.rank_k,
        row: { ...insertion.row, display_line_number: insertion.rank_k },
      })),
    },
  };
}

/**
 * Shared display numberer for tier-1 SQLite append and tier-2 scratch. Identity is
 * (`program`, `number`). Order is DL11: `called_by`, then `position`, then the number after the
 * last dash of the call id.
 *
 * Fast path when every new row ranks after all existing and the stored order still follows the
 * merged tree; otherwise real shift on mid-rank insert; fallback whole-bucket renumber only when
 * the incoming rows change the order of rows already numbered (a shift cannot move those).
 * Rejected: fallback as the only non-fast path.
 */
export function assign_display_line_number_for_incoming_dev_log_rows(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  if (incoming_rows.length === 0) {
    return {
      which_assignment_path_ran: "fast_tail_append",
      all_rows_in_display_order: sort_rows_by_display_line_number(existing_rows.map((row) => ({ ...row }))),
      newly_assigned_incoming_count: 0,
      plan_for_the_held_display_numbers: { kind: "tail_append", incoming_rows_with_their_numbers: [] },
    };
  }
  // One tree of the whole merged bucket decides the path: at most one pass over the stored rows.
  const tree_index = build_tree_order_index([...existing_rows.map(strip_display_line_number), ...incoming_rows]);
  if (incoming_rows_change_the_order_of_rows_already_numbered(tree_index, existing_rows)) {
    return renumber_whole_bucket_after_merge_sort(existing_rows, incoming_rows);
  }
  if (every_incoming_ranks_after_all_existing(tree_index, existing_rows, incoming_rows)) {
    return assign_fast_tail_append(tree_index, existing_rows, incoming_rows);
  }
  return assign_shift_on_insert(tree_index, existing_rows, incoming_rows);
}
