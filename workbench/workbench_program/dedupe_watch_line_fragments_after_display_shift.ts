/**
 * RS4b: drop watch-line rows whose (logical_line_id, fragment_index) the page already accepted.
 * When display numbers shift, the same fragment may arrive again with a new display number —
 * this filter prevents double draw. Rejected: dedupe only by line text; dedupe inside run store on read.
 */

export type WatchLineFragmentIdentity = {
  logical_line_id: string;
  fragment_index: number;
};

export type WatchLineRowForDedupe = WatchLineFragmentIdentity &
  Record<string, unknown>;

function fragment_key(row: WatchLineFragmentIdentity): string {
  return `${row.logical_line_id}\u0000${row.fragment_index}`;
}

export function dedupe_watch_line_fragments_after_display_shift<
  T extends WatchLineRowForDedupe,
>(
  incoming_rows: readonly T[],
  client_known_logical_line_fragment_pairs: readonly WatchLineFragmentIdentity[],
): T[] {
  const already = new Set(
    client_known_logical_line_fragment_pairs.map(fragment_key),
  );
  const kept: T[] = [];
  for (const row of incoming_rows) {
    const key = fragment_key(row);
    if (already.has(key)) {
      continue;
    }
    already.add(key);
    kept.push(row);
  }
  return kept;
}
