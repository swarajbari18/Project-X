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
        logical_line_id: string;
        fragment_index: number;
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

function row_identity_key(row: DevLogLineRow): string {
  return `${row.logical_line_id}:${row.fragment_index}`;
}

function moment_order_within_same_call(moment: string): number {
  if (moment === "function_went_in") {
    return 0;
  }
  if (moment === "function_came_out") {
    return 2;
  }
  return 1;
}

function sort_moments_on_one_call(rows: DevLogLineRow[]): DevLogLineRow[] {
  return [...rows].sort((a, b) => {
    const by_moment =
      moment_order_within_same_call(a.moment) -
      moment_order_within_same_call(b.moment);
    if (by_moment !== 0) {
      return by_moment;
    }
    const by_where = compare_two_where_values(a.where, b.where);
    if (by_where !== 0) {
      return by_where;
    }
    // Moments on the same source line are ordered by their logical line id as plain text, so that
    // the order is the same whatever order they arrived in; the fragments of one logical line then
    // stay together, in fragment order.
    if (a.logical_line_id !== b.logical_line_id) {
      return a.logical_line_id < b.logical_line_id ? -1 : 1;
    }
    return a.fragment_index - b.fragment_index;
  });
}

/**
 * `where` is a source line number. Two values made only of digits are compared as numbers (so 9
 * comes before 10); a value made only of digits comes before any other text; other text is
 * compared as plain text. This is one total order, so the result never depends on arrival order.
 */
function compare_two_where_values(a: string, b: string): number {
  const a_is_a_number = /^[0-9]+$/.test(a);
  const b_is_a_number = /^[0-9]+$/.test(b);
  if (a_is_a_number && b_is_a_number) {
    // Compared as numbers without converting them: leading zeros dropped, then the longer is
    // bigger, then the same length is compared as text. No length of digits breaks the order.
    const a_digits = a.replace(/^0+/, "");
    const b_digits = b.replace(/^0+/, "");
    if (a_digits.length !== b_digits.length) {
      return a_digits.length < b_digits.length ? -1 : 1;
    }
    if (a_digits !== b_digits) {
      return a_digits < b_digits ? -1 : 1;
    }
  } else if (a_is_a_number !== b_is_a_number) {
    return a_is_a_number ? -1 : 1;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The number after the last "-" in a call id, as a number; the whole id when it has no "-".
 * Siblings at the same position are ordered by this number ("7.2-9" before "7.2-10").
 */
export function number_after_the_last_dash_in_a_call_id(call_id: string): number {
  const after_the_last_dash = call_id.slice(call_id.lastIndexOf("-") + 1);
  const number = Number(after_the_last_dash);
  return Number.isFinite(number) ? number : 0;
}

function compare_two_call_ids_as_plain_text(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Depth-first call-tree order: for each call, went_in, then other moments on
 * that call, then child calls by position, then came_out. Uses called_by /
 * position / call — not storage insert order.
 *
 * A call's own place (who made it, at which position) is read from its `function_went_in`
 * row, because the other rows of a call carry position 0. When that row is not here yet,
 * the call is placed from its other rows and moves once the went-in row arrives.
 * Calls whose caller has no rows yet are placed after every call whose caller is known, in
 * a fixed order (by caller id, position, then the number after the last dash), and move
 * under their caller once its rows arrive.
 */
function build_call_tree_display_order(rows: DevLogLineRow[]): DevLogLineRow[] {
  if (rows.length === 0) {
    return [];
  }
  const rows_by_call = new Map<string, DevLogLineRow[]>();
  for (const row of rows) {
    const list = rows_by_call.get(row.call) ?? [];
    list.push(row);
    rows_by_call.set(row.call, list);
  }
  const call_meta = new Map<string, { called_by: string; position: number }>();
  for (const [call, list] of rows_by_call) {
    const sample =
      list.find((row) => row.moment === "function_went_in") ??
      sort_moments_on_one_call(list)[0]!;
    call_meta.set(call, {
      called_by: sample.called_by,
      position: Number(sample.position),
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
      const by_position =
        (call_meta.get(a)?.position ?? 0) - (call_meta.get(b)?.position ?? 0);
      if (by_position !== 0) {
        return by_position;
      }
      const by_number_after_last_dash =
        number_after_the_last_dash_in_a_call_id(a) -
        number_after_the_last_dash_in_a_call_id(b);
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
    const by_caller = compare_two_call_ids_as_plain_text(
      call_meta.get(a)!.called_by,
      call_meta.get(b)!.called_by,
    );
    if (by_caller !== 0) {
      return by_caller;
    }
    const by_position = call_meta.get(a)!.position - call_meta.get(b)!.position;
    if (by_position !== 0) {
      return by_position;
    }
    const by_number_after_last_dash =
      number_after_the_last_dash_in_a_call_id(a) -
      number_after_the_last_dash_in_a_call_id(b);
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
    const moments = sort_moments_on_one_call(rows_by_call.get(call) ?? []);
    const went_in = moments.filter((row) => row.moment === "function_went_in");
    const came_out = moments.filter(
      (row) => row.moment === "function_came_out",
    );
    const other = moments.filter(
      (row) =>
        row.moment !== "function_went_in" && row.moment !== "function_came_out",
    );
    for (const row of went_in) {
      ordered.push(row);
    }
    for (const row of other) {
      ordered.push(row);
    }
    for (const child of children_by_parent.get(call) ?? []) {
      visit_call(child);
    }
    for (const row of came_out) {
      ordered.push(row);
    }
  };
  for (const root of root_calls) {
    visit_call(root);
  }
  for (const call of calls_whose_caller_has_no_rows) {
    visit_call(call);
  }
  // A call that hangs under a caller that is itself held back is reached through that caller.
  // Anything still unvisited (a loop in bad data) is placed last, in a fixed order.
  const calls_still_unvisited = [...rows_by_call.keys()]
    .filter((call) => !visited_calls.has(call))
    .sort(compare_two_call_ids_as_plain_text);
  for (const call of calls_still_unvisited) {
    visit_call(call);
  }
  return ordered;
}

function build_tree_order_index(
  rows: DevLogLineRow[],
): Map<string, number> {
  const ordered = build_call_tree_display_order(rows);
  const index = new Map<string, number>();
  ordered.forEach((row, i) => {
    index.set(row_identity_key(row), i);
  });
  return index;
}

function compare_using_tree_index(
  a: DevLogLineRow,
  b: DevLogLineRow,
  tree_index: Map<string, number>,
): number {
  const index_a = tree_index.get(row_identity_key(a));
  const index_b = tree_index.get(row_identity_key(b));
  if (index_a === undefined || index_b === undefined) {
    throw new Error(
      "Display numberer could not place a line in call-tree order for ranking.",
    );
  }
  return index_a - index_b;
}

function strip_display_line_number(
  row: RowWithDisplayLineNumber,
): DevLogLineRow {
  const { display_line_number: _ignored, ...fields } = row;
  return fields;
}

function sort_rows_by_display_line_number(
  rows: RowWithDisplayLineNumber[],
): RowWithDisplayLineNumber[] {
  return [...rows].sort(
    (left, right) => left.display_line_number - right.display_line_number,
  );
}

function held_numbers_are_exactly_one_to_n(rows: RowWithDisplayLineNumber[]): boolean {
  return rows
    .map((row) => row.display_line_number)
    .sort((a, b) => a - b)
    .every((number, index) => number === index + 1);
}

function every_incoming_ranks_after_all_existing(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): boolean {
  if (existing_rows.length === 0) {
    return true;
  }
  const combined = [
    ...existing_rows.map(strip_display_line_number),
    ...incoming_rows,
  ];
  const tree_index = build_tree_order_index(combined);
  let max_existing_index = -1;
  for (const row of existing_rows) {
    max_existing_index = Math.max(
      max_existing_index,
      tree_index.get(row_identity_key(row)) ?? -1,
    );
  }
  return incoming_rows.every(
    (row) => (tree_index.get(row_identity_key(row)) ?? -1) > max_existing_index,
  );
}

function assign_fast_tail_append(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  const max_existing = existing_rows.reduce(
    (max, row) => Math.max(max, row.display_line_number),
    0,
  );
  const combined = [
    ...existing_rows.map(strip_display_line_number),
    ...incoming_rows,
  ];
  const tree_index = build_tree_order_index(combined);
  const incoming_sorted = [...incoming_rows].sort((a, b) =>
    compare_using_tree_index(a, b, tree_index),
  );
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
  const merged = build_call_tree_display_order([
    ...existing_rows.map(strip_display_line_number),
    ...incoming_rows,
  ]);
  const all_rows_in_display_order = merged.map((row, index) => ({
    ...row,
    display_line_number: index + 1,
  }));
  const held_numbers_before = new Map(
    existing_rows.map((row) => [row_identity_key(row), row.display_line_number] as const),
  );
  const held_rows_whose_number_changes: Array<{
    logical_line_id: string;
    fragment_index: number;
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
        logical_line_id: row.logical_line_id,
        fragment_index: row.fragment_index,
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
 * Rank k of one incoming row among the rows already placed (existing rows plus incoming rows
 * placed before it), measured on the tree of the whole merged bucket. The tree is built from
 * existing rows and every incoming row together, so a call's place never depends on whether
 * its own other lines are in this batch yet.
 */
function display_rank_k_among_working(
  working: RowWithDisplayLineNumber[],
  incoming: DevLogLineRow,
  tree_index: Map<string, number>,
): number {
  let rows_before = 0;
  for (const row of working) {
    if (compare_using_tree_index(row, incoming, tree_index) < 0) {
      rows_before += 1;
    }
  }
  return rows_before + 1;
}

function incoming_rows_in_merged_tree_order(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): { tree_index: Map<string, number>; in_order: DevLogLineRow[] } {
  const tree_index = build_tree_order_index([
    ...existing_rows.map(strip_display_line_number),
    ...incoming_rows,
  ]);
  const in_order = [...incoming_rows].sort((a, b) =>
    compare_using_tree_index(a, b, tree_index),
  );
  return { tree_index, in_order };
}

function estimate_shift_touch_count_if_applied_in_order(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): { mid_rank_insert_count: number; estimated_row_touches: number } {
  const working = existing_rows.map((row) => ({ ...row }));
  const { tree_index, in_order } = incoming_rows_in_merged_tree_order(
    existing_rows,
    incoming_rows,
  );
  let mid_rank_insert_count = 0;
  let estimated_row_touches = 0;
  for (const chosen of in_order) {
    const k = display_rank_k_among_working(working, chosen, tree_index);
    const max_display = working.reduce(
      (max, row) => Math.max(max, row.display_line_number),
      0,
    );
    if (k <= max_display) {
      mid_rank_insert_count += 1;
      for (const row of working) {
        if (row.display_line_number >= k) {
          estimated_row_touches += 1;
        }
      }
    }
    for (const row of working) {
      if (row.display_line_number >= k) {
        row.display_line_number += 1;
      }
    }
    working.push({ ...chosen, display_line_number: k });
  }
  return { mid_rank_insert_count, estimated_row_touches };
}

/**
 * A shift can only open a gap for a new row. It cannot move rows that are already numbered.
 * When the incoming rows change where already-numbered rows belong (a caller arrives after the
 * calls it made, or a call's went-in line arrives after its other lines), the rows already
 * numbered no longer follow the order of the merged tree, so a shift would number them wrongly.
 */
function incoming_rows_change_the_order_of_rows_already_numbered(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): boolean {
  if (existing_rows.length < 2) {
    return false;
  }
  const tree_index = build_tree_order_index([
    ...existing_rows.map(strip_display_line_number),
    ...incoming_rows,
  ]);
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

function shifts_would_thrash(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): boolean {
  if (incoming_rows.length < 2 || existing_rows.length === 0) {
    return false;
  }
  const { mid_rank_insert_count, estimated_row_touches } =
    estimate_shift_touch_count_if_applied_in_order(existing_rows, incoming_rows);
  if (mid_rank_insert_count < 2) {
    return false;
  }
  const bucket_size_after = existing_rows.length + incoming_rows.length;
  return estimated_row_touches > bucket_size_after;
}

function assign_shift_on_insert(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): DisplayLineNumberAssignmentOutcome {
  const working = existing_rows.map((row) => ({ ...row }));
  const { tree_index, in_order } = incoming_rows_in_merged_tree_order(
    existing_rows,
    incoming_rows,
  );
  const insertions_in_ascending_rank_order: Array<{ rank_k: number; row: RowWithDisplayLineNumber }> = [];
  for (const chosen of in_order) {
    const k = display_rank_k_among_working(working, chosen, tree_index);
    for (const row of working) {
      if (row.display_line_number >= k) {
        row.display_line_number += 1;
      }
    }
    const placed = { ...chosen, display_line_number: k };
    working.push(placed);
    insertions_in_ascending_rank_order.push({ rank_k: k, row: { ...placed } });
  }
  return {
    which_assignment_path_ran: "shift_on_insert",
    all_rows_in_display_order: sort_rows_by_display_line_number(working),
    newly_assigned_incoming_count: incoming_rows.length,
    plan_for_the_held_display_numbers: {
      kind: "shift_on_insert",
      insertions_in_ascending_rank_order,
    },
  };
}

/**
 * Shared display numberer for tier-1 SQLite append and tier-2 scratch.
 * Fast path when every new row ranks after all existing and the stored order still follows the
 * merged tree; otherwise real shift
 * on mid-rank insert; fallback whole-bucket renumber only when shifts would thrash or when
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
      all_rows_in_display_order: sort_rows_by_display_line_number(
        existing_rows.map((row) => ({ ...row })),
      ),
      newly_assigned_incoming_count: 0,
      plan_for_the_held_display_numbers: { kind: "tail_append", incoming_rows_with_their_numbers: [] },
    };
  }
  // A rank k is a count of rows, and a storage compares it with the numbers it holds. Both agree
  // only while the held numbers are exactly 1 to n. When they are not (a held row was removed by
  // someone), the held rows are numbered again, changing only the rows whose number changes.
  if (!held_numbers_are_exactly_one_to_n(existing_rows)) {
    return renumber_whole_bucket_after_merge_sort(existing_rows, incoming_rows);
  }
  // Neither the fast path nor a shift can move rows that are already numbered, so both need the
  // stored order to still be the order of the merged tree.
  if (incoming_rows_change_the_order_of_rows_already_numbered(existing_rows, incoming_rows)) {
    return renumber_whole_bucket_after_merge_sort(existing_rows, incoming_rows);
  }
  if (every_incoming_ranks_after_all_existing(existing_rows, incoming_rows)) {
    return assign_fast_tail_append(existing_rows, incoming_rows);
  }
  if (shifts_would_thrash(existing_rows, incoming_rows)) {
    return renumber_whole_bucket_after_merge_sort(existing_rows, incoming_rows);
  }
  return assign_shift_on_insert(existing_rows, incoming_rows);
}
