/** The one key of a fragment's payload when the old path cut a line to fit. */
const KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT = "piece_of_the_payload_text_of_a_long_line";

/** The three columns the old table kept beside a line's payload, read from the whole payload. */
function derive_the_columns_kept_beside_a_line_payload(payload: Record<string, unknown>): {
  outcome: string | null;
  changed_json: string | null;
  full_data_pointer: string | null;
} {
  return {
    outcome: typeof payload.outcome === "string" ? payload.outcome : null,
    changed_json: payload.changed !== undefined ? JSON.stringify(payload.changed) : null,
    full_data_pointer: typeof payload.full_data_pointer === "string" ? payload.full_data_pointer : null,
  };
}

/**
 * The one place where the fragments of a line are put back together. Whoever reads stored lines
 * for the page (the poll's new lines and the whole record behind the map and the tiles) reads them
 * through this function, so a reader never sees a piece of a payload as if it were a payload.
 *
 * A line that was not cut passes through as it is. A line that was cut and whose fragments have
 * all been stored becomes one line: the fragment with the lowest number, with the payload parsed
 * from the pieces joined in fragment order, `fragment_index` 0 and `fragment_count` 1 (it is one
 * line now), the three columns kept beside a payload read from the whole payload, and the
 * `display_line_number` of its last fragment (so a page that has read up to that number has
 * read the whole line). A line that was cut and has not fully arrived is NOT returned as a line:
 * it is returned in `lines_still_arriving` as one row, with the place of the line, whose payload
 * says in plain words how many of its pieces are stored. The same row says so for a line whose pieces
 * cannot be put back together.
 */

export type StoredWatchLineRow = Record<string, unknown> & {
  logical_line_id: string;
  fragment_index: number;
  fragment_count?: number;
  display_line_number?: number;
};

export type LinesJoinedFromTheirFragments<Row extends StoredWatchLineRow> = {
  whole_lines: Row[];
  lines_still_arriving: Row[];
};

function the_number_of(row: StoredWatchLineRow, key: "fragment_count" | "display_line_number"): number {
  return Number(row[key] ?? 0);
}

function a_row_that_says_the_line_is_not_whole<Row extends StoredWatchLineRow>(
  first_piece: Row,
  fragment_count: number,
  lowest_display_line_number: number,
  words: string,
): Row {
  const { payload_json: _payload_json, ...kept } = first_piece as Record<string, unknown>;
  return {
    ...kept,
    fragment_index: 0,
    fragment_count,
    display_line_number: lowest_display_line_number,
    outcome: null,
    changed_json: null,
    full_data_pointer: null,
    payload: { still_arriving_in_product_words: words },
  } as unknown as Row;
}

function the_piece_of_text_in<Row extends StoredWatchLineRow>(row: Row): string | null {
  let payload: unknown = row.payload;
  if ((payload == null || typeof payload !== "object") && typeof row.payload_json === "string") {
    try {
      payload = JSON.parse(row.payload_json);
    } catch {
      return null;
    }
  }
  if (payload == null || typeof payload !== "object") {
    return null;
  }
  const piece = (payload as Record<string, unknown>)[KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT];
  return typeof piece === "string" ? piece : null;
}

export function join_the_fragments_of_each_dev_log_line_into_one_line<Row extends StoredWatchLineRow>(
  rows: readonly Row[],
): LinesJoinedFromTheirFragments<Row> {
  const whole_lines: Row[] = [];
  const lines_still_arriving: Row[] = [];
  const pieces_of_each_cut_line = new Map<string, Row[]>();
  for (const row of rows) {
    if (the_number_of(row, "fragment_count") <= 1) {
      whole_lines.push(row);
      continue;
    }
    pieces_of_each_cut_line.set(row.logical_line_id, [...(pieces_of_each_cut_line.get(row.logical_line_id) ?? []), row]);
  }
  for (const pieces of pieces_of_each_cut_line.values()) {
    const in_fragment_order = [...pieces].sort((left, right) => left.fragment_index - right.fragment_index);
    const first_piece = in_fragment_order[0]!;
    const fragment_count = the_number_of(first_piece, "fragment_count");
    const lowest_display = Math.min(...in_fragment_order.map((piece) => the_number_of(piece, "display_line_number")));
    const highest_display = Math.max(...in_fragment_order.map((piece) => the_number_of(piece, "display_line_number")));
    if (in_fragment_order.some((piece) => the_number_of(piece, "fragment_count") !== fragment_count)) {
      lines_still_arriving.push(
        a_row_that_says_the_line_is_not_whole(
          first_piece,
          fragment_count,
          lowest_display,
          "This line cannot be shown: its pieces disagree about how many pieces the line has.",
        ),
      );
      continue;
    }
    const piece_in_each_place = new Map<number, Row>();
    for (const piece of in_fragment_order) {
      if (piece.fragment_index >= 0 && piece.fragment_index < fragment_count && !piece_in_each_place.has(piece.fragment_index)) {
        piece_in_each_place.set(piece.fragment_index, piece);
      }
    }
    if (piece_in_each_place.size < fragment_count) {
      const stored = piece_in_each_place.size;
      lines_still_arriving.push(
        a_row_that_says_the_line_is_not_whole(
          first_piece,
          fragment_count,
          lowest_display,
          `This line is still arriving: ${stored} of its ${fragment_count} pieces are stored. It is shown whole when the other ${fragment_count - stored} have arrived.`,
        ),
      );
      continue;
    }
    const texts: string[] = [];
    for (let index = 0; index < fragment_count; index += 1) {
      const text = the_piece_of_text_in(piece_in_each_place.get(index)!);
      if (text === null) {
        break;
      }
      texts.push(text);
    }
    let payload: Record<string, unknown> | null = null;
    if (texts.length === fragment_count) {
      try {
        const parsed: unknown = JSON.parse(texts.join(""));
        payload = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
      } catch {
        payload = null;
      }
    }
    if (payload === null) {
      lines_still_arriving.push(
        a_row_that_says_the_line_is_not_whole(
          first_piece,
          fragment_count,
          lowest_display,
          `This line cannot be shown: its ${fragment_count} pieces are stored but they do not make up one payload.`,
        ),
      );
      continue;
    }
    const { payload_json: _payload_json, ...kept } = piece_in_each_place.get(0)! as Record<string, unknown>;
    whole_lines.push({
      ...kept,
      fragment_index: 0,
      fragment_count: 1,
      display_line_number: highest_display,
      ...derive_the_columns_kept_beside_a_line_payload(payload),
      payload,
    } as unknown as Row);
  }
  const by_display_line_number = (left: Row, right: Row) => the_number_of(left, "display_line_number") - the_number_of(right, "display_line_number");
  return {
    whole_lines: whole_lines.sort(by_display_line_number),
    lines_still_arriving: lines_still_arriving.sort(by_display_line_number),
  };
}
