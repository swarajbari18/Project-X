/**
 * Reads from the tee probe: the batches it saw go through to the dev log service, and the
 * scratch lines stored under one key. This is the stand-in for the workbench poll reader until
 * the story and workbench rows are run by a later builder; rows that use it say so.
 */
import { PRIVATE_PORTS } from "./start_and_stop_wrangler_programs_on_private_ports";

export type BatchTheProbeSaw = {
  seen_at_milliseconds: number;
  which_watched_recording_tier: string;
  recording_key_for_tier_1: string;
  ephemeral_watch_key: string;
  line_count_in_batch: number;
  accepted_line_count: number | null;
  answer_status: number;
};

export type LineAsStoredByTheDevLogService = {
  call: string;
  called_by: string;
  position: string;
  part: string;
  where: string;
  moment: string;
  display_line_number: number;
  payload: Record<string, unknown>;
};

export type LineReader = (scratch_key: string) => Promise<LineAsStoredByTheDevLogService[]>;

const PROBE_BASE = `http://localhost:${PRIVATE_PORTS.tee_probe.port}`;

export async function read_every_batch_the_probe_saw(): Promise<BatchTheProbeSaw[]> {
  const answer = await fetch(`${PROBE_BASE}/probe/batches`);
  const body = (await answer.json()) as { batches_seen: BatchTheProbeSaw[] };
  return body.batches_seen;
}

/** The line reader built on the probe. A later builder swaps in the workbench poll reader with the same shape. */
export const read_scratch_lines_through_the_tee_probe: LineReader = async (scratch_key) => {
  const answer = await fetch(`${PROBE_BASE}/probe/lines?key=${encodeURIComponent(scratch_key)}&after=0`);
  const text = await answer.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`The tee probe's line read for scratch key ${scratch_key} did not answer JSON: ${answer.status} ${text.slice(0, 300)}`);
  }
  const lines = (body as { lines?: LineAsStoredByTheDevLogService[]; new_dev_log_lines?: LineAsStoredByTheDevLogService[] });
  return lines.lines ?? lines.new_dev_log_lines ?? [];
};
