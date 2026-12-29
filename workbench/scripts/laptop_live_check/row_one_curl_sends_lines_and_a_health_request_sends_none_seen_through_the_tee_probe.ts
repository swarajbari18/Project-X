/**
 * Step 2 proof (no row id in the law for it): with the registrar copy running, one curl makes
 * the dev log service accept at least one line, and a /health request makes it accept none.
 * Seen through the tee probe, which sits between the registrar copy and the dev log service.
 *
 * The current product arms the situation object's retry alarm for the current time on the write
 * path, so the alarm wakes and makes its own tier-2 temporary runs while this row waits. The
 * row attributes every batch after /health from the probe's evidence (the envelope's recording
 * context and the lines stored under the scratch key): a batch of the armed alarm/delivery or
 * of the curl's own write path is not /health's, while a /health trigger, an unknown key, or an
 * entry that is neither is reported as not attributed.
 */
import {
  read_every_batch_the_probe_saw,
  read_scratch_lines_through_the_tee_probe,
  type BatchTheProbeSaw,
} from "./read_what_the_tee_probe_saw_and_the_lines_it_can_read_back";
import {
  lines_open_an_alarm_delivery_run,
  list_the_write_path_functions_missing_from,
} from "./rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl";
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

const THE_ALARM_JOIN_OPERATION_NAMES = new Set([
  "record_late_alarm_join",
  "forget_late_alarm_join",
  "claim_late_alarm_kept_run",
  "list_late_alarm_joins",
]);

export async function run_row_one_curl_sends_lines_and_a_health_request_sends_none_seen_through_the_tee_probe(): Promise<LiveRowResult> {
  const row_in_words = "One curl makes the dev log service accept at least one line, and a /health request makes it accept none";
  const seen_lines: string[] = [];
  const batches_before_the_curl = (await read_every_batch_the_probe_saw()).length;

  const answer = send_the_locked_curl_to_the_registrar_copy();
  seen_lines.push(`Curl exit ${answer.exit_code}; answer: ${answer.answer_text.slice(0, 400)}`);
  const accepted_after_curl = await wait_for_something_to_appear(async () => {
    const new_entries = (await read_every_batch_the_probe_saw()).slice(batches_before_the_curl);
    return sum_of_accepted_lines(new_entries.filter((entry) => entry.request_kind === "batch")) >= 1 ? new_entries : undefined;
  });
  seen_lines.push(
    accepted_after_curl
      ? `Batches the probe saw after one curl: ${JSON.stringify(accepted_after_curl)}`
      : "No accepted line was seen after one curl within 10 seconds.",
  );

  const entries_before_health = await read_every_batch_the_probe_saw();
  const batches_before_health = entries_before_health.length;
  const keys_known_before_health = new Set(
    entries_before_health
      .filter((entry) => entry.request_kind === "batch" && entry.ephemeral_watch_key)
      .map((entry) => entry.ephemeral_watch_key),
  );
  const health = await fetch_text_and_status(`http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`);
  seen_lines.push(`GET /health answered ${health.status}`);
  const new_entries_after_health = await wait_three_seconds_then_look_once(async () =>
    (await read_every_batch_the_probe_saw()).slice(batches_before_health),
  );
  const new_batches_after_health = new_entries_after_health.filter((entry) => entry.request_kind === "batch");
  const new_operations_after_health = new_entries_after_health.filter((entry) => entry.request_kind === "operation");
  const unreadable_after_health = new_entries_after_health.filter((entry) => entry.request_kind === "unreadable");
  const entries_with_health_trigger = new_batches_after_health.filter((entry) =>
    /\/health(\b|\?|$)/i.test(entry.trigger_words_for_temporary_run),
  );
  const disallowed_operations = new_operations_after_health.filter((entry) => !THE_ALARM_JOIN_OPERATION_NAMES.has(entry.operation_name));

  const entries_by_key = new Map<string, BatchTheProbeSaw[]>();
  for (const entry of new_batches_after_health) {
    const key = entry.ephemeral_watch_key;
    entries_by_key.set(key, [...(entries_by_key.get(key) ?? []), entry]);
  }
  const lines_by_key = new Map<string, Awaited<ReturnType<typeof read_scratch_lines_through_the_tee_probe>>>();
  for (const key of entries_by_key.keys()) {
    if (key) {
      lines_by_key.set(key, await read_scratch_lines_through_the_tee_probe(key));
    }
  }

  type KeyAccount = {
    key: string;
    known_before_health: boolean;
    context_is_alarm: boolean;
    context_is_curl_write_path: boolean;
    lines_are_alarm: boolean;
    lines_are_curl_write_path: boolean;
    attribution: string;
  };
  const accounts: KeyAccount[] = [];
  for (const [key, entries] of entries_by_key) {
    const lines = lines_by_key.get(key) ?? [];
    const context_is_alarm =
      key !== "" &&
      entries.every(
        (entry) =>
          entry.which_watched_recording_tier === "tier_2" &&
          entry.recording_key_for_tier_1 === "" &&
          /^notice delivery retry · S-/.test(entry.trigger_words_for_temporary_run) &&
          entry.how_this_run_was_started_when_known === "alarm_retry",
      );
    const context_is_curl_write_path =
      key !== "" &&
      entries.every(
        (entry) =>
          entry.which_watched_recording_tier === "tier_2" &&
          entry.recording_key_for_tier_1 === "" &&
          entry.trigger_words_for_temporary_run === "POST /situation/accept_write" &&
          entry.how_this_run_was_started_when_known === "scratch_http_fetch",
      );
    const lines_are_alarm = lines_open_an_alarm_delivery_run(lines);
    const lines_are_curl_write_path = list_the_write_path_functions_missing_from(lines).length === 0;
    const known_before_health = keys_known_before_health.has(key);
    let attribution = "not attributed to the alarm or the curl's write path";
    if (context_is_alarm && lines_are_alarm) {
      attribution = "the armed alarm/delivery (tier-2 temporary run)";
    } else if (context_is_curl_write_path && lines_are_curl_write_path) {
      attribution = "the curl's own write-path recording";
    }
    accounts.push({
      key,
      known_before_health,
      context_is_alarm,
      context_is_curl_write_path,
      lines_are_alarm,
      lines_are_curl_write_path,
      attribution,
    });
  }
  const unattributed_keys = accounts.filter((account) => account.attribution.startsWith("not attributed"));
  const alarm_batches = new_batches_after_health.filter((entry) => accounts.find((account) => account.key === entry.ephemeral_watch_key)?.context_is_alarm);
  const write_path_batches = new_batches_after_health.filter((entry) => accounts.find((account) => account.key === entry.ephemeral_watch_key)?.context_is_curl_write_path);

  seen_lines.push(
    `Entries 3 seconds after /health: ${new_entries_after_health.length} (batches: ${new_batches_after_health.length}, accepted lines: ${sum_of_accepted_lines(new_batches_after_health)}, alarm-join operations: ${new_operations_after_health.length}, unreadable: ${unreadable_after_health.length})`,
  );
  for (const account of accounts) {
    const entries = entries_by_key.get(account.key) ?? [];
    seen_lines.push(
      `Scratch key ${account.key || "(none)"}: ${account.known_before_health ? "known before /health" : "minted after /health"}; batches ${entries.length}; accepted lines ${sum_of_accepted_lines(entries)}; trigger words [${[...new Set(entries.map((entry) => entry.trigger_words_for_temporary_run))].join(" | ")}]; how started [${[...new Set(entries.map((entry) => entry.how_this_run_was_started_when_known))].join(" | ")}]; attributed to ${account.attribution}`,
    );
  }
  seen_lines.push(
    `After /health attributed: alarm/delivery batches ${alarm_batches.length} (${sum_of_accepted_lines(alarm_batches)} accepted lines); the curl's write-path batches ${write_path_batches.length} (${sum_of_accepted_lines(write_path_batches)} accepted lines); batches with a /health trigger ${entries_with_health_trigger.length}; keys not attributed ${unattributed_keys.length === 0 ? "none" : unattributed_keys.map((account) => account.key).join(", ")}`,
  );
  seen_lines.push(
    `Alarm-join operations after /health: ${new_operations_after_health.length === 0 ? "none" : [...new Set(new_operations_after_health.map((entry) => `${entry.operation_name} ${entry.answer_status}`))].join(", ")}; not alarm-join operations: ${disallowed_operations.length === 0 ? "none" : disallowed_operations.map((entry) => entry.operation_name || "(none)").join(", ")}`,
  );

  const passed =
    accepted_after_curl !== undefined &&
    health.status === 200 &&
    entries_with_health_trigger.length === 0 &&
    unattributed_keys.length === 0 &&
    disallowed_operations.length === 0 &&
    unreadable_after_health.length === 0;
  return { row_in_words, passed, seen_lines, how_it_was_read: "seen through the tee probe" };
}
