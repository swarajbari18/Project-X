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
  pin_words_when_the_pointer_rests_on_an_input_or_output_node,
  scale_of_the_whole_run_fit_with_no_eighteen_percent_floor,
} from "../../whiteboard/paint_run_map_from_layout_payload";
import { get_whiteboard_client_session } from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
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
import { sleep_for_milliseconds, type LiveRowResult } from "./small_helpers_for_live_rows";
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

function describe_what_the_page_holds(page: PageUnderCheck): string {
  const s = get_whiteboard_client_session();
  return `scratch tabs held [${scratch_tab_keys_the_page_holds().join(", ")}]; scratch tabs painted in the bar ${count_scratch_tabs_painted_in_the_bar(page)}; screen ${s.which_screen_is_visible}; current tab ${s.current_tab_key}`;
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
  await tick_a_few_times(page, 2);

  /* 1. One curl adds one tab, by itself, and the screen does not switch. */
  {
    const seen_lines = [`Before any curl: ${describe_what_the_page_holds(page)}`];
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl exit code ${curl.exit_code}; answer starts: ${curl.answer_text.slice(0, 80)}`);
    const appeared = await tick_until(page, () => scratch_tab_keys_the_page_holds().length >= 1);
    await tick_a_few_times(page, 4);
    seen_lines.push(`After the curl and several polls: ${describe_what_the_page_holds(page)}`);
    const s = get_whiteboard_client_session();
    results.push({
      row_in_words: "One curl adds exactly one striped tab to the bar by itself and the screen stays where it was",
      passed:
        appeared &&
        scratch_tab_keys_the_page_holds().length === 1 &&
        count_scratch_tabs_painted_in_the_bar(page) === 1 &&
        s.which_screen_is_visible === "home" &&
        s.current_tab_key === "home",
      seen_lines,
    });
  }
  const first_key = scratch_tab_keys_the_page_holds()[0];

  /* 2. The same key never adds a second tab, even when the program offers it again. */
  {
    const seen_lines: string[] = [];
    page.forget_scratch_discovery_in_each_poll.value = true;
    await tick_a_few_times(page, 4);
    page.forget_scratch_discovery_in_each_poll.value = false;
    const replayed = page.poll_bodies_sent.filter((body) => body.last_poll_generation_seen_for_scratch_discovery === 0).length;
    seen_lines.push(`Polls sent that asked from generation 0 with an empty closed list: ${replayed}`);
    seen_lines.push(`After the program offered the same key again: ${describe_what_the_page_holds(page)}`);
    results.push({
      row_in_words: "A key the program offers again never adds a second tab",
      passed: replayed >= 4 && scratch_tab_keys_the_page_holds().length === 1 && count_scratch_tabs_painted_in_the_bar(page) === 1,
      seen_lines,
    });
  }

  /* 3. The page sends the three scratch discovery fields on every poll. */
  {
    const last = page.poll_bodies_sent.filter((body) => body.last_poll_generation_seen_for_scratch_discovery !== 0).slice(-1)[0];
    const seen_lines = [`A normal poll the page sent carried: generation ${JSON.stringify(last?.last_poll_generation_seen_for_scratch_discovery)}, start id ${JSON.stringify(last?.last_dev_log_service_start_id_seen)}, closed list ${JSON.stringify(last?.ephemeral_watch_keys_closed_by_user_this_session)}`];
    results.push({
      row_in_words: "Every poll the page sends carries the generation, the start id and the closed list it holds",
      passed:
        typeof last?.last_poll_generation_seen_for_scratch_discovery === "number" &&
        (last.last_poll_generation_seen_for_scratch_discovery as number) >= 1 &&
        typeof last?.last_dev_log_service_start_id_seen === "string" &&
        Array.isArray(last?.ephemeral_watch_keys_closed_by_user_this_session),
      seen_lines,
    });
  }

  /* 4. Opening the tab shows the map of every function that ran, and the strip of a temporary run. */
  {
    const seen_lines: string[] = [];
    if (!first_key) {
      results.push({ row_in_words: "Opening the striped tab shows the map and the strip of a temporary run", passed: false, seen_lines: ["There was no tab to open."] });
    } else {
      page.click_on_the_bar("open", first_key);
      const drawn = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(first_key) && read_region(page, "whiteboard-run-strip").length > 0);
      const boxes = read_box_count_painted_in_the_map(page);
      const scratch_drawn = scratch_run_drawn_for_key(first_key);
      const strip = read_region(page, "whiteboard-run-strip");
      seen_lines.push(`After opening the tab: ${describe_what_the_page_holds(page)}`);
      seen_lines.push(`Strip key drawn: ${scratch_drawn.strip_key}; wanted scratch key ${first_key}`);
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
          looked_at_scratch_is_the_run_drawn(first_key) &&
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

  /* 5. A second curl adds a second tab without switching, and the tab looked at is the one drawn. */
  let second_key: string | undefined;
  {
    const seen_lines: string[] = [];
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Second curl exit code ${curl.exit_code}`);
    const appeared = await tick_until(page, () => scratch_tab_keys_the_page_holds().length >= 2);
    await tick_a_few_times(page, 3);
    second_key = scratch_tab_keys_the_page_holds().find((key) => key !== first_key);
    const s = get_whiteboard_client_session();
    seen_lines.push(`After the second curl: ${describe_what_the_page_holds(page)}`);
    const still_on_first_tab = s.current_tab_key === first_key && s.which_screen_is_visible === "run_tab";
    seen_lines.push(`Still looking at the first tab: ${still_on_first_tab}; the strip drawn belongs to ${read_last_run_slices().strip?.recording_key}`);
    let drawn_after_switch = false;
    if (second_key) {
      page.click_on_the_bar("open", second_key);
      drawn_after_switch = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(second_key!));
      const second_drawn = scratch_run_drawn_for_key(second_key);
      seen_lines.push(`After opening the second tab, the strip drawn belongs to ${second_drawn.strip_key}; map holds accept_situation_write: ${second_drawn.holds_accept_situation_write}`);
    }
    results.push({
      row_in_words: "A second curl adds a second tab without switching away from the tab being looked at, and opening the second tab draws the second run, not the first",
      passed: appeared && !!second_key && scratch_tab_keys_the_page_holds().length === 2 && count_scratch_tabs_painted_in_the_bar(page) === 2 && still_on_first_tab && drawn_after_switch,
      seen_lines,
    });
  }

  /* 6. A closed tab stays closed while a new curl adds a new one. */
  {
    const seen_lines: string[] = [];
    if (!first_key || !second_key) {
      results.push({ row_in_words: "A closed tab stays closed while a new curl adds a new tab", passed: false, seen_lines: ["There were not two tabs to start from."] });
    } else {
      page.swallow_scratch_deletes.value = true;
      page.click_on_the_bar("close", first_key);
      await sleep_for_milliseconds(300);
      seen_lines.push(`After closing the first tab (the delete is held back, so only the page's own closed list can keep it shut): ${describe_what_the_page_holds(page)}`);
      await tick_a_few_times(page, 4);
      const closed_after_plain_polls = !scratch_tab_keys_the_page_holds().includes(first_key);
      seen_lines.push(`After four ordinary polls: ${describe_what_the_page_holds(page)}`);
      page.forget_scratch_discovery_in_each_poll.value = true;
      await tick_a_few_times(page, 4);
      page.forget_scratch_discovery_in_each_poll.value = false;
      const closed_after_replayed_polls = !scratch_tab_keys_the_page_holds().includes(first_key);
      seen_lines.push(`After four polls that asked as if the page knew nothing (generation 0, empty closed list): ${describe_what_the_page_holds(page)}`);
      const curl = send_the_locked_curl_to_the_registrar_copy();
      seen_lines.push(`Third curl exit code ${curl.exit_code}`);
      const appeared = await tick_until(page, () => scratch_tab_keys_the_page_holds().some((key) => key !== first_key && key !== second_key));
      await tick_a_few_times(page, 3);
      seen_lines.push(`After the third curl: ${describe_what_the_page_holds(page)}`);
      page.swallow_scratch_deletes.value = false;
      const keys = scratch_tab_keys_the_page_holds();
      results.push({
        row_in_words: "A closed tab stays closed, even when the program offers its key again, while a new curl adds a new tab",
        passed:
          closed_after_plain_polls &&
          closed_after_replayed_polls &&
          appeared &&
          keys.length === 2 &&
          keys.includes(second_key) &&
          count_scratch_tabs_painted_in_the_bar(page) === 2,
        seen_lines,
      });
    }
  }

  /* 7. A kept tab may be open while a scratch tab is looked at. The strip key and the map must be the scratch run. */
  {
    const seen_lines: string[] = [];
    const scratch = scratch_tab_keys_the_page_holds()[0];
    seen_lines.push(`Seeded kept key ${kept_key ?? "none"}`);
    if (!scratch || !kept_key) {
      results.push({
        row_in_words: "With a kept tab open and a scratch tab looked at, the strip key and the map are the scratch run",
        passed: false,
        seen_lines: [...seen_lines, "There was no scratch tab or no kept run to look at."],
      });
    } else {
      page.click_on_home_attempt(kept_key);
      const kept_drawn = await tick_until(page, () => read_last_run_slices().strip?.recording_key === kept_key);
      seen_lines.push(`Opened the kept tab ${kept_key}. Strip key then: ${read_last_run_slices().strip?.recording_key}; kept drawn: ${kept_drawn}`);
      page.click_on_the_bar("open", scratch);
      const drawn = await tick_until(page, () => looked_at_scratch_is_the_run_drawn(scratch));
      const now = scratch_run_drawn_for_key(scratch);
      const kept_still_open = get_whiteboard_client_session().opened_tabs_in_bar.some((tab) => tab.tab_key === kept_key);
      seen_lines.push(`Looked at scratch ${scratch}. Strip key ${now.strip_key}. Map holds accept_situation_write: ${now.holds_accept_situation_write}. Kept tab still open: ${kept_still_open}`);
      results.push({
        row_in_words: "With a kept tab open and a scratch tab looked at, the strip key and the map are the scratch run, named by accept_situation_write, not by a box count",
        passed: kept_drawn && drawn && kept_still_open && now.strip_key === scratch && now.holds_accept_situation_write && now.strip_key !== kept_key,
        seen_lines,
      });
    }
  }

  /* 8. Closing a scratch tab waits until the delete answer returns. */
  {
    const seen_lines: string[] = [];
    const key = scratch_tab_keys_the_page_holds()[0];
    if (!key) {
      results.push({ row_in_words: "Closing a scratch tab keeps the tab until the delete answer returns", passed: false, seen_lines: ["There was no scratch tab to close."] });
    } else {
      page.delay_scratch_deletes_ms.value = 1500;
      page.click_on_the_bar("close", key);
      await sleep_for_milliseconds(300);
      const still_there_while_delete_waits = scratch_tab_keys_the_page_holds().includes(key);
      seen_lines.push(`300 ms after the close click, while the delete answer is still held back, the tab is still open: ${still_there_while_delete_waits}`);
      const gone_after_answer = await tick_until(page, () => !scratch_tab_keys_the_page_holds().includes(key));
      seen_lines.push(`After the delete answer returned, the tab is gone: ${gone_after_answer}`);
      page.delay_scratch_deletes_ms.value = 0;
      results.push({
        row_in_words: "Closing a scratch tab keeps the tab until the delete answer returns, then removes it",
        passed: still_there_while_delete_waits && gone_after_answer,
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
    const scratch_words_whole = bar.includes(">scratch<") && bar.includes(">POST /situation/accept_write<");
    const page_stays_at_window =
      /html,\s*body\s*\{[^}]*width:\s*100%/s.test(css) &&
      /html,\s*body\s*\{[^}]*overflow-x:\s*hidden/s.test(css) &&
      /\.page\s*\{[^}]*width:\s*100%/s.test(css) &&
      /\.page\s*\{[^}]*overflow:\s*hidden/s.test(css);
    const group_scrolls = /\.opened-tabs-group\s*\{[^}]*overflow-x:\s*auto/s.test(css);
    const tab_words_nowrap = /\.opened-tab\s*\{[^}]*white-space:\s*nowrap/s.test(css);
    const running_on_the_right = /\.running-group\s*\{[^}]*margin-left:\s*auto/s.test(css);
    seen_lines.push(`Bar holds opened-tabs-group: ${group_in_html}; scratch and the trigger whole: ${scratch_words_whole}`);
    seen_lines.push(`CSS keeps html, body and .page at the window: ${page_stays_at_window}; group scrolls sideways: ${group_scrolls}; tab words nowrap: ${tab_words_nowrap}; running group at the right: ${running_on_the_right}`);
    seen_lines.push(`Screen now ${get_whiteboard_client_session().which_screen_is_visible}; current ${get_whiteboard_client_session().current_tab_key}`);
    results.push({
      row_in_words: "Opened tabs sit in their own group that can scroll sideways; the page stays at the window width; scratch and the trigger stay whole; nothing running stays at the right",
      passed: group_in_html && scratch_words_whole && page_stays_at_window && group_scrolls && tab_words_nowrap && running_on_the_right,
      seen_lines,
    });
  }

  /* 10. After the log service restarts, a restored scratch tab whose lines are gone says so and stays open. */
  {
    const seen_lines: string[] = [];
    const key = scratch_tab_keys_the_page_holds()[0];
    if (!key) {
      results.push({ row_in_words: "A restored scratch tab whose lines are gone says the exact gone words and stays open", passed: false, seen_lines: ["There was no scratch tab."] });
    } else {
      page.click_on_the_bar("open", key);
      await tick_until(page, () => looked_at_scratch_is_the_run_drawn(key));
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
      seen_lines.push(`Strip markup: ${strip}`);
      seen_lines.push(`Tab still open: ${still_open}; poll N for that tab: ${watch?.display_line_number_after_which_to_read}; generation sent: ${JSON.stringify(last_poll?.last_poll_generation_seen_for_scratch_discovery)}`);
      results.push({
        row_in_words: "When a scratch tab’s lines are gone, the strip says exactly that they are gone, shows no walking controls, running or last record, keeps the tab, and still asks for new keys",
        passed:
          gone &&
          strip.includes("This temporary run's lines are gone. Close the tab.") &&
          !strip.includes("walk-previous") &&
          !strip.includes(">running<") &&
          !strip.includes("last record") &&
          still_open &&
          watch?.display_line_number_after_which_to_read === 0 &&
          typeof last_poll?.last_poll_generation_seen_for_scratch_discovery === "number",
        seen_lines,
      });
    }
  }

  /* 11. Closing a scratch tab that fails to delete keeps the tab and says the close did not finish. */
  {
    const seen_lines: string[] = [];
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl for a tab whose close will fail, exit ${curl.exit_code}`);
    const appeared = await tick_until(page, () => scratch_tab_keys_the_page_holds().length >= 1);
    const key = scratch_tab_keys_the_page_holds()[0];
    if (!appeared || !key) {
      results.push({ row_in_words: "If delete fails, the scratch tab stays and the page says the close did not finish", passed: false, seen_lines: [...seen_lines, "No scratch tab appeared."] });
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
        passed: still_there && words.includes("The close did not finish."),
        seen_lines,
      });
    }
  }

  /* 12. Stopping the dev log service takes both stores down (it owns the run store, point E),
     so the page says both cannot be reached, never an empty screen that reads as "nothing ran".
     The log-only words are proved in the gate pool, where only the one binding is stubbed. */
  {
    const seen_lines: string[] = [];
    const stop_line = await world.dev_log_service.stop_by_process_id_with_interrupt_first();
    seen_lines.push(stop_line);
    await tick_a_few_times(page, 4);
    const words = page.doc.getElementById("whiteboard-reachability")?.textContent ?? "";
    seen_lines.push(`Reachability while the dev log service is stopped: ${words}`);
    const restarted = await restart_only_the_dev_log_service(world);
    seen_lines.push(`Log service started again, process id ${restarted.new_process_id}`);
    const wanted = "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";
    results.push({
      row_in_words: "When the dev log service is stopped, both stores are unreachable (it owns the run store), so the page says both cannot be reached in the exact both-down words, and never an empty screen that reads as nothing ran",
      passed: words === wanted,
      seen_lines,
    });
  }

  /* 13. If the workbench program cannot be reached, the page keeps the locked poll-failed words. */
  {
    const seen_lines: string[] = [];
    page.refuse_every_poll.value = true;
    await page.tick();
    const words = page.doc.getElementById("whiteboard-reachability")?.textContent ?? "";
    page.refuse_every_poll.value = false;
    seen_lines.push(`Reachability when the workbench program cannot be reached: ${words}`);
    results.push({
      row_in_words: "If the workbench program cannot be reached, the page says: Poll to the workbench program failed; try again when the bench is up.",
      passed: words.includes("Poll to the workbench program failed; try again when the bench is up."),
      seen_lines,
    });
  }

  /* 14. The map fit, wrapped names, far type, and temporary-run hover words. */
  {
    const seen_lines: string[] = [];
    const curl = send_the_locked_curl_to_the_registrar_copy();
    seen_lines.push(`Curl so a scratch run with lines is drawn for the map check, exit ${curl.exit_code}`);
    const before = new Set(scratch_tab_keys_the_page_holds());
    await tick_until(page, () => scratch_tab_keys_the_page_holds().some((held) => !before.has(held)));
    const key = scratch_tab_keys_the_page_holds().find((held) => !before.has(held));
    if (key) {
      page.click_on_the_bar("open", key);
      await tick_until(page, () => looked_at_scratch_is_the_run_drawn(key));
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
      row_in_words: "A long finished run fits the window with no 18% floor, every box is one fixed size tall enough for a three-line name, names wrap, far type stays large, and a temporary-run input hover says only Click the node to pin this.",
      passed:
        fit > 0 &&
        fit < 0.18 &&
        everyBoxIsOneSize &&
        names_wrap &&
        far_type &&
        hover === "Click the node to pin this." &&
        !hover.includes("and change it"),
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
