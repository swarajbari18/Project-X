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

function names_of_functions_that_went_in(lines: LineAsStoredByTheDevLogService[]): Set<string> {
  const names = new Set<string>();
  for (const line of lines) {
    if ((line.moment === "function_went_in" || line.moment === "outside_call_went_in") && typeof line.function_name === "string" && line.function_name) {
      names.add(line.function_name);
    }
  }
  return names;
}

/** The scratch key of the batches the probe saw after `batches_before` batches, and how many different keys there were. */
export async function find_the_scratch_keys_the_probe_saw_after(batches_before: number): Promise<string[]> {
  const batches = (await read_every_batch_the_probe_saw()).slice(batches_before);
  return [...new Set(batches.filter((batch) => batch.which_watched_recording_tier === "tier_2" && batch.ephemeral_watch_key).map((batch) => batch.ephemeral_watch_key))];
}

export async function run_row_the_scratch_lines_include_went_in_for_the_registrar_functions(options: {
  scratch_key: string;
  read_lines: LineReader;
}): Promise<LiveRowResult> {
  const row_in_words =
    "The scratch lines hold function_went_in for handle_registrar_watched_request, accept_situation_write, at least one function from each of write_checks, situation_save and save_path_freshness, and the step that stores the owed notice and sets the alarm (build_and_write_pending_notice_rows, arm_retry_alarm)";
  const seen_lines: string[] = [];
  const names_by_folder = Object.fromEntries(
    FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION.map((folder) => [folder, list_function_names_declared_in_registrar_folder(folder)]),
  );
  for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
    seen_lines.push(`Functions declared in ${folder}/ (read from the original sources): ${names_by_folder[folder]!.length}`);
  }
  let last_lines: LineAsStoredByTheDevLogService[] = [];
  const missing_for = (lines: LineAsStoredByTheDevLogService[]): string[] => {
    const went_in = names_of_functions_that_went_in(lines);
    const missing: string[] = [];
    for (const required of ["handle_registrar_watched_request", "accept_situation_write", ...THE_OWED_NOTICE_AND_ALARM_STEP_FUNCTION_NAMES]) {
      if (!went_in.has(required)) {
        missing.push(required);
      }
    }
    for (const folder of FOLDERS_THAT_MUST_EACH_SHOW_ONE_FUNCTION) {
      if (!names_by_folder[folder]!.some((name) => went_in.has(name))) {
        missing.push(`(any function of ${folder}/)`);
      }
    }
    return missing;
  };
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
    "accept_situation_write is made directly by handle_accept_write, which is made directly by the Durable Object's fetch, which is made directly by handle_registrar_watched_request; every call carries the part Situation Registrar and none carries consumer";
  const seen_lines: string[] = [];
  let lines: LineAsStoredByTheDevLogService[] = [];
  await wait_for_something_to_appear(async () => {
    lines = await options.read_lines(options.scratch_key);
    return names_of_functions_that_went_in(lines).has("accept_situation_write") ? lines : undefined;
  });
  const calls = read_the_calls_as_stored(lines);
  const by_id = new Map(calls.map((call) => [call.call, call]));
  const caller_name_of = (call: CallAsStored | undefined) => (call ? by_id.get(call.called_by)?.name : undefined);
  const accept = calls.find((call) => call.name === "accept_situation_write");
  seen_lines.push(
    `accept call id ${accept?.call}; its called_by ${accept?.called_by}; that call is ${JSON.stringify(by_id.get(accept?.called_by ?? "") ?? null)}; one line without a resolved name, raw: ${JSON.stringify(lines.find((line) => line.moment === "function_went_in" && !line.function_name) ?? null).slice(0, 600)}`,
  );
  const direct_chain = [accept?.name, caller_name_of(accept)];
  const handle_accept_write = by_id.get(accept?.called_by ?? "");
  direct_chain.push(caller_name_of(handle_accept_write));
  const durable_object_fetch = by_id.get(handle_accept_write?.called_by ?? "");
  direct_chain.push(caller_name_of(durable_object_fetch));
  const expected_chain = ["accept_situation_write", "handle_accept_write", "fetch", "handle_registrar_watched_request"];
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
  seen_lines.push(`Direct callers, from accept_situation_write upward: ${direct_chain.map((name) => name ?? "(none)").join(" <- ")}`);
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

export async function run_row_a_forged_recording_door_header_gives_tier_2_under_a_new_scratch_key_and_no_home_row(options: {
  keys_already_seen_for_earlier_curls: string[];
}): Promise<LiveRowResult> {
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
  const home_before = await read_every_recording_key_on_home_through_the_workbench_program();
  const batches_before = (await read_every_batch_the_probe_saw()).length;
  const answer = send_the_locked_curl_to_the_registrar_copy({
    extra_header_line: `x-workbench-recording-door: ${forged_wire}`,
  });
  seen_lines.push(`Curl exit ${answer.exit_code}; answer starts: ${answer.answer_text.slice(0, 160)}`);
  const new_batches = await wait_for_something_to_appear(async () => {
    const batches = (await read_every_batch_the_probe_saw()).slice(batches_before);
    return batches.some((batch) => batch.accepted_line_count !== null && batch.accepted_line_count > 0) ? batches : undefined;
  });
  if (!new_batches) {
    seen_lines.push("No accepted batch was seen after the forged curl within 10 seconds.");
    return { row_in_words, passed: false, seen_lines, how_it_was_read: READ_THROUGH_THE_PROBE };
  }
  // The Durable Object's own batch can arrive a moment after the Worker's; wait once so every batch of this curl is counted.
  const all_batches_of_this_curl = await wait_three_seconds_then_look_once(async () => (await read_every_batch_the_probe_saw()).slice(batches_before));
  const tiers = [...new Set(all_batches_of_this_curl.map((batch) => batch.which_watched_recording_tier))];
  const tier_1_keys_seen = all_batches_of_this_curl.map((batch) => batch.recording_key_for_tier_1).filter(Boolean);
  const scratch_keys = [...new Set(all_batches_of_this_curl.map((batch) => batch.ephemeral_watch_key).filter(Boolean))];
  seen_lines.push(`Batches of this curl as the probe saw them: ${JSON.stringify(all_batches_of_this_curl)}`);
  seen_lines.push(`Tiers: ${tiers.join(", ")}; tier 1 keys: ${tier_1_keys_seen.length === 0 ? "none" : tier_1_keys_seen.join(", ")}; scratch keys: ${scratch_keys.join(", ")}`);
  const key_is_new = scratch_keys.length === 1 && !options.keys_already_seen_for_earlier_curls.includes(scratch_keys[0]!);
  const home_after = await read_every_recording_key_on_home_through_the_workbench_program();
  const new_home_keys = home_after.keys.filter((key) => !home_before.keys.includes(key));
  const forged_anywhere_on_home = home_after.raw_slice_text.includes(forged_recording_key) || home_after.raw_slice_text.includes(forged_thing_name);
  seen_lines.push(`Home recording keys before: ${home_before.keys.length}, after: ${home_after.keys.length}; new Home keys: ${new_home_keys.length === 0 ? "none" : new_home_keys.join(", ")}; forged key or thing name anywhere on Home: ${forged_anywhere_on_home}`);
  seen_lines.push(`The scratch key is new (not one of ${options.keys_already_seen_for_earlier_curls.length} earlier keys): ${key_is_new}`);
  const passed =
    tiers.length === 1 &&
    tiers[0] === "tier_2" &&
    tier_1_keys_seen.length === 0 &&
    key_is_new &&
    new_home_keys.length === 0 &&
    !forged_anywhere_on_home;
  return { row_in_words, passed, seen_lines, how_it_was_read: `${READ_THROUGH_THE_PROBE}; Home read from POST /workbench/poll_tick on port ${PRIVATE_PORTS.workbench_program.port}` };
}
