/**
 * RS4b: drop watch-line rows the page already accepted. Identity is (`program`, `number`) of
 * table 1.2. When display numbers shift, the same line may arrive again with a new display
 * number; this filter prevents double draw. Rejected: dedupe only by line text; dedupe inside
 * the run store on read.
 */

export type WatchLineIdentity = {
  program: string;
  number: number;
};

export type WatchLineRowForDedupe = WatchLineIdentity & Record<string, unknown>;

/**
 * The fault a gate row switches on to prove its check: the real filter, with the drop turned
 * off on purpose. Only a gate row calls the switch; a poll never does.
 */
export type DedupeFaultForOneGateRow = "none" | "keep_the_line_the_page_already_holds";

let dedupe_fault_for_one_gate_row: DedupeFaultForOneGateRow = "none";

export function switch_the_dedupe_fault_for_one_gate_row(fault: DedupeFaultForOneGateRow): void {
  dedupe_fault_for_one_gate_row = fault;
}

function identity_key(row: WatchLineIdentity): string {
  return `${row.program}\u0000${row.number}`;
}

export function dedupe_watch_line_fragments_after_display_shift<T extends WatchLineRowForDedupe>(
  incoming_rows: readonly T[],
  client_known_line_identities: readonly WatchLineIdentity[],
): T[] {
  if (dedupe_fault_for_one_gate_row === "keep_the_line_the_page_already_holds") {
    return [...incoming_rows];
  }
  const already = new Set(client_known_line_identities.map(identity_key));
  const kept: T[] = [];
  for (const row of incoming_rows) {
    const key = identity_key(row);
    if (already.has(key)) {
      continue;
    }
    already.add(key);
    kept.push(row);
  }
  return kept;
}
