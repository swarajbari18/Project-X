import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

export type RowWithDisplayLineNumber = DevLogLineRow & {
  display_line_number: number;
};

export type WhichDisplayAssignmentPathRan =
  | "fast_tail_append"
  | "shift_on_insert"
  | "fallback_renumber_whole_bucket";

export type DisplayLineNumberAssignmentOutcome = {
  which_assignment_path_ran: WhichDisplayAssignmentPathRan;
  /** Full bucket after assignment, ordered by display_line_number ascending. */
  all_rows_in_display_order: RowWithDisplayLineNumber[];
  newly_assigned_incoming_count: number;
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
    const by_where = a.where.localeCompare(b.where);
    if (by_where !== 0) {
      return by_where;
    }
    return a.fragment_index - b.fragment_index;
  });
}

/**
 * Depth-first call-tree order: for each call, went_in, then other moments on
 * that call, then child calls by position, then came_out. Uses called_by /
 * position / call — not storage insert order.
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
    const sample = list[0]!;
    call_meta.set(call, {
      called_by: sample.called_by,
      position: Number(sample.position),
    });
  }
  const children_by_parent = new Map<string, string[]>();
  const root_calls: string[] = [];
  for (const [call, meta] of call_meta) {
    if (meta.called_by === "0" || meta.called_by === "") {
      root_calls.push(call);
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
      return a.localeCompare(b);
    });
  };
  for (const siblings of children_by_parent.values()) {
    sort_calls_by_position(siblings);
  }
  sort_calls_by_position(root_calls);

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
  for (const call of rows_by_call.keys()) {
    if (!visited_calls.has(call)) {
      visit_call(call);
    }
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
  return {
    which_assignment_path_ran: "fallback_renumber_whole_bucket",
    all_rows_in_display_order,
    newly_assigned_incoming_count: incoming_rows.length,
  };
}

function display_rank_k_among_working(
  working: RowWithDisplayLineNumber[],
  incoming: DevLogLineRow,
): number {
  const combined = [...working.map(strip_display_line_number), incoming];
  const tree_index = build_tree_order_index(combined);
  let rows_before = 0;
  for (const row of working) {
    if (compare_using_tree_index(row, incoming, tree_index) < 0) {
      rows_before += 1;
    }
  }
  return rows_before + 1;
}

function estimate_shift_touch_count_if_applied_in_order(
  existing_rows: RowWithDisplayLineNumber[],
  incoming_rows: DevLogLineRow[],
): { mid_rank_insert_count: number; estimated_row_touches: number } {
  const working = existing_rows.map((row) => ({ ...row }));
  const pending = [...incoming_rows];
  let mid_rank_insert_count = 0;
  let estimated_row_touches = 0;
  while (pending.length > 0) {
    let best_index = 0;
    let best_k = display_rank_k_among_working(working, pending[0]!);
    for (let i = 1; i < pending.length; i += 1) {
      const k = display_rank_k_among_working(working, pending[i]!);
      if (k < best_k) {
        best_k = k;
        best_index = i;
      }
    }
    const chosen = pending.splice(best_index, 1)[0]!;
    const k = display_rank_k_among_working(working, chosen);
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
  const pending = [...incoming_rows];
  while (pending.length > 0) {
    let best_index = 0;
    let best_k = display_rank_k_among_working(working, pending[0]!);
    for (let i = 1; i < pending.length; i += 1) {
      const k = display_rank_k_among_working(working, pending[i]!);
      if (k < best_k) {
        best_k = k;
        best_index = i;
      }
    }
    const chosen = pending.splice(best_index, 1)[0]!;
    const k = display_rank_k_among_working(working, chosen);
    for (const row of working) {
      if (row.display_line_number >= k) {
        row.display_line_number += 1;
      }
    }
    working.push({ ...chosen, display_line_number: k });
  }
  return {
    which_assignment_path_ran: "shift_on_insert",
    all_rows_in_display_order: sort_rows_by_display_line_number(working),
    newly_assigned_incoming_count: incoming_rows.length,
  };
}

/**
 * Shared display numberer for tier-1 SQLite append and tier-2 scratch.
 * Fast path when every new row ranks after all existing; otherwise real shift
 * on mid-rank insert; fallback whole-bucket renumber only when shifts would thrash.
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
    };
  }
  if (every_incoming_ranks_after_all_existing(existing_rows, incoming_rows)) {
    return assign_fast_tail_append(existing_rows, incoming_rows);
  }
  if (shifts_would_thrash(existing_rows, incoming_rows)) {
    return renumber_whole_bucket_after_merge_sort(existing_rows, incoming_rows);
  }
  return assign_shift_on_insert(existing_rows, incoming_rows);
}
