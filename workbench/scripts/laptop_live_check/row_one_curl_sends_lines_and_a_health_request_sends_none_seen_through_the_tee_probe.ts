/**
 * Step 2 proof (no row id in the law for it): with the registrar copy running, one curl makes
 * the dev log service accept at least one line, and a /health request makes it accept none.
 * Seen through the tee probe, which sits between the registrar copy and the dev log service.
 */
import { read_every_batch_the_probe_saw } from "./read_what_the_tee_probe_saw_and_the_lines_it_can_read_back";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import {
  fetch_text_and_status,
  wait_for_something_to_appear,
  wait_three_seconds_then_look_once,
  type LiveRowResult,
} from "./small_helpers_for_live_rows";
import { PRIVATE_PORTS } from "./start_and_stop_wrangler_programs_on_private_ports";

function sum_of_accepted_lines(batches: { accepted_line_count: number | null }[]): number {
  return batches.reduce((sum, batch) => sum + (batch.accepted_line_count ?? 0), 0);
}

export async function run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe(): Promise<LiveRowResult> {
  const row_in_words = "One curl makes the dev log service accept at least one line, and a /health request makes it accept none";
  const seen_lines: string[] = [];
  const batches_before_the_curl = (await read_every_batch_the_probe_saw()).length;

  const answer = send_the_locked_curl_to_the_registrar_copy();
  seen_lines.push(`Curl exit ${answer.exit_code}; answer: ${answer.answer_text.slice(0, 400)}`);
  const accepted_after_curl = await wait_for_something_to_appear(async () => {
    const new_batches = (await read_every_batch_the_probe_saw()).slice(batches_before_the_curl);
    return sum_of_accepted_lines(new_batches) >= 1 ? new_batches : undefined;
  });
  seen_lines.push(
    accepted_after_curl
      ? `Batches the probe saw after one curl: ${JSON.stringify(accepted_after_curl)}`
      : "No accepted line was seen after one curl within 10 seconds.",
  );

  const batches_before_health = (await read_every_batch_the_probe_saw()).length;
  const health = await fetch_text_and_status(`http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`);
  seen_lines.push(`GET /health answered ${health.status}`);
  const new_after_health = await wait_three_seconds_then_look_once(async () =>
    (await read_every_batch_the_probe_saw()).slice(batches_before_health),
  );
  seen_lines.push(`Batches the probe saw 3 seconds after /health: ${new_after_health.length} (accepted lines: ${sum_of_accepted_lines(new_after_health)})`);

  const passed = accepted_after_curl !== undefined && new_after_health.length === 0;
  return { row_in_words, passed, seen_lines, how_it_was_read: "seen through the tee probe" };
}
