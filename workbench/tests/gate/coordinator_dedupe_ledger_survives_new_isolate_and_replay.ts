/**
 * Dev-log coordinator must remember already-seen fragments in Durable Object
 * storage so a fresh isolate of the same singleton still treats replays as
 * already accepted (zero new lines). An in-memory Set alone fails this story.
 */

export type CoordinatorFragmentRef = {
  bucket_key: string;
  logical_line_id: string;
  fragment_index: number;
};

export function fragment_storage_key_for_dedupe_ledger(
  fragment: CoordinatorFragmentRef,
): string {
  return `dedupe_ledger\0${fragment.bucket_key}\0${fragment.logical_line_id}\0${fragment.fragment_index}`;
}

export function assert_consult_reports_no_new_fragments_when_ledger_already_holds_them(
  new_fragments: CoordinatorFragmentRef[],
): void {
  if (new_fragments.length !== 0) {
    throw new Error(
      `Coordinator consult must treat fragments already in Durable Object storage as seen; got ${new_fragments.length} new fragment(s).`,
    );
  }
}

export function assert_batch_replay_accepts_zero_new_lines(
  accepted_line_count: number,
): void {
  if (accepted_line_count !== 0) {
    throw new Error(
      `Replaying the same fragments after they were ledgered must accept 0 new lines; got ${accepted_line_count}.`,
    );
  }
}

/** Flip belief: storage-seeded fragments still look new to consult. */
export function consult_wrongly_treats_storage_seeded_fragments_as_new(
  new_fragments: CoordinatorFragmentRef[],
): boolean {
  return new_fragments.length > 0;
}
