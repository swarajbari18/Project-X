/**
 * Page checks for the curl tab, with no browser. It starts the three real programs on the private
 * ports, loads the real page code (boot, poll loop, click handler, painters) on the test stand-in
 * for the page, and points the page's fetch at the live workbench program's port. Then it
 * sends the locked curl and looks at what the page drew: the tab in the bar, which screen is
 * showing, the map, the strip.
 *
 * The stand-in cannot parse HTML, so a painted region is read back as the markup text the painter
 * stored, and the map as the "N boxes" text the map painter writes into a stand-in element.
 *
 * Run from the repository root with the environment the owner's rules name:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_page_checks_for_the_curl_tab_without_a_browser.ts
 *
 * Rejected: a browser (the page checks read the drawn HTML without one); Playwright.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { boot_whiteboard_client_on_first_load } from "../../whiteboard/boot_whiteboard_client_on_first_load";
import { build_map_paint_contents_for_the_run_page, read_last_run_slices } from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  input_card_body_html,
  map_keyboard_escape,
  pin_words_when_the_pointer_rests_on_an_input_or_output_node,
  scale_of_the_whole_run_fit_with_no_eighteen_percent_floor,
  type MapPaintContents,
} from "../../whiteboard/paint_run_map_from_layout_payload";
import {
  create_empty_whiteboard_client_session,
  get_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  set_walk_step,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  build_run_map_layout_from_recorded_run,
  read_recorded_run_from_dev_log_lines,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { trigger_words_of_an_alarm_without_a_story } from "../../starters/run_a_late_alarm_with_its_own_kept_run";
import { apply_poll_tick_json_to_screen, type PollTickJsonForScreen } from "../../whiteboard/apply_poll_tick_json_to_screen";
import { walk_finished_run } from "../../whiteboard/handle_walk_and_map_keyboard";
import { create_a_map_painter_stand_in_document } from "../../tests/gate/a_page_stand_in_for_the_map_painters";
import { make_the_whiteboard_layout_css } from "../../whiteboard/whiteboard_static_shell_bytes";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { run_one_poll_tick_against_workbench_program } from "../../whiteboard/run_poll_loop_against_workbench_program";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import {
  restart_only_the_dev_log_service,
  start_the_three_programs_for_the_curl_tab_rows,
  stop_the_three_programs_by_process_id,
  whether_nothing_answers_on_port,
  type CurlTabWorld,
} from "./run_the_live_rows_for_the_curl_tab";
import { sleep_for_milliseconds, fetch_text_and_status, wait_for_something_to_appear, type LiveRowResult } from "./small_helpers_for_live_rows";
import {
  list_the_write_path_functions_missing_from_function_names,
  names_open_an_alarm_delivery_run,
} from "./rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import { PRIVATE_PORTS, exit_code_for_a_run_that_may_have_left_a_process } from "./start_and_stop_wrangler_programs_on_private_ports";

const WORKBENCH_BASE_URL = `http://localhost:${PRIVATE_PORTS.workbench_program.port}`;
const SCRATCH_TAB_MARKER_IN_BAR = "opened-tab is-scratch";
const here = path.dirname(fileURLToPath(import.meta.url));
const CSS_ABSOLUTE = path.resolve(here, "../../whiteboard/whiteboard_layout.css");

type ClickListener = (event: unknown) => void;

type PageUnderCheck = {
  doc: ReturnType<typeof create_minimal_whiteboard_document>;
  fetch_the_page_uses: (input: string, init?: RequestInit) => Promise<Response>;
  /** While true, a close never reaches the program, so only the page's own closed list keeps a closed key shut. */
  swallow_scratch_deletes: { value: boolean };
  /** While true, the delete answer is held back, so the page must keep the tab until that answer returns. */
  delay_scratch_deletes_ms: { value: number };
  /** While true, the delete answers with a failure, so the tab must stay and the page must say the close did not finish. */
  fail_scratch_deletes: { value: boolean };
  /** While true, every poll throws, as if the workbench program cannot be reached. */
  refuse_every_poll: { value: boolean };
  /** While true, the page's poll asks as if it knew nothing: generation 0 and an empty closed list. */
  forget_scratch_discovery_in_each_poll: { value: boolean };
  poll_bodies_sent: Record<string, unknown>[];
  tick: () => Promise<void>;
  click_on_the_bar: (action: "open" | "close" | "open-running", tab_key: string) => void;
  click_on_home_attempt: (recording_key: string) => void;
  stop_the_poll_loop: () => void;
};

async function open_the_page_on_the_live_workbench_program(): Promise<PageUnderCheck> {
  const doc = create_minimal_whiteboard_document();
  const click_listeners: ClickListener[] = [];
  (doc as unknown as { addEventListener: (type: string, listener: ClickListener) => void }).addEventListener = (type, listener) => {
    if (type === "click") {
      click_listeners.push(listener);
    }
  };
  const swallow_scratch_deletes = { value: false };
  const delay_scratch_deletes_ms = { value: 0 };
  const fail_scratch_deletes = { value: false };
  const refuse_every_poll = { value: false };
  const forget_scratch_discovery_in_each_poll = { value: false };
  const poll_bodies_sent: Record<string, unknown>[] = [];
  const fetch_the_page_uses = async (input: string, init?: RequestInit): Promise<Response> => {
    if (input === "/workbench/poll_tick" && refuse_every_poll.value) {
      throw new Error("the workbench program cannot be reached");
    }
    if (input === "/workbench/scratch_delete_bucket" && swallow_scratch_deletes.value) {
      return new Response(JSON.stringify({ deleted: true }), { status: 200 });
    }
    if (input === "/workbench/scratch_delete_bucket" && fail_scratch_deletes.value) {
      return new Response("the delete did not finish", { status: 500 });
    }
    if (input === "/workbench/scratch_delete_bucket" && delay_scratch_deletes_ms.value > 0) {
      await sleep_for_milliseconds(delay_scratch_deletes_ms.value);
    }
    let sent_init = init;
    if (input === "/workbench/poll_tick" && typeof init?.body === "string") {
      const body = JSON.parse(init.body) as Record<string, unknown>;
      if (forget_scratch_discovery_in_each_poll.value) {
        body.last_poll_generation_seen_for_scratch_discovery = 0;
        body.ephemeral_watch_keys_closed_by_user_this_session = [];
      }
      poll_bodies_sent.push(body);
      sent_init = { ...init, body: JSON.stringify(body) };
    }
    return fetch(`${WORKBENCH_BASE_URL}${input}`, sent_init);
  };
  const { stop_poll } = await boot_whiteboard_client_on_first_load(doc, fetch_the_page_uses as typeof fetch);
  stop_poll();
  return {
    doc,
    fetch_the_page_uses,
    swallow_scratch_deletes,
    delay_scratch_deletes_ms,
    fail_scratch_deletes,
    refuse_every_poll,
    forget_scratch_discovery_in_each_poll,
    poll_bodies_sent,
    tick: () => run_one_poll_tick_against_workbench_program(doc, fetch_the_page_uses),
    click_on_the_bar: (action, tab_key) => {
      const event = {
        target: {
          closest: (selector: string) =>
            selector === "[data-bar-act]"
              ? { dataset: { barAct: action, tabKey: tab_key, recordingKey: tab_key } }
              : null,
        },
        stopPropagation: () => {},
      };
      for (const listener of click_listeners) {
        listener(event);
      }
    },
    click_on_home_attempt: (recording_key: string) => {
      const event = {
        target: {
          closest: (selector: string) =>
            selector === "[data-home-act]"
              ? { dataset: { homeAct: "open-attempt", recordingKey: recording_key } }
              : selector === "[data-bar-act]"
                ? null
                : null,
        },
        stopPropagation: () => {},
      };
      for (const listener of click_listeners) {
        listener(event);
      }
    },
    stop_the_poll_loop: stop_poll,
  };
}

function read_region(page: PageUnderCheck, region_id: string): string {
  return page.doc.getElementById(region_id)?.innerHTML ?? "";
}

function count_scratch_tabs_painted_in_the_bar(page: PageUnderCheck): number {
  return read_region(page, "whiteboard-bar").split(SCRATCH_TAB_MARKER_IN_BAR).length - 1;
}

/** The scratch tab keys painted in the bar, in the order the bar draws them. */
function scratch_tab_keys_painted_in_the_bar(page: PageUnderCheck): string[] {
  const bar = read_region(page, "whiteboard-bar");
  const keys: string[] = [];
  for (const match of bar.matchAll(/class="opened-tab is-scratch[^"]*"[^>]*data-tab-key="([^"]+)"/g)) {
    keys.push(match[1]!);
  }
  return keys;
}

function scratch_tab_keys_the_page_holds(): string[] {
  return get_whiteboard_client_session()
    .opened_tabs_in_bar.filter((tab) => tab.tab_kind === "tier_2_scratch")
    .map((tab) => tab.tab_key);
}

/** Runs a poll tick every 300 ms until the condition holds or twelve seconds pass. Returns whether it held. */
async function tick_until(page: PageUnderCheck, condition: () => boolean): Promise<boolean> {
  const deadline = Date.now() + 12_000;
  for (;;) {
    await page.tick();
    if (condition()) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await sleep_for_milliseconds(300);
  }
}

async function tick_a_few_times(page: PageUnderCheck, how_many: number): Promise<void> {
  for (let counter = 0; counter < how_many; counter += 1) {
    await page.tick();
    await sleep_for_milliseconds(300);
  }
}

function describe_what_the_page_holds(page: PageUnderCheck, registry: ScratchRunRegistry): string {
  const s = get_whiteboard_client_session();
  const held = scratch_tab_keys_the_page_holds();
  const painted = scratch_tab_keys_painted_in_the_bar(page);
  const write_path = keys_classified_as(registry, held, "curl_write_path");
  const alarm = keys_classified_as(registry, held, "alarm_delivery");
  const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
  return `scratch tabs held [${held.join(", ")}]; write-path keys (${write_path.length}) [${write_path.join(", ")}]; alarm/delivery keys (${alarm.length}) [${alarm.join(", ")}]; unclassified keys (${unclassified.length}) [${unclassified.join(", ")}]; scratch tabs painted in the bar ${count_scratch_tabs_painted_in_the_bar(page)} [${painted.join(", ")}]; screen ${s.which_screen_is_visible}; current tab ${s.current_tab_key}`;
}

function read_box_count_painted_in_the_map(page: PageUnderCheck): number | undefined {
  const text = page.doc.getElementById("whiteboard-map")?.textContent ?? "";
  const found = /^(\d+) boxes$/.exec(text);
  return found ? Number(found[1]) : undefined;
}

/** The stand-in map only writes "N boxes". The run itself is known from the strip key and a function name that belongs to the scratch run. */
function scratch_run_drawn_for_key(key: string): { strip_key: string | undefined; holds_accept_situation_write: boolean; function_names: string[] } {
  const slices = read_last_run_slices();
  const function_names = (slices.map?.layout.boxes ?? []).map((box) => box.function_name);
  const strip_key = slices.strip?.recording_key;
  return {
    strip_key,
    holds_accept_situation_write: strip_key === key && function_names.includes("accept_situation_write"),
    function_names,
  };
}

function looked_at_scratch_is_the_run_drawn(key: string): boolean {
  const drawn = scratch_run_drawn_for_key(key);
  return drawn.strip_key === key && drawn.holds_accept_situation_write;
}

const THE_CURLS_WRITE_PATH_TRIGGER_WORDS = "POST /situation/accept_write";

type ScratchRunObservation = {
  key: string;
  function_names: Set<string>;
  trigger_words: string;
  boxes: Array<Record<string, unknown>>;
};

type ScratchRunClassification =
  | { kind: "curl_write_path"; key: string; observation: ScratchRunObservation; reason: string }
  | { kind: "alarm_delivery"; key: string; observation: ScratchRunObservation; reason: string }
  | { kind: "unclassified"; key: string; observation: ScratchRunObservation | undefined; reason: string };

type ScratchRunRegistry = {
  classifications: Map<string, ScratchRunClassification>;
  observations: Map<string, ScratchRunObservation>;
};

function new_scratch_run_registry(): ScratchRunRegistry {
  return { classifications: new Map(), observations: new Map() };
}

/**
 * The same honest classification the curl-tab live rows use: the curl's write-path recording
 * requires all required write-path functions and exactly the write request's trigger words; an
 * armed alarm/delivery recording holds `alarm` without a request handler or
 * accept_situation_write and names the notice delivery retry trigger. Anything else is unclassified and fails a
 * row rather than being ignored.
 */
function classify_one_scratch_run(observation: ScratchRunObservation): ScratchRunClassification {
  const missing = list_the_write_path_functions_missing_from_function_names(observation.function_names);
  if (missing.length === 0 && observation.trigger_words === THE_CURLS_WRITE_PATH_TRIGGER_WORDS) {
    return {
      kind: "curl_write_path",
      key: observation.key,
      observation,
      reason: `all required write-path functions and trigger ${JSON.stringify(THE_CURLS_WRITE_PATH_TRIGGER_WORDS)}`,
    };
  }
  if (missing.length === 0) {
    return {
      kind: "unclassified",
      key: observation.key,
      observation,
      reason: `all required write-path functions but trigger words are ${JSON.stringify(observation.trigger_words)}, not ${JSON.stringify(THE_CURLS_WRITE_PATH_TRIGGER_WORDS)}`,
    };
  }
  if (
    names_open_an_alarm_delivery_run(observation.function_names) &&
    /^notice delivery retry · S-/.test(observation.trigger_words)
  ) {
    return {
      kind: "alarm_delivery",
      key: observation.key,
      observation,
      reason: "holds alarm without handle_registrar_watched_request or accept_situation_write, and its trigger words name the notice delivery retry",
    };
  }
  const sample_names = [...observation.function_names].slice(0, 12).join(", ");
  return {
    kind: "unclassified",
    key: observation.key,
    observation,
    reason: `missing write-path functions [${missing.join(", ") || "none"}]; not an alarm/delivery run (needs alarm and no request handler or accept_situation_write); trigger words ${JSON.stringify(observation.trigger_words)}; function names [${sample_names || "none"}]`,
  };
}

/** Reads one scratch key's functions and trigger words through a real workbench poll record. */
async function observe_scratch_run_through_workbench_poll(world: CurlTabWorld, key: string): Promise<ScratchRunObservation> {
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      poll_client_request_version: 1,
      which_screen_is_visible: "run_tab",
      whether_home_rows_are_frozen: false,
      laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
      open_watch_tabs: [
        {
          which_watched_recording_tier: "tier_2",
          ephemeral_watch_key_for_tier_2: key,
          display_line_number_after_which_to_read: 0,
          client_known_line_identities: [],
        },
      ],
    }),
  });
  if (answer.status !== 200) {
    throw new Error(`The workbench poll for scratch key ${key} answered status ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  const parsed = JSON.parse(answer.text) as Record<string, unknown>;
  const tab = ((parsed.per_tab_new_watch_lines as Record<string, unknown> | undefined)?.[key]) as
    | { trigger_words_for_temporary_run?: string }
    | undefined;
  const boxes = (((parsed.run_map_layout_slice as { layout?: { boxes?: Array<Record<string, unknown>> } } | undefined)?.layout?.boxes) ?? []) as Array<Record<string, unknown>>;
  const function_names = new Set(boxes.map((box) => String(box.function_name ?? "")).filter((name) => name.length > 0));
  return {
    key,
    function_names,
    trigger_words: typeof tab?.trigger_words_for_temporary_run === "string" ? tab.trigger_words_for_temporary_run : "",
    boxes,
  };
}

async function classify_scratch_keys_once(world: CurlTabWorld, registry: ScratchRunRegistry, keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    const known = registry.classifications.get(key);
    if (known && known.kind !== "unclassified") {
      continue;
    }
    const observation = await observe_scratch_run_through_workbench_poll(world, key);
    registry.observations.set(key, observation);
    registry.classifications.set(key, classify_one_scratch_run(observation));
  }
}

async function classify_all_of_the_keys(world: CurlTabWorld, registry: ScratchRunRegistry, keys: readonly string[]): Promise<boolean> {
  const finished = await wait_for_something_to_appear(async () => {
    await classify_scratch_keys_once(world, registry, keys);
    const pending = keys.filter((key) => {
      const known = registry.classifications.get(key);
      return !known || known.kind === "unclassified";
    });
    return pending.length === 0 ? true : undefined;
  });
  return finished === true;
}

function keys_classified_as(registry: ScratchRunRegistry, keys: readonly string[], kind: "curl_write_path" | "alarm_delivery"): string[] {
  return keys.filter((key) => registry.classifications.get(key)?.kind === kind);
}

function keys_not_classified_as_write_path_or_alarm(registry: ScratchRunRegistry, keys: readonly string[]): string[] {
  return keys.filter((key) => {
    const known = registry.classifications.get(key);
    return !known || known.kind === "unclassified";
  });
}

function describe_scratch_classifications(registry: ScratchRunRegistry, keys: readonly string[]): string[] {
  if (keys.length === 0) {
    return ["Scratch key classifications: none"];
  }
  return keys.map((key) => {
    const classification = registry.classifications.get(key);
    const observation = registry.observations.get(key);
    const sample_names = observation ? [...observation.function_names].slice(0, 12).join(", ") : "none";
    return `Scratch key ${key}: ${classification?.kind ?? "not classified"}${classification ? ` (${classification.reason})` : ""}; trigger words ${JSON.stringify(observation?.trigger_words ?? "")}; boxes ${observation?.boxes.length ?? 0}; function names [${sample_names || "none"}]`;
  });
}

function keys_have_no_duplicates(keys: readonly string[]): boolean {
  return keys.length === new Set(keys).size;
}

function painted_scratch_tabs_match_held(page: PageUnderCheck): boolean {
  const held = scratch_tab_keys_the_page_holds();
  const painted = scratch_tab_keys_painted_in_the_bar(page);
  return (
    keys_have_no_duplicates(held) &&
    keys_have_no_duplicates(painted) &&
    painted.length === held.length &&
    count_scratch_tabs_painted_in_the_bar(page) === painted.length &&
    held.every((key) => painted.includes(key))
  );
}

type ScratchTabHonesty = {
  held: string[];
  painted: string[];
  write_path: string[];
  alarm: string[];
  unclassified: string[];
  all_classified: boolean;
  held_unique: boolean;
  painted_unique: boolean;
  painted_matches_held: boolean;
  passed: boolean;
};

/** Classifies every held scratch tab and checks no unclassified key or duplicate held/painted tab is ignored. */
async function check_the_held_scratch_tabs(
  world: CurlTabWorld,
  page: PageUnderCheck,
  registry: ScratchRunRegistry,
): Promise<ScratchTabHonesty> {
  const held = scratch_tab_keys_the_page_holds();
  const all_classified = await classify_all_of_the_keys(world, registry, held);
  const painted = scratch_tab_keys_painted_in_the_bar(page);
  const write_path = keys_classified_as(registry, held, "curl_write_path");
  const alarm = keys_classified_as(registry, held, "alarm_delivery");
  const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
  const held_unique = keys_have_no_duplicates(held);
  const painted_unique = keys_have_no_duplicates(painted);
  const painted_matches_held =
    held_unique &&
    painted_unique &&
    painted.length === held.length &&
    count_scratch_tabs_painted_in_the_bar(page) === painted.length &&
    held.every((key) => painted.includes(key));
  return {
    held,
    painted,
    write_path,
    alarm,
    unclassified,
    all_classified,
    held_unique,
    painted_unique,
    painted_matches_held,
    passed: all_classified && unclassified.length === 0 && held_unique && painted_unique && painted_matches_held,
  };
}

function describe_scratch_tab_honesty(honesty: ScratchTabHonesty): string {
  return `Scratch tab honesty: held (${honesty.held.length}) [${honesty.held.join(", ")}]; write-path (${honesty.write_path.length}) [${honesty.write_path.join(", ")}]; alarm/delivery (${honesty.alarm.length}) [${honesty.alarm.join(", ")}]; unclassified (${honesty.unclassified.length}) [${honesty.unclassified.join(", ")}]; all held classified: ${honesty.all_classified}; held keys duplicate-free: ${honesty.held_unique}; painted keys (${honesty.painted.length}) [${honesty.painted.join(", ")}]; painted keys duplicate-free: ${honesty.painted_unique}; painted keys match held keys: ${honesty.painted_matches_held}`;
}

/** Ticks the page every 300 ms until a newly appeared key classifies as a curl write-path run. */
async function tick_until_new_write_path_after(
  world: CurlTabWorld,
  page: PageUnderCheck,
  registry: ScratchRunRegistry,
  keys_before: readonly string[],
): Promise<boolean> {
  const deadline = Date.now() + 12_000;
  for (;;) {
    await page.tick();
    const held = scratch_tab_keys_the_page_holds();
    await classify_scratch_keys_once(world, registry, held);
    const fresh = keys_classified_as(registry, held, "curl_write_path").filter((key) => !keys_before.includes(key));
    if (fresh.length >= 1) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await sleep_for_milliseconds(300);
  }
}

function fixture_line_for_the_page_checks(
  over: Partial<DevLogLineForLayout> & { call: string; moment: string; display_line_number: number },
): DevLogLineForLayout {
  return { called_by: "0", position: "0", data: {}, time: 1000 + over.display_line_number, ...over };
}

function fixture_lines_for_card_and_follow(steps = 1): DevLogLineForLayout[] {
  const lines: DevLogLineForLayout[] = [
    fixture_line_for_the_page_checks({ call: "1", moment: "function_went_in", display_line_number: 1, data: { given: "root" } }),
    fixture_line_for_the_page_checks({ call: "2", called_by: "1", position: "1", moment: "function_went_in", display_line_number: 2, data: { given: "child" } }),
    fixture_line_for_the_page_checks({ call: "2", called_by: "1", position: "1", moment: "function_came_out", display_line_number: 3, data: { answer: "ok" } }),
    fixture_line_for_the_page_checks({ call: "1", moment: "function_came_out", display_line_number: 4, data: { answer: "done" } }),
  ];
  let display = 5;
  if (steps > 1) {
    for (let index = 3; index < 3 + steps; index += 1) {
      lines.push(
        fixture_line_for_the_page_checks({
          call: String(index + 1),
          called_by: "1",
          position: String(index),
          moment: "function_went_in",
          display_line_number: display++,
          data: { given: `extra arg ${index}` },
        }),
      );
      lines.push(
        fixture_line_for_the_page_checks({
          call: String(index + 1),
          called_by: "1",
          position: String(index),
          moment: "function_came_out",
          display_line_number: display++,
          data: { answer: `extra answer ${index}` },
        }),
      );
    }
  }
  lines.push(fixture_line_for_the_page_checks({ call: "0", moment: "run ended", display_line_number: display++, data: { outcome: "finished" } }));
  return lines;
}

function contents_for_the_page_checks(
  layout: ReturnType<typeof build_run_map_layout_from_recorded_run>,
  step_index: number,
  whether_at_rest: boolean,
): MapPaintContents {
  return {
    identity: "live-page-card-fixture",
    layout,
    whether_live: false,
    step_index,
    whether_at_rest,
    compare_boxes: null,
    compare_io: null,
    attempt_number: 1,
    thing_name: "live_page_fixture_story",
    next_attempt_number: 2,
  };
}

export async function run_the_page_checks(world: CurlTabWorld): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  const seed = await fetch(`${WORKBENCH_BASE_URL}/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const seed_body = (await seed.json()) as { recording_key?: string };
  const kept_key = seed_body.recording_key;
  const page = await open_the_page_on_the_live_workbench_program();
  const registry = new_scratch_run_registry();
  await tick_a_few_times(page, 2);

  /* 1. One curl adds one write-path tab, by itself, and the screen does not switch.
     Armed alarm/delivery tabs may appear beside it; each must classify as alarm/delivery and be painted. */
  let first_key: string | undefined;
  {
    const keys_before_the_curl = scratch_tab_keys_the_page_holds();
    const seen_lines = [`Before any curl: ${describe_what_the_page_holds(page, registry)}`];
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl exit code ${curl.exit_code}; answer starts: ${curl.answer_text.slice(0, 80)}`);
    const appeared = await tick_until_new_write_path_after(world, page, registry, keys_before_the_curl);
    await tick_a_few_times(page, 4);
    const held = scratch_tab_keys_the_page_holds();
    await classify_all_of_the_keys(world, registry, held);
    const new_keys = held.filter((key) => !keys_before_the_curl.includes(key));
    const write_path = keys_classified_as(registry, held, "curl_write_path");
    const new_write_path = write_path.filter((key) => !keys_before_the_curl.includes(key));
    const alarm = keys_classified_as(registry, held, "alarm_delivery");
    const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
    const painted = scratch_tab_keys_painted_in_the_bar(page);
    first_key = write_path.length === 1 ? write_path[0] : undefined;
    const held_unique = keys_have_no_duplicates(held);
    const painted_unique = keys_have_no_duplicates(painted);
    const painted_matches = painted_scratch_tabs_match_held(page);
    const s = get_whiteboard_client_session();
    seen_lines.push(`After the curl and several polls: ${describe_what_the_page_holds(page, registry)}`);
    seen_lines.push(...describe_scratch_classifications(registry, new_keys));
    seen_lines.push(`New keys since before the curl (${new_keys.length}) [${new_keys.join(", ")}]; new curl write-path keys (${new_write_path.length}) [${new_write_path.join(", ")}]; alarm/delivery keys (${alarm.length}) [${alarm.join(", ")}]; unclassified keys (${unclassified.length}) [${unclassified.join(", ")}]; held keys duplicate-free: ${held_unique}; painted keys duplicate-free: ${painted_unique}; painted keys match held keys: ${painted_matches}`);
    results.push({
      row_in_words: "One curl adds exactly one striped tab to the bar by itself and the screen stays where it was",
      passed:
        appeared &&
        new_write_path.length === 1 &&
        write_path.length === 1 &&
        new_write_path[0] === first_key &&
        unclassified.length === 0 &&
        held_unique &&
        painted_unique &&
        painted_matches &&
        s.which_screen_is_visible === "home" &&
        s.current_tab_key === "home",
      seen_lines,
    });
  }

  /* 2. The same key never adds a second tab, even when the program offers it again.
     Alarm/delivery tabs that legitimately appear are classified and counted separately; no duplicates. */
  {
    const seen_lines: string[] = [];
    page.forget_scratch_discovery_in_each_poll.value = true;
    await tick_a_few_times(page, 4);
    page.forget_scratch_discovery_in_each_poll.value = false;
    const replayed = page.poll_bodies_sent.filter((body) => body.last_poll_generation_seen_for_scratch_discovery === 0).length;
    const held = scratch_tab_keys_the_page_holds();
    await classify_all_of_the_keys(world, registry, held);
    const write_path = keys_classified_as(registry, held, "curl_write_path");
    const alarm = keys_classified_as(registry, held, "alarm_delivery");
    const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
    const painted = scratch_tab_keys_painted_in_the_bar(page);
    const held_unique = keys_have_no_duplicates(held);
    const painted_unique = keys_have_no_duplicates(painted);
    const painted_matches = painted_scratch_tabs_match_held(page);
    seen_lines.push(`Polls sent that asked from generation 0 with an empty closed list: ${replayed}`);
    seen_lines.push(`After the program offered the same key again: ${describe_what_the_page_holds(page, registry)}`);
    seen_lines.push(...describe_scratch_classifications(registry, held));
    seen_lines.push(`Write-path keys (${write_path.length}) [${write_path.join(", ")}] expected exactly 1${first_key ? ` (${first_key})` : ""}; alarm/delivery keys (${alarm.length}) [${alarm.join(", ")}]; unclassified keys (${unclassified.length}) [${unclassified.join(", ")}]; held keys duplicate-free: ${held_unique}; painted keys duplicate-free: ${painted_unique}; painted keys match held keys: ${painted_matches}`);
    results.push({
      row_in_words: "A key the program offers again never adds a second tab",
      passed:
        replayed >= 4 &&
        first_key !== undefined &&
        write_path.length === 1 &&
        write_path[0] === first_key &&
        unclassified.length === 0 &&
        held_unique &&
        painted_unique &&
        painted_matches,
      seen_lines,
    });
  }

  /* 3. The page sends the three scratch discovery fields on every poll. */
  {
    const last = page.poll_bodies_sent.filter((body) => body.last_poll_generation_seen_for_scratch_discovery !== 0).slice(-1)[0];
    const seen_lines = [`A normal poll the page sent carried: generation ${JSON.stringify(last?.last_poll_generation_seen_for_scratch_discovery)}, start id ${JSON.stringify(last?.last_dev_log_service_start_id_seen)}, closed list ${JSON.stringify(last?.ephemeral_watch_keys_closed_by_user_this_session)}`];
    const honesty = await check_the_held_scratch_tabs(world, page, registry);
    seen_lines.push(describe_scratch_tab_honesty(honesty));
    if (honesty.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
    }
    results.push({
      row_in_words: "Every poll the page sends carries the generation, the start id and the closed list it holds",
      passed:
        typeof last?.last_poll_generation_seen_for_scratch_discovery === "number" &&
        (last.last_poll_generation_seen_for_scratch_discovery as number) >= 1 &&
        typeof last?.last_dev_log_service_start_id_seen === "string" &&
        Array.isArray(last?.ephemeral_watch_keys_closed_by_user_this_session) &&
        honesty.passed,
      seen_lines,
    });
  }

  /* 4. Opening the tab shows the map of every function that ran, and the strip of a temporary run. */
  {
    const seen_lines: string[] = [];
    const first_is_write_path = first_key !== undefined && registry.classifications.get(first_key)?.kind === "curl_write_path";
    if (!first_key || !first_is_write_path) {
      seen_lines.push(...describe_scratch_classifications(registry, first_key ? [first_key] : []));
      results.push({ row_in_words: "Opening the striped tab shows the map and the strip of a temporary run", passed: false, seen_lines: [...seen_lines, "There was no classified curl write-path tab to open."] });
    } else {
      const write_path_key = first_key;
      page.click_on_the_bar("open", write_path_key);
      const drawn = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(write_path_key) && read_region(page, "whiteboard-run-strip").length > 0);
      const honesty = await check_the_held_scratch_tabs(world, page, registry);
      const boxes = read_box_count_painted_in_the_map(page);
      const scratch_drawn = scratch_run_drawn_for_key(write_path_key);
      const strip = read_region(page, "whiteboard-run-strip");
      seen_lines.push(`After opening the tab: ${describe_what_the_page_holds(page, registry)}`);
      seen_lines.push(describe_scratch_tab_honesty(honesty));
      if (honesty.unclassified.length > 0) {
        seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
      }
      seen_lines.push(...describe_scratch_classifications(registry, [write_path_key]));
      seen_lines.push(`Strip key drawn: ${scratch_drawn.strip_key}; wanted scratch key ${write_path_key}`);
      seen_lines.push(`Map holds accept_situation_write: ${scratch_drawn.holds_accept_situation_write}; function names start: ${scratch_drawn.function_names.slice(0, 6).join(", ")}`);
      seen_lines.push(`Stand-in map text (not the proof): ${boxes === undefined ? "nothing" : `${boxes} boxes`}`);
      seen_lines.push(`Strip markup: ${strip}`);
      const at = (text: string) => strip.indexOf(text);
      const wanted_in_order = [at(">finished<") >= 0 ? at(">finished<") : at(">running<"), at(">scratch<"), at(">POST /situation/accept_write<"), at('data-strip-act="walk-previous"')];
      const not_wanted = ["<strong>", "previous-attempt", "next-attempt", "attempt ", 'data-strip-act="notes"', 'data-strip-act="compare-with"', "Notes", "Compare with", "last record"];
      const found_not_wanted = not_wanted.filter((text) => strip.includes(text));
      seen_lines.push(`Left to right positions of the state word, "scratch", the trigger, walking controls: ${wanted_in_order.join(", ")}`);
      seen_lines.push(`Things the strip must not hold, found: ${found_not_wanted.length === 0 ? "none" : found_not_wanted.join(", ")}`);
      const mono_trigger = /class="[^"]*\bmono\b[^"]*">POST \/situation\/accept_write</.test(strip);
      seen_lines.push(`The trigger is in fixed-width type: ${mono_trigger}`);
      /* The input card: the stand-in page does not open cards, so the page's own card function is given what the live program sent. */
      const slices = read_last_run_slices();
      const words_of_an_editor = ["<textarea", "Run with this input", "run-input"];
      let input_card_of_the_temporary_run = "";
      let input_card_of_a_kept_run_for_control = "";
      if (slices.strip && slices.map) {
        const contents = build_map_paint_contents_for_the_run_page(slices.strip, slices.map);
        input_card_of_the_temporary_run = input_card_body_html(contents);
        input_card_of_a_kept_run_for_control = input_card_body_html({ ...contents, whether_temporary_run: false });
      }
      const editor_words_in_temporary_card = words_of_an_editor.filter((text) => input_card_of_the_temporary_run.includes(text));
      const editor_words_in_kept_card_control = words_of_an_editor.filter((text) => input_card_of_a_kept_run_for_control.includes(text));
      seen_lines.push(`Input card of the temporary run holds the recorded input and no editor: card has ${input_card_of_the_temporary_run.length} characters; editor words found: ${editor_words_in_temporary_card.length === 0 ? "none" : editor_words_in_temporary_card.join(", ")}`);
      seen_lines.push(`Control, the same card for a kept run, holds the editor words: ${editor_words_in_kept_card_control.join(", ") || "none"}`);
      const input_card_has_no_editor =
        input_card_of_the_temporary_run.includes('data-io="input"') &&
        editor_words_in_temporary_card.length === 0 &&
        editor_words_in_kept_card_control.length === words_of_an_editor.length;
      results.push({
        row_in_words: "Opening the striped tab draws that scratch run, named by its strip key and by accept_situation_write, and a strip that says the state word, then scratch, then POST /situation/accept_write, then the walking controls, with no story, attempt, notes or compare words, and the input card has no editor and no Run with this input",
        passed:
          drawn &&
          looked_at_scratch_is_the_run_drawn(write_path_key) &&
          honesty.passed &&
          input_card_has_no_editor &&
          wanted_in_order.every((position) => position >= 0) &&
          wanted_in_order[0]! < wanted_in_order[1]! &&
          wanted_in_order[1]! < wanted_in_order[2]! &&
          wanted_in_order[2]! < wanted_in_order[3]! &&
          mono_trigger &&
          found_not_wanted.length === 0,
        seen_lines,
      });
    }
  }

  /* 5. A second curl adds a second write-path tab without switching, and the tab looked at is the one drawn.
     Alarm/delivery tabs are classified separately; unclassified or duplicate tabs fail the row. */
  let second_key: string | undefined;
  {
    const seen_lines: string[] = [];
    const keys_before_second_curl = scratch_tab_keys_the_page_holds();
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Second curl exit code ${curl.exit_code}`);
    const appeared = await tick_until_new_write_path_after(world, page, registry, keys_before_second_curl);
    await tick_a_few_times(page, 3);
    const held = scratch_tab_keys_the_page_holds();
    await classify_all_of_the_keys(world, registry, held);
    const write_path = keys_classified_as(registry, held, "curl_write_path");
    const new_write_path = write_path.filter((key) => !keys_before_second_curl.includes(key));
    const alarm = keys_classified_as(registry, held, "alarm_delivery");
    const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
    const painted = scratch_tab_keys_painted_in_the_bar(page);
    second_key = new_write_path.length === 1 ? new_write_path[0] : undefined;
    const held_unique = keys_have_no_duplicates(held);
    const painted_unique = keys_have_no_duplicates(painted);
    const painted_matches = painted_scratch_tabs_match_held(page);
    const s = get_whiteboard_client_session();
    seen_lines.push(`After the second curl: ${describe_what_the_page_holds(page, registry)}`);
    seen_lines.push(...describe_scratch_classifications(registry, held));
    seen_lines.push(`New curl write-path keys since before the second curl (${new_write_path.length}) [${new_write_path.join(", ")}]; write-path keys held (${write_path.length}) [${write_path.join(", ")}]; alarm/delivery keys held (${alarm.length}) [${alarm.join(", ")}]; unclassified keys held (${unclassified.length}) [${unclassified.join(", ")}]; held keys duplicate-free: ${held_unique}; painted keys duplicate-free: ${painted_unique}; painted keys match held keys: ${painted_matches}`);
    const still_on_first_tab = s.current_tab_key === first_key && s.which_screen_is_visible === "run_tab";
    seen_lines.push(`Still looking at the first tab: ${still_on_first_tab}; the strip drawn belongs to ${read_last_run_slices().strip?.recording_key}`);
    let drawn_after_switch = false;
    if (second_key) {
      page.click_on_the_bar("open", second_key);
      drawn_after_switch = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(second_key!));
      const second_drawn = scratch_run_drawn_for_key(second_key);
      seen_lines.push(`After opening the second tab, the strip drawn belongs to ${second_drawn.strip_key}; map holds accept_situation_write: ${second_drawn.holds_accept_situation_write}; classification: ${registry.classifications.get(second_key)?.kind ?? "not classified"}`);
    }
    results.push({
      row_in_words: "A second curl adds a second tab without switching away from the tab being looked at, and opening the second tab draws the second run, not the first",
      passed:
        appeared &&
        second_key !== undefined &&
        second_key !== first_key &&
        new_write_path.length === 1 &&
        write_path.length === 2 &&
        first_key !== undefined &&
        write_path.includes(first_key) &&
        write_path.includes(second_key) &&
        unclassified.length === 0 &&
        held_unique &&
        painted_unique &&
        painted_matches &&
        still_on_first_tab &&
        drawn_after_switch,
      seen_lines,
    });
  }

  /* 6. A closed write-path tab stays closed while a new curl adds a new write-path tab.
     Alarm/delivery tabs are classified separately; duplicates, unclassified keys or a returned closed key fail. */
  {
    const seen_lines: string[] = [];
    const held_at_start = scratch_tab_keys_the_page_holds();
    const initial_all_classified = await classify_all_of_the_keys(world, registry, held_at_start);
    const closed_key = first_key;
    const second_write_path_key = second_key;
    if (
      !closed_key ||
      !second_write_path_key ||
      closed_key === second_write_path_key ||
      registry.classifications.get(closed_key)?.kind !== "curl_write_path" ||
      registry.classifications.get(second_write_path_key)?.kind !== "curl_write_path" ||
      !held_at_start.includes(closed_key) ||
      !held_at_start.includes(second_write_path_key)
    ) {
      seen_lines.push(...describe_scratch_classifications(registry, [closed_key, second_write_path_key].filter((key): key is string => key !== undefined)));
      results.push({ row_in_words: "A closed tab stays closed while a new curl adds a new tab", passed: false, seen_lines: [...seen_lines, "There were not two held, classified curl write-path tabs to start from."] });
    } else {
      page.swallow_scratch_deletes.value = true;
      page.click_on_the_bar("close", closed_key);
      await sleep_for_milliseconds(300);
      seen_lines.push(`After closing the first tab (the delete is held back, so only the page's own closed list can keep it shut): ${describe_what_the_page_holds(page, registry)}`);
      await tick_a_few_times(page, 4);
      const held_plain = scratch_tab_keys_the_page_holds();
      await classify_all_of_the_keys(world, registry, held_plain);
      const write_path_plain = keys_classified_as(registry, held_plain, "curl_write_path");
      const alarm_plain = keys_classified_as(registry, held_plain, "alarm_delivery");
      const unclassified_plain = keys_not_classified_as_write_path_or_alarm(registry, held_plain);
      const painted_plain = scratch_tab_keys_painted_in_the_bar(page);
      const plain_unique = keys_have_no_duplicates(held_plain) && keys_have_no_duplicates(painted_plain);
      const plain_painted_matches = painted_scratch_tabs_match_held(page);
      const closed_after_plain_polls = !held_plain.includes(closed_key);
      seen_lines.push(`After four ordinary polls: ${describe_what_the_page_holds(page, registry)}`);
      seen_lines.push(`Ordinary polls: closed key present: ${!closed_after_plain_polls}; write-path keys (${write_path_plain.length}) [${write_path_plain.join(", ")}]; alarm/delivery keys (${alarm_plain.length}) [${alarm_plain.join(", ")}]; unclassified keys (${unclassified_plain.length}) [${unclassified_plain.join(", ")}]; held keys duplicate-free: ${keys_have_no_duplicates(held_plain)}; painted keys duplicate-free: ${keys_have_no_duplicates(painted_plain)}; painted keys match held keys: ${plain_painted_matches}`);
      page.forget_scratch_discovery_in_each_poll.value = true;
      await tick_a_few_times(page, 4);
      page.forget_scratch_discovery_in_each_poll.value = false;
      const held_replayed = scratch_tab_keys_the_page_holds();
      await classify_all_of_the_keys(world, registry, held_replayed);
      const write_path_replayed = keys_classified_as(registry, held_replayed, "curl_write_path");
      const alarm_replayed = keys_classified_as(registry, held_replayed, "alarm_delivery");
      const unclassified_replayed = keys_not_classified_as_write_path_or_alarm(registry, held_replayed);
      const painted_replayed = scratch_tab_keys_painted_in_the_bar(page);
      const replayed_unique = keys_have_no_duplicates(held_replayed) && keys_have_no_duplicates(painted_replayed);
      const replayed_painted_matches = painted_scratch_tabs_match_held(page);
      const closed_after_replayed_polls = !held_replayed.includes(closed_key);
      seen_lines.push(`After four polls that asked as if the page knew nothing (generation 0, empty closed list): ${describe_what_the_page_holds(page, registry)}`);
      seen_lines.push(`Replayed discovery polls: closed key present: ${!closed_after_replayed_polls}; write-path keys (${write_path_replayed.length}) [${write_path_replayed.join(", ")}]; alarm/delivery keys (${alarm_replayed.length}) [${alarm_replayed.join(", ")}]; unclassified keys (${unclassified_replayed.length}) [${unclassified_replayed.join(", ")}]; held keys duplicate-free: ${keys_have_no_duplicates(held_replayed)}; painted keys duplicate-free: ${keys_have_no_duplicates(painted_replayed)}; painted keys match held keys: ${replayed_painted_matches}`);
      const keys_before_third_curl = scratch_tab_keys_the_page_holds();
      const curl = send_the_locked_curl_to_the_registrar_copy();
      seen_lines.push(`Third curl exit code ${curl.exit_code}`);
      const appeared = await tick_until_new_write_path_after(world, page, registry, keys_before_third_curl);
      await tick_a_few_times(page, 3);
      page.swallow_scratch_deletes.value = false;
      const held = scratch_tab_keys_the_page_holds();
      await classify_all_of_the_keys(world, registry, held);
      const write_path = keys_classified_as(registry, held, "curl_write_path");
      const new_write_path = write_path.filter((key) => !keys_before_third_curl.includes(key));
      const alarm = keys_classified_as(registry, held, "alarm_delivery");
      const unclassified = keys_not_classified_as_write_path_or_alarm(registry, held);
      const painted = scratch_tab_keys_painted_in_the_bar(page);
      const third_key = new_write_path.length === 1 ? new_write_path[0] : undefined;
      const held_unique = keys_have_no_duplicates(held);
      const painted_unique = keys_have_no_duplicates(painted);
      const painted_matches = painted_scratch_tabs_match_held(page);
      seen_lines.push(`After the third curl: ${describe_what_the_page_holds(page, registry)}`);
      seen_lines.push(...describe_scratch_classifications(registry, held.filter((key) => !keys_before_third_curl.includes(key))));
      seen_lines.push(`Third curl new write-path keys (${new_write_path.length}) [${new_write_path.join(", ")}]; write-path keys held (${write_path.length}) [${write_path.join(", ")}]; alarm/delivery keys held (${alarm.length}) [${alarm.join(", ")}]; unclassified keys held (${unclassified.length}) [${unclassified.join(", ")}]; closed key present after the third curl: ${held.includes(closed_key)}; held keys duplicate-free: ${held_unique}; painted keys duplicate-free: ${painted_unique}; painted keys match held keys: ${painted_matches}`);
      results.push({
        row_in_words: "A closed tab stays closed, even when the program offers its key again, while a new curl adds a new tab",
        passed:
          initial_all_classified &&
          closed_after_plain_polls &&
          write_path_plain.length === 1 &&
          write_path_plain[0] === second_write_path_key &&
          unclassified_plain.length === 0 &&
          plain_unique &&
          plain_painted_matches &&
          closed_after_replayed_polls &&
          write_path_replayed.length === 1 &&
          write_path_replayed[0] === second_write_path_key &&
          unclassified_replayed.length === 0 &&
          replayed_unique &&
          replayed_painted_matches &&
          appeared &&
          third_key !== undefined &&
          third_key !== closed_key &&
          third_key !== second_write_path_key &&
          new_write_path.length === 1 &&
          write_path.length === 2 &&
          write_path.includes(second_write_path_key) &&
          write_path.includes(third_key) &&
          !held.includes(closed_key) &&
          unclassified.length === 0 &&
          held_unique &&
          painted_unique &&
          painted_matches,
        seen_lines,
      });
    }
  }

  /* 7. A kept tab may be open while a write-path scratch tab is looked at. The strip key and the map must be the scratch run. */
  {
    const seen_lines: string[] = [];
    const honesty_before = await check_the_held_scratch_tabs(world, page, registry);
    const scratch = keys_classified_as(registry, honesty_before.held, "curl_write_path")[0];
    seen_lines.push(`Seeded kept key ${kept_key ?? "none"}`);
    seen_lines.push(describe_scratch_tab_honesty(honesty_before));
    if (honesty_before.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.unclassified));
    }
    if (!scratch || !kept_key) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.held));
      results.push({
        row_in_words: "With a kept tab open and a scratch tab looked at, the strip key and the map are the scratch run",
        passed: false,
        seen_lines: [...seen_lines, "There was no held, classified curl write-path scratch tab or no kept run to look at."],
      });
    } else {
      seen_lines.push(...describe_scratch_classifications(registry, [scratch]));
      page.click_on_home_attempt(kept_key);
      const kept_drawn = await tick_until(page, () => read_last_run_slices().strip?.recording_key === kept_key);
      seen_lines.push(`Opened the kept tab ${kept_key}. Strip key then: ${read_last_run_slices().strip?.recording_key}; kept drawn: ${kept_drawn}`);
      page.click_on_the_bar("open", scratch);
      const drawn = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(scratch));
      const now = scratch_run_drawn_for_key(scratch);
      const kept_still_open = get_whiteboard_client_session().opened_tabs_in_bar.some((tab) => tab.tab_key === kept_key);
      const honesty_after = await check_the_held_scratch_tabs(world, page, registry);
      seen_lines.push(`Looked at scratch ${scratch}. Strip key ${now.strip_key}. Map holds accept_situation_write: ${now.holds_accept_situation_write}. Kept tab still open: ${kept_still_open}`);
      seen_lines.push(describe_scratch_tab_honesty(honesty_after));
      if (honesty_after.unclassified.length > 0) {
        seen_lines.push(...describe_scratch_classifications(registry, honesty_after.unclassified));
      }
      results.push({
        row_in_words: "With a kept tab open and a scratch tab looked at, the strip key and the map are the scratch run, named by accept_situation_write, not by a box count",
        passed:
          honesty_before.passed &&
          kept_drawn &&
          drawn &&
          kept_still_open &&
          now.strip_key === scratch &&
          now.holds_accept_situation_write &&
          now.strip_key !== kept_key &&
          honesty_after.passed,
        seen_lines,
      });
    }
  }

  /* 8. Closing a write-path scratch tab waits until the delete answer returns. */
  {
    const seen_lines: string[] = [];
    const honesty_before = await check_the_held_scratch_tabs(world, page, registry);
    const key = keys_classified_as(registry, honesty_before.held, "curl_write_path")[0];
    seen_lines.push(describe_scratch_tab_honesty(honesty_before));
    if (honesty_before.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.unclassified));
    }
    if (!key) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.held));
      results.push({ row_in_words: "Closing a scratch tab keeps the tab until the delete answer returns", passed: false, seen_lines: [...seen_lines, "There was no held, classified curl write-path scratch tab to close."] });
    } else {
      seen_lines.push(...describe_scratch_classifications(registry, [key]));
      page.delay_scratch_deletes_ms.value = 1500;
      page.click_on_the_bar("close", key);
      await sleep_for_milliseconds(300);
      const still_there_while_delete_waits = scratch_tab_keys_the_page_holds().includes(key);
      seen_lines.push(`300 ms after the close click, while the delete answer is still held back, the tab is still open: ${still_there_while_delete_waits}`);
      const gone_after_answer = await tick_until(page, () => !scratch_tab_keys_the_page_holds().includes(key));
      const honesty_after = await check_the_held_scratch_tabs(world, page, registry);
      seen_lines.push(`After the delete answer returned, the tab is gone: ${gone_after_answer}`);
      seen_lines.push(describe_scratch_tab_honesty(honesty_after));
      if (honesty_after.unclassified.length > 0) {
        seen_lines.push(...describe_scratch_classifications(registry, honesty_after.unclassified));
      }
      page.delay_scratch_deletes_ms.value = 0;
      results.push({
        row_in_words: "Closing a scratch tab keeps the tab until the delete answer returns, then removes it",
        passed: honesty_before.passed && still_there_while_delete_waits && gone_after_answer && honesty_after.passed,
        seen_lines,
      });
    }
  }

  /* 9. The bar paints opened tabs in their own group, and a new scratch tab does not switch the screen. */
  {
    const seen_lines: string[] = [];
    const css = fs.readFileSync(CSS_ABSOLUTE, "utf8");
    const bar = read_region(page, "whiteboard-bar");
    const group_in_html = bar.includes('class="opened-tabs-group"');
    const holder_and_indicator_in_html =
      bar.includes('class="opened-tabs-holder"') &&
      bar.includes('class="tabs-scroll-indicator"');
    const indicator_css = /\.tabs-scroll-indicator\s*\{/.test(css) && /\.opened-tabs-group\s*\{[^}]*scrollbar-width:\s*none/s.test(css);
    const scratch_words_whole = bar.includes(">scratch<") && bar.includes(">POST /situation/accept_write<");
    const page_stays_at_window =
      /html,\s*body\s*\{[^}]*width:\s*100%/s.test(css) &&
      /html,\s*body\s*\{[^}]*overflow-x:\s*hidden/s.test(css) &&
      /\.page\s*\{[^}]*width:\s*100%/s.test(css) &&
      /\.page\s*\{[^}]*overflow:\s*hidden/s.test(css);
    const group_scrolls = /\.opened-tabs-group\s*\{[^}]*overflow-x:\s*auto/s.test(css);
    const tab_words_nowrap = /\.opened-tab\s*\{[^}]*white-space:\s*nowrap/s.test(css);
    const running_on_the_right = /\.running-group\s*\{[^}]*margin-left:\s*auto/s.test(css);
    seen_lines.push(`Bar holds opened-tabs-group: ${group_in_html}; holder and overlay indicator: ${holder_and_indicator_in_html}; indicator CSS hides native scrollbar: ${indicator_css}; scratch and the trigger whole: ${scratch_words_whole}`);
    seen_lines.push(`CSS keeps html, body and .page at the window: ${page_stays_at_window}; group scrolls sideways: ${group_scrolls}; tab words nowrap: ${tab_words_nowrap}; running group at the right: ${running_on_the_right}`);
    seen_lines.push(`Screen now ${get_whiteboard_client_session().which_screen_is_visible}; current ${get_whiteboard_client_session().current_tab_key}`);
    const honesty = await check_the_held_scratch_tabs(world, page, registry);
    seen_lines.push(describe_scratch_tab_honesty(honesty));
    if (honesty.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
    }
    results.push({
      row_in_words: "Opened tabs sit in their own group that can scroll sideways; the page stays at the window width; scratch and the trigger stay whole; nothing running stays at the right",
      passed:
        group_in_html &&
        holder_and_indicator_in_html &&
        indicator_css &&
        scratch_words_whole &&
        page_stays_at_window &&
        group_scrolls &&
        tab_words_nowrap &&
        running_on_the_right &&
        honesty.passed,
      seen_lines,
    });
  }

  /* 10. After the log service restarts, a restored write-path scratch tab whose lines are gone says so and stays open. */
  {
    const seen_lines: string[] = [];
    const honesty_before = await check_the_held_scratch_tabs(world, page, registry);
    const key = keys_classified_as(registry, honesty_before.held, "curl_write_path")[0];
    seen_lines.push(describe_scratch_tab_honesty(honesty_before));
    if (honesty_before.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.unclassified));
    }
    if (!key) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.held));
      results.push({ row_in_words: "A restored scratch tab whose lines are gone says the exact gone words and stays open", passed: false, seen_lines: [...seen_lines, "There was no held, classified curl write-path scratch tab."] });
    } else {
      seen_lines.push(...describe_scratch_classifications(registry, [key]));
      page.click_on_the_bar("open", key);
      await tick_until(page, () => looked_at_scratch_is_the_run_drawn(key));
      const honesty_before_restart = await check_the_held_scratch_tabs(world, page, registry);
      seen_lines.push(describe_scratch_tab_honesty(honesty_before_restart));
      if (honesty_before_restart.unclassified.length > 0) {
        seen_lines.push(...describe_scratch_classifications(registry, honesty_before_restart.unclassified));
      }
      if (!honesty_before.passed || !honesty_before_restart.passed) {
        results.push({
          row_in_words: "A restored scratch tab whose lines are gone says the exact gone words and stays open",
          passed: false,
          seen_lines: [...seen_lines, "The dev log service was not restarted: every held scratch tab was not classified without duplicates before the restart, so a tab's lines were not wiped."],
        });
      } else {
        const restarted = await restart_only_the_dev_log_service(world);
        seen_lines.push(restarted.stop_line);
        seen_lines.push(`Log service started again, process id ${restarted.new_process_id}`);
        const gone = await tick_until(page, () => read_region(page, "whiteboard-run-strip").includes("This temporary run's lines are gone. Close the tab."));
        await tick_a_few_times(page, 2);
        const strip = read_region(page, "whiteboard-run-strip");
        const last_poll = page.poll_bodies_sent.slice(-1)[0];
        const watch = ((last_poll?.open_watch_tabs as Array<{ ephemeral_watch_key_for_tier_2?: string; display_line_number_after_which_to_read?: number }> | undefined) ?? []).find(
          (tab) => tab.ephemeral_watch_key_for_tier_2 === key,
        );
        const still_open = scratch_tab_keys_the_page_holds().includes(key);
        const honesty_after = await check_the_held_scratch_tabs(world, page, registry);
        seen_lines.push(`Strip markup: ${strip}`);
        seen_lines.push(`Tab still open: ${still_open}; poll N for that tab: ${watch?.display_line_number_after_which_to_read}; generation sent: ${JSON.stringify(last_poll?.last_poll_generation_seen_for_scratch_discovery)}`);
        seen_lines.push(describe_scratch_tab_honesty(honesty_after));
        if (honesty_after.unclassified.length > 0) {
          seen_lines.push(...describe_scratch_classifications(registry, honesty_after.unclassified));
        }
        results.push({
          row_in_words: "When a scratch tab’s lines are gone, the strip says exactly that they are gone, shows no walking controls, running or last record, keeps the tab, and still asks for new keys",
          passed:
            honesty_before.passed &&
            honesty_before_restart.passed &&
            gone &&
            strip.includes("This temporary run's lines are gone. Close the tab.") &&
            !strip.includes("walk-previous") &&
            !strip.includes(">running<") &&
            !strip.includes("last record") &&
            still_open &&
            watch?.display_line_number_after_which_to_read === 0 &&
            typeof last_poll?.last_poll_generation_seen_for_scratch_discovery === "number" &&
            honesty_after.passed,
          seen_lines,
        });
      }
    }
  }

  /* 11. Closing a new curl's write-path scratch tab that fails to delete keeps the tab and says the close did not finish. */
  {
    const seen_lines: string[] = [];
    const keys_before_curl = scratch_tab_keys_the_page_holds();
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl for a tab whose close will fail, exit ${curl.exit_code}`);
    const appeared = await tick_until_new_write_path_after(world, page, registry, keys_before_curl);
    await tick_a_few_times(page, 2);
    const honesty = await check_the_held_scratch_tabs(world, page, registry);
    const new_write_path = honesty.write_path.filter((key) => !keys_before_curl.includes(key));
    const key = new_write_path.length === 1 ? new_write_path[0] : undefined;
    seen_lines.push(`After the curl: ${describe_what_the_page_holds(page, registry)}`);
    seen_lines.push(...describe_scratch_classifications(registry, honesty.held.filter((held_key) => !keys_before_curl.includes(held_key))));
    if (honesty.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
    }
    seen_lines.push(describe_scratch_tab_honesty(honesty));
    if (!appeared || !key) {
      results.push({ row_in_words: "If delete fails, the scratch tab stays and the page says the close did not finish", passed: false, seen_lines: [...seen_lines, "No single newly classified curl write-path scratch tab appeared."] });
    } else {
      page.fail_scratch_deletes.value = true;
      page.click_on_the_bar("close", key);
      await sleep_for_milliseconds(400);
      const still_there = scratch_tab_keys_the_page_holds().includes(key);
      const words = page.doc.getElementById("whiteboard-reachability")?.textContent ?? "";
      page.fail_scratch_deletes.value = false;
      seen_lines.push(`After a failed delete, tab still open: ${still_there}; reachability: ${words}`);
      results.push({
        row_in_words: "If delete fails, the scratch tab stays and the page says the close did not finish",
        passed: still_there && words.includes("The close did not finish.") && honesty.passed,
        seen_lines,
      });
    }
  }

  /* 12. Stopping the dev log service takes both stores down (it owns the run store, point E),
     so the page says both cannot be reached, never an empty screen that reads as "nothing ran".
     The log-only words are proved in the gate pool, where only the one binding is stubbed. */
  {
    const seen_lines: string[] = [];
    const honesty_before = await check_the_held_scratch_tabs(world, page, registry);
    seen_lines.push(describe_scratch_tab_honesty(honesty_before));
    if (honesty_before.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_before.unclassified));
    }
    if (!honesty_before.passed) {
      results.push({
        row_in_words: "When the dev log service is stopped, both stores are unreachable (it owns the run store), so the page says both cannot be reached in the exact both-down words, and never an empty screen that reads as nothing ran",
        passed: false,
        seen_lines: [...seen_lines, "The dev log service was not stopped: every held scratch tab was not classified without duplicates before the stop."],
      });
    } else {
      const stop_line = await world.dev_log_service.stop_by_process_id_with_interrupt_first();
      seen_lines.push(stop_line);
      await tick_a_few_times(page, 4);
      const words = page.doc.getElementById("whiteboard-reachability")?.textContent ?? "";
      seen_lines.push(`Reachability while the dev log service is stopped: ${words}`);
      const restarted = await restart_only_the_dev_log_service(world);
      seen_lines.push(`Log service started again, process id ${restarted.new_process_id}`);
      const honesty_after = await check_the_held_scratch_tabs(world, page, registry);
      seen_lines.push(describe_scratch_tab_honesty(honesty_after));
      if (honesty_after.unclassified.length > 0) {
        seen_lines.push(...describe_scratch_classifications(registry, honesty_after.unclassified));
      }
      const wanted = "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";
      results.push({
        row_in_words: "When the dev log service is stopped, both stores are unreachable (it owns the run store), so the page says both cannot be reached in the exact both-down words, and never an empty screen that reads as nothing ran",
        passed: words === wanted && honesty_before.passed && honesty_after.passed,
        seen_lines,
      });
    }
  }

  /* 13. If the workbench program cannot be reached, the page keeps the locked poll-failed words. */
  {
    const seen_lines: string[] = [];
    page.refuse_every_poll.value = true;
    await page.tick();
    const words = page.doc.getElementById("whiteboard-reachability")?.textContent ?? "";
    page.refuse_every_poll.value = false;
    seen_lines.push(`Reachability when the workbench program cannot be reached: ${words}`);
    const honesty = await check_the_held_scratch_tabs(world, page, registry);
    seen_lines.push(describe_scratch_tab_honesty(honesty));
    if (honesty.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
    }
    results.push({
      row_in_words: "If the workbench program cannot be reached, the page says: Poll to the workbench program failed; try again when the bench is up.",
      passed: words.includes("Poll to the workbench program failed; try again when the bench is up.") && honesty.passed,
      seen_lines,
    });
  }

  /* 14. The map fit, wrapped names, far type, and temporary-run hover words on a new curl's write-path run. */
  {
    const seen_lines: string[] = [];
    const keys_before_curl = scratch_tab_keys_the_page_holds();
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl so a scratch run with lines is drawn for the map check, exit ${curl.exit_code}`);
    const appeared = await tick_until_new_write_path_after(world, page, registry, keys_before_curl);
    await tick_a_few_times(page, 2);
    const honesty = await check_the_held_scratch_tabs(world, page, registry);
    const new_write_path = honesty.write_path.filter((key) => !keys_before_curl.includes(key));
    const key = new_write_path.length === 1 ? new_write_path[0] : undefined;
    seen_lines.push(...describe_scratch_classifications(registry, key ? [key] : honesty.held.filter((held_key) => !keys_before_curl.includes(held_key))));
    if (honesty.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty.unclassified));
    }
    seen_lines.push(describe_scratch_tab_honesty(honesty));
    let opened_scratch_run = false;
    if (key) {
      page.click_on_the_bar("open", key);
      opened_scratch_run = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(key));
    }
    const honesty_after = await check_the_held_scratch_tabs(world, page, registry);
    seen_lines.push(describe_scratch_tab_honesty(honesty_after));
    if (honesty_after.unclassified.length > 0) {
      seen_lines.push(...describe_scratch_classifications(registry, honesty_after.unclassified));
    }
    const css = fs.readFileSync(CSS_ABSOLUTE, "utf8");
    const slices = read_last_run_slices();
    const boxes = slices.map?.layout.boxes ?? [];
    const long = boxes.find((box) => box.function_name.length >= 28);
    const everyBoxIsOneSize = boxes.length > 0 && boxes.every((box) => box.height === boxes[0]!.height && box.width === boxes[0]!.width);
    const fit = scale_of_the_whole_run_fit_with_no_eighteen_percent_floor(
      slices.map?.layout.world_width ?? 0,
      slices.map?.layout.world_height ?? 0,
      1200,
      700,
    );
    const hover = pin_words_when_the_pointer_rests_on_an_input_or_output_node("input", true);
    const names_wrap = /\.function-name\s*\{[^}]*overflow-wrap:\s*anywhere/s.test(css);
    const far_type = css.includes('.map-world[data-level="far"] .function-name') && css.includes("77.78px");
    seen_lines.push(`World ${slices.map?.layout.world_width} by ${slices.map?.layout.world_height}; fit into 1200 by 700: ${fit}`);
    seen_lines.push(`Long name ${long?.function_name ?? "none"} height ${long?.height}; every box one size: ${everyBoxIsOneSize} (${boxes[0]?.width} by ${boxes[0]?.height})`);
    seen_lines.push(`Temporary input hover: ${hover}; names wrap: ${names_wrap}; far type kept large: ${far_type}`);
    results.push({
      row_in_words: "A long finished run fits the window with no 18% floor, every box is one fixed size tall enough for a three-line name, names wrap, far type stays large, and a temporary-run input hover says only Click the node to open this card.",
      passed:
        appeared &&
        key !== undefined &&
        new_write_path.length === 1 &&
        honesty.passed &&
        honesty_after.passed &&
        opened_scratch_run &&
        fit > 0 &&
        fit < 0.18 &&
        everyBoxIsOneSize &&
        names_wrap &&
        far_type &&
        hover === "Click the node to open this card." &&
        !hover.includes("and change it"),
      seen_lines,
    });
  }


  /* 15. Card following/pinning/minimize, step-aware card state, follow/F action and the
     clipping/scroll/bar rules, on the real product code. */
  {
    const seen_lines: string[] = [];
    const css = make_the_whiteboard_layout_css();
    const checks: Array<[string, boolean]> = [
      ["bar overlay indicator present", /\.tabs-scroll-indicator\s*\{/.test(css) && /\.opened-tabs-group\s*\{[^}]*scrollbar-width:\s*none/s.test(css)],
      ["bar does not clip +N more (overflow visible)", /\.tab-bar\s*\{[^}]*overflow:\s*visible/s.test(css)],
      ["box moments clipped inside inner wrapper", /\.moments-clip\s*\{[^}]*overflow:\s*hidden/s.test(css)],
      ["box moment labels never wrap", /\.moment dt\s*\{[^}]*white-space:\s*nowrap/s.test(css)],
      ["code block does not trap vertical scroll", !/\.card-code\s*\{[^}]*overscroll-behavior:\s*contain/s.test(css)],
      ["following card style and touch pan present", /\.following-card\s*\{/.test(css) && /\.hover-card,\s*\.pinned-card,\s*\.following-card\s*\{[^}]*touch-action:\s*pan-y/s.test(css)],
    ];
    const layout = build_run_map_layout_from_recorded_run(
      read_recorded_run_from_dev_log_lines(fixture_lines_for_card_and_follow()),
      { whether_live: false },
    );
    const standin = create_a_map_painter_stand_in_document();
    standin.paint(contents_for_the_page_checks(layout, 1, false));
    standin.clickBox("1");
    const following_opens = standin.cards.following.innerHTML.includes(">following</span>") && standin.cards.following.innerHTML.includes('data-map-act="pin-card"');
    standin.clickMapAct("pin-card");
    const pin_moves = standin.cards.following.innerHTML === "" && standin.cards.pinned.innerHTML.includes(">pinned</span>");
    standin.clickBox("2");
    const second_opens_beside_pin = standin.cards.following.innerHTML !== "" && standin.cards.pinned.innerHTML.includes(">pinned</span>");
    const pinned_before = standin.cards.pinned.innerHTML;
    standin.paint(contents_for_the_page_checks(layout, 0, false));
    const pinned_stays_on_step = standin.cards.pinned.innerHTML === pinned_before;
    standin.clickMapAct("minimize-card", { cardKind: "following" });
    const minimizes = standin.cards.following.innerHTML.includes("restore");
    standin.clickMapAct("minimize-card", { cardKind: "following" });
    map_keyboard_escape();
    const escape_closes_following = standin.cards.following.hidden && !standin.cards.pinned.hidden;
    map_keyboard_escape();
    const escape_closes_pinned = standin.cards.pinned.hidden;
    const trigger_words = trigger_words_of_an_alarm_without_a_story("notice delivery retry", {
      id: { name: "bloom:S-bloom-live-check" },
    });
    const trigger_ok = trigger_words === "notice delivery retry · S-bloom-live-check";
    create_empty_whiteboard_client_session();
    open_tier_1_attempt_as_run_tab_on_whiteboard_session("live-follow-run");
    const session = get_whiteboard_client_session();
    session.total_walk_step_count = layout.steps.length;
    set_walk_step(layout.steps.length - 1);
    const asked: number[] = [];
    const follow_standin = create_a_map_painter_stand_in_document();
    const follow_callbacks = {
      go_to_step: (index: number) => {
        asked.push(index);
        set_walk_step(index);
        follow_standin.paint(contents_for_the_page_checks(layout, get_whiteboard_client_session().walk_step_index, get_whiteboard_client_session().whether_walk_is_at_rest), follow_callbacks);
      },
    };
    follow_standin.paint(contents_for_the_page_checks(layout, layout.steps.length - 1, true), follow_callbacks);
    follow_standin.clickMapAct("follow");
    const follow_goes_to_step_one = asked[0] === 0 && get_whiteboard_client_session().walk_step_index === 0 && get_whiteboard_client_session().whether_walk_is_at_rest === false;
    for (const [name, ok] of checks) {
      seen_lines.push(`${name}: ${ok}`);
    }
    seen_lines.push(
      `Following opens on click: ${following_opens}; pin moves it to pinned: ${pin_moves}; second following opens beside pin: ${second_opens_beside_pin}; pinned stays on step: ${pinned_stays_on_step}; minimizes: ${minimizes}; Escape closes following then pinned: ${escape_closes_following && escape_closes_pinned}; retry trigger: ${JSON.stringify(trigger_words)}; follow click sets step 1: ${follow_goes_to_step_one} (asked ${JSON.stringify(asked)}, step ${session.walk_step_index})`,
    );
    results.push({
      row_in_words:
        "Card following/pinning/minimize/Escape and step-aware state, follow action to step 1, retry trigger words, bar overlay, box clipping and card scroll rules hold on the live product code",
      passed:
        checks.every(([, ok]) => ok) &&
        following_opens &&
        pin_moves &&
        second_opens_beside_pin &&
        pinned_stays_on_step &&
        minimizes &&
        escape_closes_following &&
        escape_closes_pinned &&
        trigger_ok &&
        follow_goes_to_step_one,
      seen_lines,
    });
  }

  /* 16. Next on a populated finished run with a pinned card is incremental and within 100 ms. */
  {
    const seen_lines: string[] = [];
    const layout = build_run_map_layout_from_recorded_run(
      read_recorded_run_from_dev_log_lines(fixture_lines_for_card_and_follow(45)),
      { whether_live: false },
    );
    create_empty_whiteboard_client_session();
    const recording_key = "live-step-performance-run";
    open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
    const standin = create_a_map_painter_stand_in_document();
    const doc = create_minimal_whiteboard_document();
    const real_get = doc.getElementById.bind(doc);
    (doc as unknown as { getElementById: (id: string) => unknown }).getElementById = (id: string) =>
      id === "whiteboard-map" ? standin.host : real_get(id);
    const strip = {
      recording_key,
      thing_kind_words: "Story",
      thing_name: "live_step_performance",
      plain_words: null,
      attempt_number_for_thing: 1,
      state_word: "finished",
      error_message: null,
      previous_attempt_recording_key: null,
      next_attempt_recording_key: null,
      last_record_words: null,
      how_many_later_lines_were_not_kept: 0,
      late_alarm_lines: [],
      total_walk_step_count: layout.steps.length,
      scratch_trigger_words: "",
      whether_temporary_run: false,
      whether_temporary_run_lines_are_gone: false,
      note_plain_text: "",
      calendar_day_key_of_attempt: "2026-12-24",
      next_attempt_number_for_thing: 2,
    };
    apply_poll_tick_json_to_screen(doc, {
      bar_screen_slice: {
        opened_tabs: [],
        running: { count: 0, visible_tabs: [], overflow_tabs: [] },
        whether_simulation_controls_visible: false,
      },
      run_strip_screen_slice: strip,
      run_map_layout_slice: {
        recording_key,
        which_watched_recording_tier: "tier_1",
        whether_run_is_live: false,
        whether_temporary_run: false,
        layout,
      },
    } as unknown as PollTickJsonForScreen);
    standin.clickBox(layout.boxes[0]!.box_id);
    standin.clickMapAct("pin-card");
    const session = get_whiteboard_client_session();
    session.total_walk_step_count = layout.steps.length;
    set_walk_step(0);
    const world_before = standin.world.innerHTML;
    const started = Date.now();
    walk_finished_run(doc, "next");
    const elapsed_ms = Date.now() - started;
    const step_advanced = get_whiteboard_client_session().walk_step_index === 1;
    const world_not_rebuilt = standin.world.innerHTML === world_before;
    seen_lines.push(
      `Layout ${layout.boxes.length} boxes and ${layout.steps.length} steps; step advanced to ${get_whiteboard_client_session().walk_step_index}: ${step_advanced}; world rebuilt: ${!world_not_rebuilt}; elapsed ${elapsed_ms} ms`,
    );
    results.push({
      row_in_words:
        "Pressing next on a populated finished run with a pinned card advances the step incrementally without rebuilding the map, within 100 ms",
      passed: step_advanced && world_not_rebuilt && elapsed_ms <= 100,
      seen_lines,
    });
  }

  page.stop_the_poll_loop();
  return results;
}

async function main(): Promise<{ code: number; run_folder_absolute: string }> {
  const world = await start_the_three_programs_for_the_curl_tab_rows();
  console.log(`Run folder: ${world.check_folder_absolute}`);
  console.log(`Process ids started: workbench program ${world.workbench_program.process_id}, dev log service ${world.dev_log_service.process_id}, registrar process group ${world.registrar.process_id}`);
  let results: LiveRowResult[] = [];
  let error: unknown;
  try {
    results = await run_the_page_checks(world);
  } catch (caught) {
    error = caught;
  }
  for (const line of await stop_the_three_programs_by_process_id(world)) {
    console.log(line);
  }
  for (const row of results) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  for (const port of [PRIVATE_PORTS.workbench_program.port, PRIVATE_PORTS.dev_log_service.port, PRIVATE_PORTS.registrar_copy.port]) {
    console.log(`Port ${port} answers nothing after the check: ${await whether_nothing_answers_on_port(port)}`);
  }
  if (error) {
    console.log(`\nThe check stopped with an error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
  console.log(`\nProcess ids written to ${world.process_id_record_file_absolute}:`);
  console.log(fs.readFileSync(world.process_id_record_file_absolute, "utf8"));
  return {
    code: !error && results.length > 0 && results.every((row) => row.passed) ? 0 : 1,
    run_folder_absolute: world.check_folder_absolute,
  };
}

const run = await main();
const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
remove_or_keep_the_run_folders_when_the_run_ends({ run_folders_absolute: [run.run_folder_absolute], whether_the_run_ended_well: final_code === 0 });
process.exit(final_code);
