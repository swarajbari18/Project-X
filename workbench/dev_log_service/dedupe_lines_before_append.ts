import type { DevLogBatchEnvelope } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export type DevLogCoordinatorEnv = {
  DEV_LOG_COORDINATOR: DurableObjectNamespace;
};

type FragmentRef = {
  bucket_key: string;
  logical_line_id: string;
  fragment_index: number;
};

/**
 * Asks the ledger which fragments of the batch it has not seen, and returns them with a function
 * that writes them in the ledger. The caller runs that function only after the fragments are
 * stored: a fragment written in the ledger before its append succeeded would be skipped when the
 * sender retries, and lost.
 */
export async function dedupe_lines_before_append(
  env: DevLogCoordinatorEnv,
  envelope: DevLogBatchEnvelope,
): Promise<
  | {
      ok: true;
      new_lines: DevLogBatchEnvelope["lines"];
      record_these_lines_as_stored: () => Promise<boolean>;
    }
  | { ok: false; status: 503 }
> {
  const tier = envelope.recording_context_snapshot.which_watched_recording_tier;
  const bucketKey =
    tier === "tier_1"
      ? envelope.recording_context_snapshot.recording_key_for_tier_1
      : (envelope.ephemeral_watch_key ??
        envelope.recording_context_snapshot.ephemeral_watch_key_for_tier_2);
  const fragments: FragmentRef[] = envelope.lines.map((line) => ({
    bucket_key: bucketKey,
    logical_line_id: line.logical_line_id,
    fragment_index: line.fragment_index,
  }));
  const id = env.DEV_LOG_COORDINATOR.idFromName("dev_log_coordinator_singleton");
  const stub = env.DEV_LOG_COORDINATOR.get(id);
  const consult = await stub.fetch("https://coordinator/dedupe-consult", {
    method: "POST",
    body: JSON.stringify({ fragments }),
  });
  if (!consult.ok) {
    return { ok: false, status: 503 };
  }
  const consultBody = (await consult.json()) as { new_fragments: FragmentRef[] };
  const newKeys = new Set(
    consultBody.new_fragments.map(
      (f) => `${f.logical_line_id}\0${f.fragment_index}`,
    ),
  );
  const newLines = envelope.lines.filter((line) =>
    newKeys.has(`${line.logical_line_id}\0${line.fragment_index}`),
  );
  const record_these_lines_as_stored = async (): Promise<boolean> => {
    if (newLines.length === 0) {
      return true;
    }
    const record = await stub.fetch("https://coordinator/dedupe-record", {
      method: "POST",
      body: JSON.stringify({ fragments: consultBody.new_fragments }),
    });
    return record.ok;
  };
  return { ok: true, new_lines: newLines, record_these_lines_as_stored };
}