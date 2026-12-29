/**
 * Live rows about the lines one curl leaves behind: which functions went in, how the calls hang
 * together across the Worker and the Durable Object, and what a forged recording door header
 * does. Each row takes a line reader, so the probe reader used now can be swapped for the
 * workbench poll reader without changing the row.
 */
import fs from "node:fs";
import path from "node:path";

import {
  read_every_batch_the_probe_saw,
  read_scratch_lines_through_the_tee_probe,
  type LineAsStoredByTheDevLogService,
  type LineReader,
} from "./read_what_the_tee_probe_saw_and_the_lines_it_can_read_back";
import { REPOSITORY_ROOT_ABSOLUTE } from "./start_the_private_programs_around_a_temporary_registrar_copy";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import { PRIVATE_PORTS } from "./start_and_stop_wrangler_programs_on_private_ports";
import {
  wait_for_something_to_appear,
  wait_three_seconds_then_look_once,
  type LiveRowResult,
} from "./small_helpers_for_live_rows";

const REGISTRAR_ROOT_ABSOLUTE = path.join(REPOSITORY_ROOT_ABSOLUTE, "situation_registrar");
const FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION = ["write_checks", "situation_save", "save_path_freshness"] as const;
/**
 * LW5: the step that stores the owed notice and sets the alarm, as the registrar's code names it:
 * `build_and_write_pending_notice_rows` writes the pending-notice rows, and `arm_retry_alarm`
 * sets the object's alarm for the wake that drains them.
 */
const THE_OWED_NOTICE_AND_ALARM_STEP_FUNCTION_NAMES = ["build_and_write_pending_notice_rows", "arm_retry_alarm"] as const;
const READ_THROUGH_THE_PROBE = "seen through the probe; row not yet run as written";
const THE_WRITE_PATH_FUNCTIONS_THAT_MUST_APPEAR = ["handle_registrar_watched_request", "accept_situation_write", ...THE_OWED_NOTICE_AND_ALARM_STEP_FUNCTION_NAMES] as const;
const THE_ALARM_JOIN_OPERATION_NAMES = new Set(["record_late_alarm_join", "forget_late_alarm_join", "claim_late_alarm_kept_run", "list_late_alarm_joins"]);
const THE_PROBE_KIND_OF_A_BATCH = "batch" as const;

/** Names of the functions declared in the product files of one registrar folder, read from the original sources. */
export function list_function_names_declared_in_registrar_folder(folder_name: string): string[] {
  const folder = path.join(REGISTRAR_ROOT_ABSOLUTE, folder_name);
  const names = new Set<string>();
  for (const file of fs.readdirSync(folder)) {
    if (!file.endsWith(".ts") || file.endsWith(".d.ts")) {
      continue;
    }
    const text = fs.readFileSync(path.join(folder, file), "utf8");
    for (const match of text.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*[<(]/g)) {
      names.add(match[1]!);
    }
    for (const match of text.matchAll(/(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:async\s*)?\(/g)) {
      names.add(match[1]!);
    }
  }
  return [...names];
}

export function names_of_functions_that_went_in(lines: LineAsStoredByTheDevLogService[]): Set<string> {
  const names = new Set<string>();
  for (const line of lines) {
    if ((line.moment === "function_went_in" || line.moment === "outside_call_went_in") && typeof line.function_name === "string" && line.function_name) {
      names.add(line.function_name);
    }
  }
  return names;
}

const declared_function_names_by_folder = new Map<string, string[]>();
function declared_function_names_of_folder(folder_name: string): string[] {
  let names = declared_function_names_by_folder.get(folder_name);
  if (!names) {
    names = list_function_names_declared_in_registrar_folder(folder_name);
    declared_function_names_by_folder.set(folder_name, names);
  }
  return names;
}

/**
 * The write-path function names LW5 requires in the curl's own scratch recording, missing from
 * these lines: handle_registrar_watched_request, accept_situation_write, the owed-notice and
 * alarm step, and at least one function declared in each of write_checks, situation_save and
 * save_path_freshness.
 */
export function list_the_write_path_functions_missing_from_function_names(
  went_in: ReadonlySet<string>,
): string[] {
  const missing: string[] = [];
  for (const required of THE_WRITE_PATH_FUNCTIONS_THAT_MUST_APPEAR) {
    if (!went_in.has(required)) {
      missing.push(required);
    }
  }
  for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
    if (!declared_function_names_of_folder(folder).some((name) => went_in.has(name))) {
      missing.push(`(any function of ${folder}/)`);
    }
  }
  return missing;
}

export function list_the_write_path_functions_missing_from(lines: LineAsStoredByTheDevLogService[]): string[] {
  return list_the_write_path_functions_missing_from_function_names(
    names_of_functions_that_went_in(lines),
  );
}

/**
 * Whether these function names are a tier-2 alarm/delivery run the armed retry made by
 * itself: the alarm function went in, and no request handler or accept_situation_write did.
 */
export function names_open_an_alarm_delivery_run(went_in: ReadonlySet<string>): boolean {
  return went_in.has("alarm") && !went_in.has("handle_registrar_watched_request") && !went_in.has("accept_situation_write");
}

/**
 * Whether these lines are a tier-2 alarm/delivery run the armed retry made by itself: the alarm
 * function went in, and no request handler or accept_situation_write did.
 */
export function lines_open_an_alarm_delivery_run(lines: LineAsStoredByTheDevLogService[]): boolean {
  return names_open_an_alarm_delivery_run(names_of_functions_that_went_in(lines));
}

/** The scratch key of the batches the probe saw after `batches_before` batches, and how many different keys there were. */
export async function find_the_scratch_keys_the_probe_saw_after(batches_before: number): Promise<string[]> {
  const batches = (await read_every_batch_the_probe_saw()).slice(batches_before);
  return [
    ...new Set(
      batches
        .filter(
          (batch) =>
            batch.request_kind === THE_PROBE_KIND_OF_A_BATCH &&
            batch.which_watched_recording_tier === "tier_2" &&
            batch.ephemeral_watch_key,
        )
        .map((batch) => batch.ephemeral_watch_key),
    ),
  ];
}

export async function run_row_the_scratch_lines_include_went_in_for_the_registrar_functions(options: {
  scratch_key: string;
  read_lines: LineReader;
}): Promise<LiveRowResult> {
  const row_in_words =
    "The scratch lines hold function_went_in for handle_registrar_watched_request, accept_situation_write, at least one function from each of write_checks, situation_save and save_path_freshness, and the step that stores the owed notice and sets the alarm (build_and_write_pending_notice_rows, arm_retry_alarm)";
  const seen_lines: string[] = [];
  const names_by_folder = Object.fromEntries(
    FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION.map((folder) => [folder, declared_function_names_of_folder(folder)]),
  );
  for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
    seen_lines.push(`Functions declared in ${folder}/ (read from the original sources): ${names_by_folder[folder]!.length}`);
  }
  let last_lines: LineAsStoredByTheDevLogService[] = [];
  const missing_for = (lines: LineAsStoredByTheDevLogService[]): string[] => list_the_write_path_functions_missing_from(lines);
  const found = await wait_for_something_to_appear(async () => {
    last_lines = await options.read_lines(options.scratch_key);
    return missing_for(last_lines).length === 0 ? last_lines : undefined;
  });
  const went_in_names = [...names_of_functions_that_went_in(last_lines)];
  seen_lines.push(`Scratch key ${options.scratch_key}: ${last_lines.length} lines stored; functions that went in: ${went_in_names.join(", ")}`);
  if (!found) {
    seen_lines.push(`Not all required functions appeared within 10 seconds. Missing: ${missing_for(last_lines).join(", ")}`);
  } else {
    for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
      const shown = names_by_folder[folder]!.filter((name) => names_of_functions_that_went_in(found).has(name));
      seen_lines.push(`From ${folder}/: ${shown.join(", ")}`);
    }
  }
  // LW5 also reads the alarm's own run joined to this one; this script cannot open it.
  seen_lines.push(
    "The alarm's joined run is not reachable from this script: it reads scratch lines through the tee probe (tier 2 lines by scratch key), and the alarm line that opens the joined run is drawn on the finished attempt's run tab strip, which this script does not open.",
  );
  return { row_in_words, passed: found !== undefined, seen_lines, how_it_was_read: READ_THROUGH_THE_PROBE };
}

export async function run_row_every_call_has_one_went_in_and_every_caller_is_a_call_in_the_same_recording(options: {
  scratch_key: string;
  read_lines: LineReader;
}): Promise<LiveRowResult> {
  const row_in_words =
    "Each call id has exactly one function_went_in, every called_by other than 0 is a call in the same recording, and accept_situation_write is below handle_registrar_watched_request";
  const seen_lines: string[] = [];
  let lines: LineAsStoredByTheDevLogService[] = [];
  await wait_for_something_to_appear(async () => {
    lines = await options.read_lines(options.scratch_key);
    return names_of_functions_that_went_in(lines).has("accept_situation_write") ? lines : undefined;
  });
  // Every call opens with a went-in line: a watched function or an outside call.
  const went_in_rows = lines.filter((line) => line.moment === "function_went_in" || line.moment === "outside_call_went_in");
  const went_in_count_by_call = new Map<string, number>();
  for (const line of went_in_rows) {
    went_in_count_by_call.set(line.call, (went_in_count_by_call.get(line.call) ?? 0) + 1);
  }
  const calls_with_not_exactly_one = [...went_in_count_by_call].filter(([, count]) => count !== 1).map(([call, count]) => `${call} (${count})`);
  const known_calls = new Set(went_in_count_by_call.keys());
  const callers_not_in_the_recording = [...new Set(lines.map((line) => line.called_by))].filter((caller) => caller !== "0" && !known_calls.has(caller));
  const caller_of = new Map<string, string>();
  for (const line of went_in_rows) {
    caller_of.set(line.call, line.called_by);
  }
  const call_of = (name: string) => went_in_rows.find((line) => line.function_name === name)?.call;
  const handle_call = call_of("handle_registrar_watched_request");
  const accept_call = call_of("accept_situation_write");
  const chain: string[] = [];
  let walking = accept_call;
  while (walking !== undefined && walking !== "0" && !chain.includes(walking)) {
    chain.push(walking);
    walking = caller_of.get(walking);
  }
  const accept_is_below_handle = handle_call !== undefined && accept_call !== undefined && accept_call !== handle_call && chain.includes(handle_call);
  seen_lines.push(`${lines.length} lines stored under scratch key ${options.scratch_key}; ${went_in_rows.length} function_went_in lines; ${known_calls.size} different call ids`);
  seen_lines.push(`Call ids with other than exactly one function_went_in: ${calls_with_not_exactly_one.length === 0 ? "none" : calls_with_not_exactly_one.join(", ")}`);
  seen_lines.push(`called_by values (other than 0) that are not a call in this recording: ${callers_not_in_the_recording.length === 0 ? "none" : callers_not_in_the_recording.join(", ")}`);
  seen_lines.push(`handle_registrar_watched_request is call ${handle_call}; accept_situation_write is call ${accept_call}; the chain from accept_situation_write upwards: ${chain.join(" <- ")}`);
  seen_lines.push(
    `Calls as stored (call <- called_by at position, name): ${went_in_rows
      .map((line) => `${line.call} <- ${line.called_by} @${line.position} ${String(line.function_name ?? "")}`)
      .join(" | ")}`,
  );
  const passed =
    went_in_rows.length > 0 && calls_with_not_exactly_one.length === 0 && callers_not_in_the_recording.length === 0 && accept_is_below_handle;
  return { row_in_words, passed, seen_lines, how_it_was_read: READ_THROUGH_THE_PROBE };
}

type CallAsStored = { call: string; called_by: string; position: string; part: string; name: string; place: number };

function read_the_calls_as_stored(lines: LineAsStoredByTheDevLogService[]): CallAsStored[] {
  return lines
    .filter((line) => line.moment === "function_went_in" || line.moment === "outside_call_went_in")
    .map((line) => ({
      call: line.call,
      called_by: line.called_by,
      position: line.position,
      part: line.part,
      name: String(line.function_name ?? ""),
      place: line.place,
    }));
}

function number_after_the_last_dash(call_id: string): number {
  return Number(call_id.slice(call_id.lastIndexOf("-") + 1));
}

/**
 * The recorded tree, one line per call in tree order (a call, then its calls under it by
 * position, then by the number after the last dash): the call's number in tree order, its name,
 * its caller's name, its position and its part, indented by depth.
 */
export function print_the_recorded_call_tree(lines: LineAsStoredByTheDevLogService[]): string[] {
  const calls = read_the_calls_as_stored(lines);
  const by_id = new Map(calls.map((call) => [call.call, call]));
  const children_of = new Map<string, CallAsStored[]>();
  for (const call of calls) {
    const caller = by_id.has(call.called_by) ? call.called_by : "0";
    children_of.set(caller, [...(children_of.get(caller) ?? []), call]);
  }
  const printed: string[] = [];
  let number_in_tree_order = 0;
  const walk = (caller: string, depth: number) => {
    const children = [...(children_of.get(caller) ?? [])].sort(
      (a, b) => Number(a.position) - Number(b.position) || number_after_the_last_dash(a.call) - number_after_the_last_dash(b.call),
    );
    for (const call of children) {
      number_in_tree_order += 1;
      const caller_name = by_id.get(call.called_by)?.name ?? "(the root)";
      printed.push(`${"  ".repeat(depth)}${number_in_tree_order}. ${call.name}  (caller ${caller_name}, position ${call.position}, part ${call.part}, call id ${call.call})`);
      walk(call.call, depth + 1);
    }
  };
  walk("0", 0);
  return printed;
}

export async function run_row_the_calls_of_one_curl_hang_where_the_code_runs_them_and_carry_the_part_of_the_registrar(options: {
  scratch_key: string;
  read_lines: LineReader;
}): Promise<LiveRowResult> {
  const row_in_words =
    "accept_situation_write is made below the Durable Object's fetch, whose direct caller chain goes up to handle_registrar_watched_request; every call carries the part Situation Registrar and none carries consumer";
  const seen_lines: string[] = [];
  let lines: LineAsStoredByTheDevLogService[] = [];
  await wait_for_something_to_appear(async () => {
    lines = await options.read_lines(options.scratch_key);
    return names_of_functions_that_went_in(lines).has("accept_situation_write") ? lines : undefined;
  });
  const calls = read_the_calls_as_stored(lines);
  const by_id = new Map(calls.map((call) => [call.call, call]));
  const accept = calls.find((call) => call.name === "accept_situation_write");
  seen_lines.push(
    `accept call id ${accept?.call}; its called_by ${accept?.called_by}; that call is ${JSON.stringify(by_id.get(accept?.called_by ?? "") ?? null)}; one line without a resolved name, raw: ${JSON.stringify(lines.find((line) => line.moment === "function_went_in" && !line.function_name) ?? null).slice(0, 600)}`,
  );
  const direct_chain_names: string[] = [];
  const direct_chain_seen = new Set<string>();
  let walking_directly = accept;
  while (walking_directly !== undefined && !direct_chain_seen.has(walking_directly.call)) {
    direct_chain_seen.add(walking_directly.call);
    direct_chain_names.push(walking_directly.name);
    walking_directly = by_id.get(walking_directly.called_by);
  }
  const expected_chain = ["accept_situation_write", "fetch", "handle_registrar_watched_request"];
  // The chain is transitive: callbacks and outside calls are calls too, so there may be frames between.
  let chain_is_direct = true;
  let walking_from = accept;
  for (const name of expected_chain) {
    const seen: string[] = [];
    while (walking_from !== undefined && walking_from.name !== name && !seen.includes(walking_from.call)) {
      seen.push(walking_from.call);
      walking_from = by_id.get(walking_from.called_by);
    }
    if (walking_from === undefined || walking_from.name !== name) {
      chain_is_direct = false;
      break;
    }
  }
  const parts = [...new Set(calls.map((call) => call.part))];
  seen_lines.push(`Direct callers, from accept_situation_write upward: ${direct_chain_names.join(" <- ")}`);
  seen_lines.push(`Parts seen on calls: ${parts.join(", ")}`);
  seen_lines.push("The recorded tree of the locked curl:");
  for (const printed of print_the_recorded_call_tree(lines)) {
    seen_lines.push(`  ${printed}`);
  }
  const passed = chain_is_direct && parts.length === 1 && parts[0] === "Situation Registrar";
  return { row_in_words, passed, seen_lines, how_it_was_read: READ_THROUGH_THE_PROBE };
}

async function read_every_recording_key_on_home_through_the_workbench_program(): Promise<{ keys: string[]; raw_slice_text: string }> {
  const answer = await fetch(`http://localhost:${PRIVATE_PORTS.workbench_program.port}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      poll_client_request_version: 1,
      which_screen_is_visible: "home",
      whether_home_rows_are_frozen: false,
      open_watch_tabs: [],
      laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  const body = (await answer.json()) as { home_screen_slice?: unknown };
  const raw_slice_text = JSON.stringify(body.home_screen_slice ?? null);
  const keys = [...new Set([...raw_slice_text.matchAll(/"recording_key":"([^"]+)"/g)].map((match) => match[1]!))];
  return { keys, raw_slice_text };
}

export async function run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row(): Promise<LiveRowResult> {
  const row_in_words = "A curl with a forged x-workbench-recording-door header gives tier 2 lines under a new scratch key and no Home row";
  const seen_lines: string[] = [];
  const forged_recording_key = `forged-recording-key-${Date.now()}`;
  const forged_thing_name = "forged_thing_from_a_curl_header";
  const forged_wire = JSON.stringify({
    watched_recording_context: {
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: forged_recording_key,
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: forged_thing_name,
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "story",
    },
    calling_call_id: "1",
    position_under_calling_call: 9,
  });
  const entries_before = await read_every_batch_the_probe_saw();
  const keys_known_before = new Set(
    entries_before
      .filter((entry) => entry.request_kind === THE_PROBE_KIND_OF_A_BATCH && entry.ephemeral_watch_key)
      .map((entry) => entry.ephemeral_watch_key),
  );
  const home_before = await read_every_recording_key_on_home_through_the_workbench_program();
  const batches_before = entries_before.length;
  const answer = send_the_locked_curl_to_the_registrar_copy({
    extra_header_line: `x-workbench-recording-door: ${forged_wire}`,
  });
  seen_lines.push(`Curl exit ${answer.exit_code}; answer starts: ${answer.answer_text.slice(0, 160)}`);
  const new_batches = await wait_for_something_to_appear(async () => {
    const batches = (await read_every_batch_the_probe_saw()).slice(batches_before);
    return batches.some((batch) => batch.request_kind === THE_PROBE_KIND_OF_A_BATCH && batch.accepted_line_count !== null && batch.accepted_line_count > 0)
      ? batches
      : undefined;
  });
  if (!new_batches) {
    seen_lines.push("No accepted batch was seen after the forged curl within 10 seconds.");
    return { row_in_words, passed: false, seen_lines, how_it_was_read: READ_THROUGH_THE_PROBE };
  }
  // The Durable Object's own batch can arrive a moment after the Worker's, and the armed retry
  // alarm makes its own temporary runs meanwhile; wait once so every batch of this curl and
  // every alarm run around it is counted.
  const all_entries_of_this_curl = await wait_three_seconds_then_look_once(async () => (await read_every_batch_the_probe_saw()).slice(batches_before));
  const batch_entries = all_entries_of_this_curl.filter((entry) => entry.request_kind === THE_PROBE_KIND_OF_A_BATCH);
  const operation_entries = all_entries_of_this_curl.filter((entry) => entry.request_kind === "operation");
  const unreadable_entries = all_entries_of_this_curl.filter((entry) => entry.request_kind === "unreadable");
  const tiers = [...new Set(batch_entries.map((entry) => entry.which_watched_recording_tier))];
  const tier_1_keys_seen = batch_entries.map((entry) => entry.recording_key_for_tier_1).filter(Boolean);
  const scratch_keys = [...new Set(batch_entries.map((entry) => entry.ephemeral_watch_key).filter(Boolean))];
  const new_scratch_keys = scratch_keys.filter((key) => !keys_known_before.has(key));
  const forged_in_batch_context = batch_entries.filter(
    (entry) => entry.recording_key_for_tier_1 === forged_recording_key || entry.thing_name_for_home_row === forged_thing_name,
  );

  // Pick the forged curl's own write-path recording by what its lines hold, not by key order:
  // the armed retry alarm makes its own tier-2 scratch recordings around it.
  const lines_by_key = new Map<string, LineAsStoredByTheDevLogService[]>();
  const alarm_keys = new Set<string>();
  const read_key_lines = async (key: string): Promise<LineAsStoredByTheDevLogService[]> => {
    const lines = await read_scratch_lines_through_the_tee_probe(key);
    lines_by_key.set(key, lines);
    return lines;
  };
  let forged_write_path_key: string | undefined;
  let write_path_candidates: string[] = [];
  await wait_for_something_to_appear(async () => {
    const hits: string[] = [];
    for (const key of new_scratch_keys) {
      if (alarm_keys.has(key)) {
        continue;
      }
      const lines = await read_key_lines(key);
      if (list_the_write_path_functions_missing_from(lines).length === 0) {
        hits.push(key);
      } else if (lines_open_an_alarm_delivery_run(lines)) {
        alarm_keys.add(key);
      }
    }
    if (hits.length > 0) {
      write_path_candidates = hits;
      return hits;
    }
    return undefined;
  });
  if (write_path_candidates.length === 1) {
    forged_write_path_key = write_path_candidates[0];
  }
  for (const key of new_scratch_keys) {
    if (!lines_by_key.has(key)) {
      await read_key_lines(key);
    }
  }
  const entries_for_key = (key: string) => batch_entries.filter((entry) => entry.ephemeral_watch_key === key);
  const write_path_entries = forged_write_path_key ? entries_for_key(forged_write_path_key) : [];
  const write_path_context_holds = (entries: typeof batch_entries, key: string) =>
    entries.length > 0 &&
    entries.every(
      (entry) =>
        entry.which_watched_recording_tier === "tier_2" &&
        entry.recording_key_for_tier_1 === "" &&
        entry.trigger_words_for_temporary_run === "POST /situation/accept_write" &&
        entry.how_this_run_was_started_when_known === "scratch_http_fetch" &&
        entry.thing_name_for_home_row === "" &&
        entry.attempt_number_for_thing === 0,
    ) &&
    forged_write_path_key === key;
  const unexpected_new_keys = new_scratch_keys.filter((key) => {
    if (key === forged_write_path_key) {
      return !write_path_context_holds(write_path_entries, key);
    }
    const entries = entries_for_key(key);
    const context_says_alarm_temporary_work =
      entries.length > 0 &&
      entries.every(
        (entry) =>
          entry.which_watched_recording_tier === "tier_2" &&
          entry.recording_key_for_tier_1 === "" &&
          /^notice delivery retry · S-/.test(entry.trigger_words_for_temporary_run) &&
          entry.how_this_run_was_started_when_known === "alarm_retry",
      );
    const lines = lines_by_key.get(key) ?? [];
    return !context_says_alarm_temporary_work || !lines_open_an_alarm_delivery_run(lines);
  });
  const operations_are_alarm_joins = operation_entries.every((entry) => THE_ALARM_JOIN_OPERATION_NAMES.has(entry.operation_name));
  const key_is_new = forged_write_path_key !== undefined && !keys_known_before.has(forged_write_path_key);

  seen_lines.push(
    `Entries of this curl: ${batch_entries.length} batch(es), ${operation_entries.length} alarm-join operation(s) (${operation_entries.length === 0 ? "none" : [...new Set(operation_entries.map((entry) => `${entry.operation_name} ${entry.answer_status}`))].join(", ")}), ${unreadable_entries.length} unreadable`,
  );
  for (const key of scratch_keys) {
    const entries = entries_for_key(key);
    const classification =
      key === forged_write_path_key
        ? "the forged curl's write-path recording"
        : keys_known_before.has(key)
          ? "an earlier run still sending"
          : alarm_keys.has(key)
            ? "an alarm/delivery recording"
            : "unclassified";
    seen_lines.push(
      `Scratch key ${key}: ${keys_known_before.has(key) ? "known before the curl" : "new"}, ${classification}; tier(s) [${[...new Set(entries.map((entry) => entry.which_watched_recording_tier))].join(", ")}]; batches ${entries.length}; accepted lines ${entries.reduce((sum, entry) => sum + (entry.accepted_line_count ?? 0), 0)}; trigger words [${[...new Set(entries.map((entry) => entry.trigger_words_for_temporary_run))].join(" | ")}]; how started [${[...new Set(entries.map((entry) => entry.how_this_run_was_started_when_known))].join(" | ")}]`,
    );
  }
  seen_lines.push(`Tiers: ${tiers.join(", ")}; tier 1 keys: ${tier_1_keys_seen.length === 0 ? "none" : tier_1_keys_seen.join(", ")}; scratch keys: ${scratch_keys.join(", ")}`);
  seen_lines.push(
    `New scratch keys since before the curl: ${new_scratch_keys.length === 0 ? "none" : new_scratch_keys.join(", ")}; write-path key: ${forged_write_path_key ?? "none"}; new keys not proved alarm temporary work: ${unexpected_new_keys.length === 0 ? "none" : unexpected_new_keys.join(", ")}`,
  );
  const home_after = await read_every_recording_key_on_home_through_the_workbench_program();
  const new_home_keys = home_after.keys.filter((key) => !home_before.keys.includes(key));
  const forged_anywhere_on_home = home_after.raw_slice_text.includes(forged_recording_key) || home_after.raw_slice_text.includes(forged_thing_name);
  seen_lines.push(`Home recording keys before: ${home_before.keys.length}, after: ${home_after.keys.length}; new Home keys: ${new_home_keys.length === 0 ? "none" : new_home_keys.join(", ")}; forged key or thing name anywhere on Home: ${forged_anywhere_on_home}`);
  seen_lines.push(`The write-path scratch key is new (not one of ${keys_known_before.size} keys known before the curl): ${key_is_new}; forged key or thing name in any batch context: ${forged_in_batch_context.length === 0 ? "no" : JSON.stringify(forged_in_batch_context)}`);
  const passed =
    batch_entries.length > 0 &&
    tiers.length === 1 &&
    tiers[0] === "tier_2" &&
    tier_1_keys_seen.length === 0 &&
    forged_in_batch_context.length === 0 &&
    unreadable_entries.length === 0 &&
    operations_are_alarm_joins &&
    write_path_candidates.length === 1 &&
    key_is_new &&
    unexpected_new_keys.length === 0 &&
    new_home_keys.length === 0 &&
    !forged_anywhere_on_home;
  return { row_in_words, passed, seen_lines, how_it_was_read: `${READ_THROUGH_THE_PROBE}; Home read from POST /workbench/poll_tick on port ${PRIVATE_PORTS.workbench_program.port}` };
}
