/**
 * Shared support for the offline checks that run small sample sources through the real mark
 * step and the real runtime.
 *
 * A sample source is written twice into a new folder: once as written (the unwatched copy) and
 * once after `mark_every_moment_in_one_source_file` has marked it (the watched copy). Both are
 * imported, so a check can run the same function both ways and compare. Folders are made under
 * the machine's temporary folder with a new unique name each time and are never deleted by a
 * check.
 *
 * `run_inside_a_scratch_recording` opens the same scopes a watched Worker opens for a request
 * that nobody started with a starter (a batch buffer, a call tree and a scratch recording), runs
 * the work, sends what was recorded to a made-up dev log service, and returns the lines that
 * service stored, in the order they arrived.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { mark_every_moment_in_one_source_file } from "../../dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file";
import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { remember_the_places_and_build_of_this_program } from "../../dev_log_machinery/dev_log_runtime/make_one_line";
import { mint_time_ordered_unique_string } from "../../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";
import { WatchedRecordingContext, run_inside_watched_recording_context } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogLineRow, DevLogPlaceRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export const COMPONENT_NAME_FOR_SAMPLES = "Sample Part For Offline Checks";

/* ---------- reporting ---------- */

const failures: string[] = [];

export function expect_that(description: string, condition: boolean, detail: string): void {
  if (condition) {
    console.log(`PASS: ${description}`);
  } else {
    console.log(`FAIL: ${description}\n      seen: ${detail}`);
    failures.push(description);
  }
}

export function finish_the_check_and_set_the_exit_code(): void {
  console.log(failures.length === 0 ? "\nAll checks in this file passed." : `\n${failures.length} check(s) failed:`);
  for (const description of failures) {
    console.log(`  - ${description}`);
  }
  process.exitCode = failures.length === 0 ? 0 : 1;
}

/* ---------- sample sources, written unwatched and watched ---------- */

export function make_a_fresh_folder_for_one_check(name_start: string): string {
  const unique_part = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}_${Math.random().toString(36).slice(2, 8)}`;
  const folder = path.join(os.tmpdir(), `project_x_offline_check_${name_start}_${unique_part}`);
  fs.mkdirSync(folder, { recursive: true });
  // Without this the sample would load as a CommonJS module and get its own copy of the runtime
  // (and its own AsyncLocalStorage), so nothing it recorded would reach the check.
  fs.writeFileSync(path.join(folder, "package.json"), '{ "type": "module" }\n', "utf8");
  return folder;
}

export type LoadedSample<Module> = {
  unwatched: Module;
  watched: Module;
  instrumented_text: string;
  folder_absolute: string;
  places: DevLogPlaceRow[];
};

/** The places of the last loaded sample, for the checks that read names from stored lines. */
let places_of_the_last_loaded_sample: DevLogPlaceRow[] = [];

export function places_of_the_sample(): DevLogPlaceRow[] {
  return places_of_the_last_loaded_sample;
}

/** Writes the sample as written and as marked, imports both, and hands back both modules. */
export async function load_sample_unwatched_and_watched<Module = Record<string, any>>(
  sample_name: string,
  source_text: string,
  options: { component_name?: string | undefined } = {},
): Promise<LoadedSample<Module>> {
  const folder = make_a_fresh_folder_for_one_check(sample_name);
  const unwatched_path = path.join(folder, `${sample_name}_unwatched.ts`);
  const watched_path = path.join(folder, `${sample_name}_watched.ts`);
  fs.writeFileSync(unwatched_path, source_text, "utf8");
  const places: DevLogPlaceRow[] = [];
  const marked = mark_every_moment_in_one_source_file(`${sample_name}_watched.ts`, source_text, {
    consumer_root_absolute: folder,
    component_name: "component_name" in options ? (options.component_name as string) : COMPONENT_NAME_FOR_SAMPLES,
    places,
    // The sample is the whole watched program: the checker resolves its names against it, as
    // the compile pipeline does for the real sources.
    watched_source_texts: new Map([[`${sample_name}_watched.ts`, source_text]]),
  });
  places_of_the_last_loaded_sample = places;
  remember_the_places_and_build_of_this_program(places, "offline_check_build", COMPONENT_NAME_FOR_SAMPLES);
  fs.writeFileSync(watched_path, marked.marked_text, "utf8");
  const unwatched = (await import(pathToFileURL(unwatched_path).href)) as Module;
  const watched = (await import(pathToFileURL(watched_path).href)) as Module;
  return { unwatched, watched, instrumented_text: marked.marked_text, folder_absolute: folder, places };
}

/* ---------- a made-up dev log service and a scratch recording ---------- */

export type MadeUpDevLogService = {
  env: { DEV_LOG_SERVICE: { fetch: typeof fetch } };
  lines_in_arrival_order: Array<DevLogLineRow & { part?: string }>;
  batches_received: number;
  attempts_made: number;
};

export function make_a_dev_log_service_that_stores_what_it_is_sent(
  how_it_answers: (attempt_number: number) => "accept" | "throw" | "refuse_with_500" = () => "accept",
): MadeUpDevLogService {
  const service: MadeUpDevLogService = {
    lines_in_arrival_order: [],
    batches_received: 0,
    attempts_made: 0,
    env: {
      DEV_LOG_SERVICE: {
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
          service.attempts_made += 1;
          const how = how_it_answers(service.attempts_made);
          if (how === "throw") {
            throw new Error("The dev log service is down (made up for this check).");
          }
          if (how === "refuse_with_500") {
            return new Response("refused (made up for this check)", { status: 500 });
          }
          const request = input instanceof Request ? input : new Request(String(input), init);
          const envelope = (await request.json()) as { lines: DevLogLineRow[]; part: string };
          service.batches_received += 1;
          service.lines_in_arrival_order.push(
            ...envelope.lines.map((line) => ({ ...line, part: envelope.part })),
          );
          return Response.json({ accepted_line_count: envelope.lines.length });
        }) as typeof fetch,
      },
    },
  };
  return service;
}

export async function run_inside_a_scratch_recording<T>(
  work: () => Promise<T> | T,
  service: MadeUpDevLogService = make_a_dev_log_service_that_stores_what_it_is_sent(),
): Promise<{ answer: T | undefined; error: unknown; whether_it_threw: boolean; rows: Array<DevLogLineRow & { part?: string }> }> {
  const context = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
    thing_name_for_home_row: "offline_check_scratch_recording",
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "scratch_http_fetch",
    trigger_words_for_temporary_run: "POST /offline_check",
  });
  let answer: T | undefined;
  let error: unknown;
  let whether_it_threw = false;
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(context, async () => {
        try {
          answer = await work();
        } catch (thrown) {
          whether_it_threw = true;
          error = thrown;
        }
        await flush_dev_log_batch_to_service(service.env);
      }),
    ),
  );
  return { answer, error, whether_it_threw, rows: service.lines_in_arrival_order };
}

/* ---------- reading the lines that were stored ---------- */

export type CallAsRecorded = {
  call: string;
  called_by: string;
  position: number;
  name: string;
  part: string;
};

function name_of_the_place(place_number: number): string {
  // The function name, with its class in front when the place has one: "Class.method".
  const place = places_of_the_last_loaded_sample.find((candidate) => candidate.place_number === place_number);
  if (!place) {
    return "";
  }
  return place.class_name ? `${place.class_name}.${place.function_name}` : place.function_name;
}

export function read_the_calls_that_went_in(rows: Array<DevLogLineRow & { part?: string }>): CallAsRecorded[] {
  return rows
    .filter((row) => row.moment === "function_went_in" || row.moment === "outside_call_went_in")
    .map((row) => ({
      call: row.call,
      called_by: row.called_by,
      position: Number(row.position),
      name: name_of_the_place(row.place),
      part: String(row.part ?? ""),
    }));
}

export function name_of_the_call(calls: CallAsRecorded[], call: string): string {
  return calls.find((candidate) => candidate.call === call)?.name ?? `(no call ${call})`;
}

/** The names of the calls with that name, each with the name of the call that made it. */
export function callers_of(calls: CallAsRecorded[], name: string): string[] {
  return calls.filter((candidate) => candidate.name === name).map((candidate) => name_of_the_call(calls, candidate.called_by));
}

export function whether_a_call_was_made_directly_by(calls: CallAsRecorded[], name: string, caller_name: string): boolean {
  const named = calls.filter((candidate) => candidate.name === name);
  return named.length > 0 && named.every((candidate) => name_of_the_call(calls, candidate.called_by) === caller_name);
}

/**
 * Whether every call named `name` has exactly this chain above it, from the call that made it up
 * to the root: `[caller, caller's caller, ...]`. The exact list, never just "below".
 */
export function whether_a_call_hangs_under_exactly(calls: CallAsRecorded[], name: string, chain_above: string[]): boolean {
  const named = calls.filter((candidate) => candidate.name === name);
  if (named.length === 0) {
    return false;
  }
  return named.every((candidate) => {
    const above: string[] = [];
    let caller = candidate.called_by;
    while (caller !== "0") {
      const found = calls.find((other) => other.call === caller);
      if (!found) {
        above.push(`(no call ${caller})`);
        break;
      }
      above.push(found.name);
      caller = found.called_by;
    }
    // The chain must end at the root, and it must be exactly the expected chain above the call.
    const reached_the_root = caller === "0";
    return reached_the_root && above.join(" -> ") === chain_above.join(" -> ");
  });
}

/** One line per call in tree order, indented by depth: `1 handle (caller 0, position 0, part X)`. */
export function print_the_call_tree(calls: CallAsRecorded[]): string[] {
  const children_of = new Map<string, CallAsRecorded[]>();
  const known = new Set(calls.map((call) => call.call));
  const roots: CallAsRecorded[] = [];
  const number_after_the_last_dash = (id: string) => Number(id.slice(id.lastIndexOf("-") + 1));
  for (const call of calls) {
    if (call.called_by === "0" || !known.has(call.called_by)) {
      roots.push(call);
    } else {
      children_of.set(call.called_by, [...(children_of.get(call.called_by) ?? []), call]);
    }
  }
  const order = (a: CallAsRecorded, b: CallAsRecorded) => a.position - b.position || number_after_the_last_dash(a.call) - number_after_the_last_dash(b.call);
  const lines: string[] = [];
  const walk = (call: CallAsRecorded, depth: number) => {
    lines.push(`${"  ".repeat(depth)}${call.name} [call ${call.call}, caller ${call.called_by}, position ${call.position}, part ${call.part}]`);
    for (const child of (children_of.get(call.call) ?? []).sort(order)) {
      walk(child, depth + 1);
    }
  };
  for (const root of roots.sort(order)) {
    walk(root, 0);
  }
  return lines;
}

/** Row indexes (arrival order) of the went_in and came_out rows of every call with that name. */
export function arrival_places_of(
  rows: Array<DevLogLineRow & { part?: string }>,
  name: string,
): { went_in: number[]; came_out: number[]; threw: number[] } {
  const calls_with_that_name = new Set(
    rows.filter((row) => row.moment === "function_went_in" && name_of_the_place(row.place) === name).map((row) => row.call),
  );
  const places = { went_in: [] as number[], came_out: [] as number[], threw: [] as number[] };
  rows.forEach((row, index) => {
    if (!calls_with_that_name.has(row.call)) {
      return;
    }
    if (row.moment === "function_went_in") places.went_in.push(index);
    if (row.moment === "function_came_out") places.came_out.push(index);
    if (row.moment === "threw") places.threw.push(index);
  });
  return places;
}

export function a_promise_that_settles_when_told<T>(): {
  promise: Promise<T>;
  fulfil: (value: T) => void;
  reject: (reason: unknown) => void;
} {
  let fulfil!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolve, rejecter) => {
    fulfil = resolve;
    reject = rejecter;
  });
  return { promise, fulfil, reject };
}

export async function let_pending_work_run_to_its_next_wait(): Promise<void> {
  // Several turns of the promise queue, so every chain that is ready has moved as far as it can.
  // No clock is used: each turn is one resolved promise.
  for (let turn = 0; turn < 50; turn += 1) {
    await Promise.resolve();
  }
}
