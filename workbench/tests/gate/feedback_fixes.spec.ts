import { env } from "cloudflare:test";
import { describe, it } from "vitest";
import registrarWorkbenchToml from "../../../situation_registrar/workbench.toml?raw";

import {
  build_run_map_layout_from_recorded_run,
  read_recorded_run_from_dev_log_lines,
  type CallTreeLayoutModel,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import {
  apply_poll_tick_json_to_screen,
  read_last_run_slices,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  add_striped_tab_for_new_temporary_run_without_switching_screen,
  create_empty_whiteboard_client_session,
  get_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  set_walk_step,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  box_face_html_for_a_machine_check,
  mark_box_overflow_for_a_machine_check,
  map_keyboard_escape,
  type MapPaintContents,
} from "../../whiteboard/paint_run_map_from_layout_payload";
import {
  set_more_running_list_open,
  top_bar_html,
} from "../../whiteboard/render_top_bar_from_tick_payload";
import { run_strip_html } from "../../whiteboard/render_run_strip_from_tick_payload";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { make_the_whiteboard_layout_css } from "../../whiteboard/whiteboard_static_shell_bytes";
import {
  run_a_late_alarm_with_its_own_kept_run,
  trigger_words_of_an_alarm_without_a_story,
} from "../../starters/run_a_late_alarm_with_its_own_kept_run";
import {
  record_ephemeral_watch_key_for_poll_discovery,
} from "../../dev_log_service/record_ephemeral_watch_key_for_poll_discovery";
import { list_new_ephemeral_watch_keys_for_poll_since_generation } from "../../dev_log_service/list_new_ephemeral_watch_keys_for_poll_since_generation";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { create_a_map_painter_stand_in_document } from "./a_page_stand_in_for_the_map_painters";
import {
  a_delivery,
  a_line,
  append_a_delivery,
  type GateEnvForSeeding,
} from "./harness_for_run_store_rows";
import { register_walk_and_map_keyboard_from_boot } from "../../whiteboard/handle_walk_and_map_keyboard";
import { expose_active_workbench_profile_to_page } from "../../workbench_program/expose_active_workbench_profile_to_page";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

const gate_env = env as unknown as GateEnvForSeeding;
const html_of = (element: { innerHTML: string }): string => element.innerHTML;
const raw_broken_version =
  (env as unknown as Record<string, string | undefined>)[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted_broken_version: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

async function run_feedback_row(expect_the_row: () => Promise<void> | void): Promise<void> {
  await run_one_row_with_its_broken_version(wanted_broken_version, {
    prepare: () => {},
    expect_the_row,
  });
}

function one_fixture_line(over: Partial<DevLogLineForLayout> & { call: string; moment: string; display_line_number: number }): DevLogLineForLayout {
  return { called_by: "0", position: "0", data: {}, time: 1000 + over.display_line_number, ...over };
}

function lines_of_a_finished_multi_step_run(): DevLogLineForLayout[] {
  return [
    one_fixture_line({ call: "1", moment: "function_went_in", display_line_number: 1, data: { given: "root arg" } }),
    one_fixture_line({ call: "2", called_by: "1", position: "1", moment: "function_went_in", display_line_number: 2, data: { given: "child arg" } }),
    one_fixture_line({ call: "2", called_by: "1", position: "1", moment: "function_came_out", display_line_number: 3, data: { answer: "child ok" } }),
    one_fixture_line({ call: "1", moment: "function_came_out", display_line_number: 4, data: { answer: "root done" } }),
    one_fixture_line({ call: "0", moment: "run ended", display_line_number: 5, data: { outcome: "finished" } }),
  ];
}

function layout_of_the_fixture(): CallTreeLayoutModel {
  return build_run_map_layout_from_recorded_run(read_recorded_run_from_dev_log_lines(lines_of_a_finished_multi_step_run()), {
    whether_live: false,
  });
}

function contents_at(layout: CallTreeLayoutModel, step_index: number, at_rest = false): MapPaintContents {
  return {
    identity: "feedback-fixes-fixture",
    layout,
    whether_live: false,
    step_index,
    whether_at_rest: at_rest,
    compare_boxes: null,
    compare_io: null,
    attempt_number: 1,
    thing_name: "feedback_fixes_story",
    next_attempt_number: 2,
  };
}

describe("workbench feedback fixes", () => {
  it("10.7-retry-trigger: an alarm no story started shows the component's declared retry words and the situation id", async () => {
    await run_feedback_row(async () => {
    if (!registrarWorkbenchToml.includes('alarm_trigger_words = "notice delivery retry"')) {
      throw new Error(
        "The Situation Registrar workbench.toml must declare alarm_trigger_words = \"notice delivery retry\".",
      );
    }
    const words = trigger_words_of_an_alarm_without_a_story("notice delivery retry", {
      id: { name: "bloom:S-bloom-story-a11fa6f3", toString: () => "bloom:S-bloom-story-a11fa6f3" },
    });
    if (words !== "notice delivery retry · S-bloom-story-a11fa6f3") {
      throw new Error(
        `The retry alarm trigger must be the component's words and the situation id; got ${JSON.stringify(words)}.`,
      );
    }
    const noName = trigger_words_of_an_alarm_without_a_story("notice delivery retry", {
      id: { name: "", toString: () => "S-bloom-curl-42" },
    });
    if (noName !== "notice delivery retry · S-bloom-curl-42") {
      throw new Error(`A retry alarm with no object name uses the id text; got ${JSON.stringify(noName)}.`);
    }
    const generic = trigger_words_of_an_alarm_without_a_story("", { id: { name: "shop:S-x" } });
    if (generic !== "alarm retry · S-x" || generic.includes("unknown trigger")) {
      throw new Error(`An alarm with no declared words must still be meaningful, never unknown trigger; got ${JSON.stringify(generic)}.`);
    }
    // Run the real alarm temporary-work path and capture the delivery context it sends.
    let captured: Record<string, unknown> | undefined;
    const pending: Array<Promise<unknown>> = [];
    const fake_service = {
      fetch: async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        const body = (await request.clone().json()) as Record<string, unknown>;
        if (typeof body.operation === "string" && body.operation === "claim_late_alarm_kept_run") {
          return new Response("no join", { status: 404 });
        }
        if (typeof body.operation === "string") {
          return Response.json({});
        }
        captured = body;
        const recording = body.recording as Record<string, unknown> | undefined;
        return Response.json({
          accepted_line_count: Array.isArray(body.lines) ? body.lines.length : 0,
          which_watched_recording_tier: "tier_2",
          ephemeral_watch_key: recording?.ephemeral_watch_key_for_tier_2,
          code_record_of_this_build_is_kept: false,
        });
      },
    };
    await run_a_late_alarm_with_its_own_kept_run({
      state: {
        id: { name: "bloom:S-bloom-story-a11fa6f3", toString: () => "bloom:S-bloom-story-a11fa6f3" },
        storage: { getAlarm: async () => null },
        waitUntil: (promise: Promise<unknown>) => pending.push(promise),
      } as never,
      env: { DEV_LOG_SERVICE: fake_service, whether_scratch_watches_are_allowed: true } as never,
      settings: {
        known_secret_field_names_for_redaction: [],
        names_that_are_not_secrets: [],
        alarm_trigger_words: "notice delivery retry",
      } as never,
      scheduled_time_epoch_ms: 1234,
      run_the_product_alarm: () => {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "SituationStoreDurableObject.alarm",
          undefined,
          false,
          () => [],
          () => undefined,
        );
      },
    });
    await Promise.all(pending);
    if (!captured) {
      throw new Error("The alarm temporary-work path sent no delivery; the real trigger words could not be read.");
    }
    const recording = captured.recording as Record<string, unknown>;
    const wire_trigger = String(recording.trigger_words_for_temporary_run ?? "");
    if (wire_trigger !== "notice delivery retry · S-bloom-story-a11fa6f3") {
      throw new Error(`The alarm temporary work delivery must carry the retry trigger words; got ${JSON.stringify(wire_trigger)}.`);
    }
    if (recording.how_this_run_was_started_when_known !== "alarm_retry") {
      throw new Error(`The alarm temporary run's how-started must say alarm_retry; got ${JSON.stringify(recording.how_this_run_was_started_when_known)}.`);
    }
    const key = String(recording.ephemeral_watch_key_for_tier_2 ?? "");
    create_empty_whiteboard_client_session();
    add_striped_tab_for_new_temporary_run_without_switching_screen(key);
    const bar_slice = {
      opened_tabs: [{ tab_kind: "tier_2_scratch", tab_key: key, scratch_trigger_words: wire_trigger }],
      running: { count: 0, visible_tabs: [], overflow_tabs: [] },
      whether_simulation_controls_visible: false,
    };
    const bar = top_bar_html(bar_slice as never);
    const strip = run_strip_html(
      {
        recording_key: key,
        whether_temporary_run: true,
        whether_temporary_run_lines_are_gone: false,
        state_word: "finished",
        total_walk_step_count: 0,
        scratch_trigger_words: wire_trigger,
      } as never,
      "",
    );
    if (!bar.includes(wire_trigger) || !strip.includes(wire_trigger) || bar.includes("unknown trigger") || strip.includes("unknown trigger")) {
      throw new Error(`The drawn tab and strip must both show ${JSON.stringify(wire_trigger)}, never unknown trigger; got tab ${bar.slice(0, 260)} strip ${strip.slice(0, 260)}.`);
    }
    });
  });

  it("10.2-first-tick-trigger: a new scratch tab paints its known trigger words on its very first paint", async () => {
    await run_feedback_row(async () => {
    const key = "0190fb1e-0000-7000-8000-firsttick001";
    record_ephemeral_watch_key_for_poll_discovery(key, "notice delivery retry · S-first-tick");
    const listed = list_new_ephemeral_watch_keys_for_poll_since_generation({
      last_generation: 0,
      last_start_id: undefined,
    });
    if (!listed.new_ephemeral_watch_keys.includes(key)) {
      throw new Error("The newly recorded scratch key must appear in the new-key list.");
    }
    if (listed.trigger_words_by_new_ephemeral_watch_key[key] !== "notice delivery retry · S-first-tick") {
      throw new Error(
        `The new-key list must carry the key's trigger words; got ${JSON.stringify(listed.trigger_words_by_new_ephemeral_watch_key[key])}.`,
      );
    }
    create_empty_whiteboard_client_session();
    const doc = create_minimal_whiteboard_document();
    const bar_slice = {
      opened_tabs: [],
      running: { count: 0, visible_tabs: [], overflow_tabs: [] },
      whether_simulation_controls_visible: false,
    };
    apply_poll_tick_json_to_screen(doc, {
      bar_screen_slice: bar_slice,
      new_ephemeral_watch_keys_to_open_tabs_for: [key],
      scratch_trigger_words_for_new_temporary_runs: { [key]: "notice delivery retry · S-first-tick" },
    } as unknown as PollTickJsonForScreen);
    const bar_html = top_bar_html(bar_slice as never);
    if (!bar_html.includes("opened-tab is-scratch") || !bar_html.includes("notice delivery retry · S-first-tick")) {
      throw new Error(`The first paint of the new scratch tab must show its striped marker and trigger words; got ${bar_html.slice(0, 400)}.`);
    }
    if (bar_html.includes("unknown trigger")) {
      throw new Error(`A newly discovered scratch tab must not flash unknown trigger when its words are known; got ${bar_html.slice(0, 400)}.`);
    }
    const strip_html = run_strip_html(
      {
        recording_key: key,
        whether_temporary_run: true,
        whether_temporary_run_lines_are_gone: false,
        state_word: "finished",
        total_walk_step_count: 0,
        scratch_trigger_words: "",
      } as never,
      "",
    );
    if (!strip_html.includes("notice delivery retry · S-first-tick") || strip_html.includes("unknown trigger")) {
      throw new Error(`The strip's first paint must use the discovered trigger words, not unknown trigger; got ${strip_html.slice(0, 300)}.`);
    }
    });
  });

  it("10.2-bar-overlay: the tab rail has a thin overlay indicator and the bar does not clip +N more", async () => {
    await run_feedback_row(async () => {
    const check_bar_overlay = (css: string, html: string): void => {
      const tab_bar = /\.tab-bar\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
      if (/overflow\s*:\s*hidden/.test(tab_bar)) {
        throw new Error(`The bar must not clip its +N more list; .tab-bar still sets overflow: hidden (${tab_bar.trim()}).`);
      }
      const group = /\.opened-tabs-group\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
      if (!/scrollbar-width\s*:\s*none/.test(group) || !/\.opened-tabs-group::-webkit-scrollbar\s*\{[^}]*display\s*:\s*none/.test(css)) {
        throw new Error("The opened-tabs group must hide the native scrollbar so it never takes layout height.");
      }
      if (!/\.tabs-scroll-indicator\s*\{[^}]*position\s*:\s*absolute[^}]*pointer-events\s*:\s*none/s.test(css)) {
        throw new Error("The tab scroll indicator must be an absolute overlay that takes no layout space.");
      }
      for (const piece of ['class="opened-tabs-holder"', 'class="opened-tabs-group"', 'class="tabs-scroll-indicator"']) {
        if (!html.includes(piece)) {
          throw new Error(`The bar markup must include ${piece}; got ${html.slice(0, 300)}.`);
        }
      }
      if (!html.startsWith('<button class="home-tab') || html.indexOf('class="home-tab') > html.indexOf('class="opened-tabs-holder"')) {
        throw new Error("Home must stay fixed at the left end of the bar; the bar markup must start with Home.");
      }
    };
    create_empty_whiteboard_client_session();
    const session = get_whiteboard_client_session();
    session.opened_tabs_in_bar = Array.from({ length: 9 }, (_, index) => ({
      tab_kind: "tier_2_scratch" as const,
      tab_key: `many-tab-${index}`,
    }));
    set_more_running_list_open(true);
    const overflowing_bar = top_bar_html({
      opened_tabs: [],
      running: {
        count: 5,
        visible_tabs: [
          { recording_key: "r1", thing_name: "thing_one", facts_words: "attempt 1" },
          { recording_key: "r2", thing_name: "thing_two", facts_words: "attempt 2" },
          { recording_key: "r3", thing_name: "thing_three", facts_words: "attempt 3" },
        ],
        overflow_tabs: [
          { recording_key: "r4", thing_name: "thing_four", facts_words: "attempt 4" },
          { recording_key: "r5", thing_name: "thing_five", facts_words: "attempt 5" },
        ],
      },
      whether_simulation_controls_visible: false,
    } as never);
    if (!overflowing_bar.includes("+2 more") || !overflowing_bar.includes("runs-list") || !overflowing_bar.includes("thing_four")) {
      throw new Error(`The bar must render the +N more list with all overflow rows; got ${overflowing_bar.slice(0, 400)}.`);
    }
    set_more_running_list_open(false);
    check_bar_overlay(make_the_whiteboard_layout_css(), overflowing_bar);
    const broken_cases = [
      [{ whether_the_bar_clips_the_more_list: true }, "The bar must not clip"],
      [{ whether_the_tab_rail_shows_native_scrollbar: true }, "The opened-tabs group must hide"],
    ] as const;
    for (const [option, words] of broken_cases) {
      let failed = false;
      try {
        check_bar_overlay(make_the_whiteboard_layout_css(option), top_bar_html(null));
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith(words)) {
          throw error;
        }
        failed = true;
      }
      if (!failed) {
        throw new Error(`The broken bar CSS ${JSON.stringify(option)} passed, so the check proves nothing.`);
      }
    }
    });
  });

  it("MAP5-box-overflow-hint: a box clips moments inside a fixed box, keeps labels whole, and shows + more only when overflowing", async () => {
    await run_feedback_row(async () => {
    const css = make_the_whiteboard_layout_css();
    if (!/\.moments-clip\s*\{[^}]*overflow\s*:\s*hidden/s.test(css)) {
      throw new Error("Moments must be clipped inside an inner wrapper, not drawn outside the fixed box.");
    }
    if (!/\.moment dt\s*\{[^}]*white-space\s*:\s*nowrap/s.test(css)) {
      throw new Error("Moment labels must stay on one line and never wrap into fake blank rows.");
    }
    if (!/\.box-more-hint\s*\{[^}]*display\s*:\s*none/s.test(css) || !/\.map-box\.is-overflowing \.box-more-hint\s*\{[^}]*display\s*:\s*block/s.test(css)) {
      throw new Error("The more hint must be hidden for a fitting box and shown only through the is-overflowing class.");
    }
    const layout = layout_of_the_fixture();
    const html = box_face_html_for_a_machine_check(layout.boxes[0]!, contents_at(layout, 3, true), "done", false);
    if (!html.includes('class="moments-clip"') || !html.includes('class="box-more-hint"') || !html.includes("… more")) {
      throw new Error(`A box face must hold the clipped moments wrapper and the conditional more hint; got ${html.slice(0, 300)}.`);
    }
    const standin = create_a_map_painter_stand_in_document();
    const make_painted_box = (scrollHeight: number): {
      classList: { add: (name: string) => void; remove: (name: string) => void; contains: (name: string) => boolean };
      querySelector: (selector: string) => unknown;
      className?: string;
    } => {
      let classes = new Set<string>();
      const classList = {
        add: (name: string) => { classes.add(name); },
        remove: (name: string) => { classes.delete(name); },
        contains: (name: string) => classes.has(name),
      };
      const article: {
        classList: typeof classList;
        querySelector: (selector: string) => unknown;
      } = {
        classList,
        querySelector: (selector: string) =>
          selector === ".moments-clip" ? { scrollHeight, clientHeight: 100 } : null,
      };
      Object.defineProperty(article, "className", {
        get: () => [...classes].join(" "),
        set: (value: string) => {
          classes = new Set(String(value).split(/\s+/).filter(Boolean));
        },
      });
      return article;
    };
    const overflowing_box = make_painted_box(240);
    const fitting_box = make_painted_box(80);
    standin.world.querySelectorAll = ((selector: string) =>
      selector === ".map-box" ? [overflowing_box, fitting_box] : []) as never;
    standin.paint(contents_at(layout, 3, true));
    if (!overflowing_box.classList.contains("is-overflowing") || fitting_box.classList.contains("is-overflowing")) {
      throw new Error("Only the box whose painted moments overflow the fixed box must show the more hint.");
    }
    standin.clickBox(layout.boxes[0]!.box_id);
    const full_card = html_of(standin.cards.following);
    for (const data of ["root arg", "root done"]) {
      if (!full_card.includes(data)) {
        throw new Error(`Clicking the overflowing box must open the full card holding ${JSON.stringify(data)}; got ${full_card.slice(0, 300)}.`);
      }
    }
    standin.clickMapAct("pin-card");
    standin.paint(contents_at(layout, 2, false));
    if (!overflowing_box.classList.contains("is-overflowing") || fitting_box.classList.contains("is-overflowing")) {
      throw new Error("An incremental step repaint must keep the conditional more hint on overflowing boxes and hidden on fitting ones.");
    }
    const make_article = () => {
      const added = new Set<string>();
      const classList = {
        add: (name: string) => added.add(name),
        remove: (name: string) => added.delete(name),
      };
      return { added, classList };
    };
    const fitting = make_article();
    mark_box_overflow_for_a_machine_check({
      classList: fitting.classList,
      querySelector: () => ({ scrollHeight: 80, clientHeight: 100 }),
    });
    if (fitting.added.has("is-overflowing")) {
      throw new Error("A box whose moments fit must show no more hint.");
    }
    const overflowing = make_article();
    mark_box_overflow_for_a_machine_check({
      classList: overflowing.classList,
      querySelector: () => ({ scrollHeight: 240, clientHeight: 100 }),
    });
    if (!overflowing.added.has("is-overflowing")) {
      throw new Error("A box whose moments overflow must show the more hint.");
    }
    });
  });

  it("10.5-card-readability: nested card data is indented by two spaces and a stored-value mark is never escaped inside JSON", async () => {
    await run_feedback_row(async () => {
    const mark = '{"$stored_value":7}';
    const lines: DevLogLineForLayout[] = [
      one_fixture_line({
        call: "1",
        moment: "function_went_in",
        display_line_number: 1,
        data: { given: { first: 1, nested: { answer: mark }, list: ["a", "b"] } },
      }),
      one_fixture_line({
        call: "1",
        moment: "function_came_out",
        display_line_number: 2,
        data: { answer: "ok", saved: { field: "Name", old: "Prime", new: mark } },
      }),
      one_fixture_line({ call: "0", moment: "run ended", display_line_number: 3, data: { outcome: "finished" } }),
    ];
    const layout = build_run_map_layout_from_recorded_run(read_recorded_run_from_dev_log_lines(lines), {
      whether_live: false,
    });
    const blocks = layout.boxes[0]!.card_blocks;
    const all = blocks.map((block) => block.text).join("\n");
    if (!all.includes('\n  "first": 1') || !all.includes('\n  "nested": {') || !all.includes('    "answer":')) {
      throw new Error(`Nested card data must be indented by two spaces per level; got ${JSON.stringify(all.slice(0, 400))}.`);
    }
    if (all.includes('\\"$stored_value\\"')) {
      throw new Error(`A stored-value mark must not be drawn escaped inside JSON; got ${JSON.stringify(all.slice(0, 400))}.`);
    }
    if (!all.includes("\n  to    " + mark)) {
      throw new Error(`The saved-change mark must stay whole; got ${JSON.stringify(all.slice(0, 400))}.`);
    }
    const real_shape = build_run_map_layout_from_recorded_run(
      read_recorded_run_from_dev_log_lines([
        one_fixture_line({
          call: "1",
          moment: "function_went_in",
          display_line_number: 1,
          data: { given: `arg {first:1,nested:{answer:${mark}},list:["a","b"]}` },
        }),
        one_fixture_line({ call: "1", moment: "function_came_out", display_line_number: 2, data: { answer: "ok" } }),
      ]),
      { whether_live: false },
    );
    const real_text = real_shape.boxes[0]!.card_blocks.map((block) => block.text).join("\n");
    if (!real_text.includes("arg {\n  first:1,") || !real_text.includes("\n  nested:{\n    answer:")) {
      throw new Error(`Copied function_went_in data with a nested object/list must be indented inside its text; got ${JSON.stringify(real_text.slice(0, 400))}.`);
    }
    });
  });

  it("10.5-card-step-data: new-kind moments, saved changes and refusals appear only from their step in boxes and cards", async () => {
    await run_feedback_row(async () => {
    const place = {
      place_number: 4,
      file: "sample.ts",
      line: 12,
      function_name: "fn",
      class_name: "",
      name: "shown",
      kind_word: "local_changed",
      source_text_of_the_test: "",
      written_types: "",
      written_inside: "",
      asks_an_ai_model: false,
    };
    const layout = build_run_map_layout_from_recorded_run(
      read_recorded_run_from_dev_log_lines([
        one_fixture_line({ call: "1", moment: "function_went_in", display_line_number: 1, data: { given: "arg" } }),
        one_fixture_line({
          call: "1",
          moment: "local_changed",
          display_line_number: 2,
          data: { new: '"red"' },
          place_row: place,
        }),
        one_fixture_line({ call: "1", moment: "function_came_out", display_line_number: 3, data: { answer: "ok", saved: { field: "Name", old: "Prime", new: "New" } } }),
      ]),
      { whether_live: false },
    );
    const box = layout.boxes[0]!;
    const local_moment = box.moments.find((moment) => moment.label === "local changed");
    if (!local_moment || local_moment.shown_from_step_index !== 1) {
      throw new Error(`The local changed box moment must be shown only from its recorded step 1; got ${JSON.stringify(local_moment)}.`);
    }
    const saved_moment = box.moments.find((moment) => moment.text.includes("Name"));
    if (!saved_moment || saved_moment.shown_from_step_index !== 2) {
      throw new Error(`A saved changed box moment must be shown only from the step the call came out (2); got ${JSON.stringify(saved_moment)}.`);
    }
    const standin = create_a_map_painter_stand_in_document();
    standin.paint(contents_at(layout, 0, false));
    standin.clickBox("1");
    const at_zero = html_of(standin.cards.following);
    if (at_zero.includes("local changed") || at_zero.includes("shown") || at_zero.includes("Name")) {
      throw new Error(`At step 0 the card must not show later new-kind or saved-change data; got ${at_zero.slice(0, 400)}.`);
    }
    standin.paint(contents_at(layout, 1, false));
    const at_one = html_of(standin.cards.following);
    if (!at_one.includes("local changed") || at_one.includes("Name")) {
      throw new Error(`At step 1 the card must show the local changed data but not the later saved change; got ${at_one.slice(0, 400)}.`);
    }
    standin.paint(contents_at(layout, 2, false));
    const at_two = html_of(standin.cards.following);
    if (!at_two.includes("Name") || !at_two.includes("New")) {
      throw new Error(`At step 2 the card must show the saved change; got ${at_two.slice(0, 400)}.`);
    }
    });
  });

  it("10.6-card-follow-pin-step: click opens an unpinned following card that follows the step, pin keeps a dedicated card, another opens beside it, minimize/scroll/Escape work", async () => {
    await run_feedback_row(async () => {
    const layout = layout_of_the_fixture();
    const standin = create_a_map_painter_stand_in_document();
    standin.paint(contents_at(layout, 0, false));
    standin.clickBox("2");
    if (!html_of(standin.cards.following).includes(">following</span>") || html_of(standin.cards.following).includes(">pinned</span>")) {
      throw new Error("Clicking a box must open an unpinned following card.");
    }
    if (!html_of(standin.cards.following).includes("Not gone in yet, at this step.") || html_of(standin.cards.following).includes("child arg")) {
      throw new Error("At a step before the call went in, the card must show exactly Not gone in yet, at this step and no future data.");
    }
    if (!/data-map-act="pin-card"/.test(html_of(standin.cards.following))) {
      throw new Error("The following card must carry a separate pin control.");
    }
    standin.paint(contents_at(layout, 1, false));
    if (!html_of(standin.cards.following).includes("Has not come out yet, at this step.") || !html_of(standin.cards.following).includes("child arg") || html_of(standin.cards.following).includes("child ok")) {
      throw new Error("The following card must follow the step and show the alive call's went-in data, not its future came-out data.");
    }
    standin.paint(contents_at(layout, 2, false));
    if (!html_of(standin.cards.following).includes("child ok") || html_of(standin.cards.following).includes("Has not come out yet, at this step.")) {
      throw new Error("Once the call came out at the step, the following card must show the whole recorded data including came out.");
    }
    standin.clickBox("1");
    if (!html_of(standin.cards.following).includes("root arg") || !html_of(standin.cards.following).includes("Has not come out yet, at this step.") || html_of(standin.cards.following).includes("root done")) {
      throw new Error("Opening another call must move the following card to that call at this step.");
    }
    standin.clickMapAct("pin-card");
    if (html_of(standin.cards.following) !== "" || !html_of(standin.cards.pinned).includes(">pinned</span>")) {
      throw new Error("Pin must move the card to the pinned card and close the following card.");
    }
    standin.clickBox("2");
    if (html_of(standin.cards.following) === "" || !html_of(standin.cards.pinned).includes(">pinned</span>")) {
      throw new Error("Opening another component while a card is pinned must open a following card beside the pinned card.");
    }
    const css = make_the_whiteboard_layout_css();
    if (!/\.map-viewport\.has-pinned-card \.following-card:not\(\[hidden\]\)\s*\{[^}]*right\s*:\s*490px/s.test(css)) {
      throw new Error("A following card opened while a pinned card is open must sit beside the pinned card, not cover it.");
    }
    const pinned_before = html_of(standin.cards.pinned);
    standin.paint(contents_at(layout, 0, false));
    if (!html_of(standin.cards.pinned).includes(">pinned</span>") || !html_of(standin.cards.pinned).includes("root arg")) {
      throw new Error("The pinned card must stay on its call while the step moves.");
    }
    if (!html_of(standin.cards.following).includes("root arg")) {
      throw new Error("The following card must move to the call of the newly highlighted step.");
    }
    standin.paint(contents_at(layout, 3, false));
    if (!html_of(standin.cards.pinned).includes("root done")) {
      throw new Error("At a later step where the pinned call has come out, the pinned card must show its came-out data.");
    }
    if (html_of(standin.cards.pinned) === pinned_before) {
      throw new Error("The pinned card must show its own call's state at the current step.");
    }
    standin.clickMapAct("minimize-card", { cardKind: "following" });
    if (!html_of(standin.cards.following).includes("restore") || !html_of(standin.cards.following).includes("following")) {
      throw new Error("Minimizing must keep the card's top line and offer restore.");
    }
    standin.clickMapAct("minimize-card", { cardKind: "following" });
    if (!html_of(standin.cards.following).includes("minimize")) {
      throw new Error("Restoring must bring back the card body and minimize control.");
    }
    const pinned_scroll = 73;
    standin.cards.pinned.scrollTop = pinned_scroll;
    standin.paint(contents_at(layout, 2, false));
    if (standin.cards.pinned.scrollTop !== pinned_scroll) {
      throw new Error("A step repaint must keep the pinned card's scroll position.");
    }
    map_keyboard_escape();
    if (!standin.cards.following.hidden || standin.cards.pinned.hidden) {
      throw new Error("Escape must close the following card first and keep the pinned card.");
    }
    map_keyboard_escape();
    if (!standin.cards.pinned.hidden) {
      throw new Error("A second Escape must close the pinned card.");
    }
    // A following node card also moves to the highlighted call when the step changes.
    standin.paint(contents_at(layout, 0, false));
    standin.clickIoNode("input");
    if (!html_of(standin.cards.following).includes("Input at start")) {
      throw new Error("Clicking the input node must open its following input card.");
    }
    standin.paint(contents_at(layout, 1, false));
    if (html_of(standin.cards.following).includes("Input at start") || !html_of(standin.cards.following).includes("child arg")) {
      throw new Error("A following node card must move to the call of the highlighted step on Next.");
    }
    standin.clickMapAct("pin-card");
    const empty_layout = build_run_map_layout_from_recorded_run(read_recorded_run_from_dev_log_lines([]), { whether_live: false });
    standin.paint({
      ...contents_at(layout, 1, false),
      layout: empty_layout,
      identity: "feedback-fixes-fixture",
    });
    if (!standin.cards.pinned.hidden || get_whiteboard_client_session().call_id_whose_card_is_shown !== null) {
      throw new Error("A pinned card whose call is gone must close and clear the poll's pinned-card call.");
    }
    });
  });

  it("10.6-follow-sets-step-one: the real follow click and F key set the walk to step 1 at 100 percent zoom on a finished populated run", async () => {
    await run_feedback_row(async () => {
    const layout = layout_of_the_fixture();
    create_empty_whiteboard_client_session();
    open_tier_1_attempt_as_run_tab_on_whiteboard_session("feedback-follow-run");
    const session = get_whiteboard_client_session();
    session.total_walk_step_count = layout.steps.length;
    set_walk_step(layout.steps.length - 1);
    const standin = create_a_map_painter_stand_in_document();
    const asked_to_step: number[] = [];
    const callbacks: { go_to_step: (index: number) => void } = {
      go_to_step: (index: number) => {
        asked_to_step.push(index);
        set_walk_step(index);
        standin.paint(
          contents_at(
            layout,
            get_whiteboard_client_session().walk_step_index,
            get_whiteboard_client_session().whether_walk_is_at_rest,
          ),
          callbacks,
        );
      },
    };
    standin.paint(contents_at(layout, layout.steps.length - 1, true), callbacks);
    standin.dispatchOnViewport("wheel", {
      target: { closest: () => null },
      preventDefault: () => {},
      deltaMode: 0,
      deltaX: 0,
      deltaY: -200,
      ctrlKey: true,
      clientX: 100,
      clientY: 100,
    });
    if (standin.zoomReadout.textContent === "100%") {
      throw new Error("The test could not move the zoom away from 100% before testing follow.");
    }
    standin.clickMapAct("follow");
    if (asked_to_step[0] !== 0 || session.walk_step_index !== 0 || session.whether_walk_is_at_rest !== false) {
      throw new Error(
        `Clicking follow on a finished run must set the walk to step 1; asked=${JSON.stringify(asked_to_step)} step=${session.walk_step_index} at_rest=${session.whether_walk_is_at_rest}.`,
      );
    }
    if (standin.followButton.hidden !== true) {
      throw new Error("Follow must hide its button while following.");
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (standin.zoomReadout.textContent !== "100%") {
      throw new Error(`Follow must return the map to 100 percent zoom; it reads ${standin.zoomReadout.textContent}.`);
    }
    // The F key does the same through the real keyboard handler.
    const listeners = new Map<string, Array<(event: Record<string, unknown>) => void>>();
    const doc = create_minimal_whiteboard_document() as unknown as {
      addEventListener: (type: string, listener: (event: Record<string, unknown>) => void) => void;
    };
    doc.addEventListener = (type, listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    };
    register_walk_and_map_keyboard_from_boot(doc as never);
    set_walk_step(layout.steps.length - 1);
    standin.dispatchOnViewport("wheel", {
      target: { closest: () => null },
      preventDefault: () => {},
      deltaMode: 0,
      deltaX: 0,
      deltaY: -200,
      ctrlKey: true,
      clientX: 100,
      clientY: 100,
    });
    for (const listener of listeners.get("keydown") ?? []) {
      listener({ key: "F", target: {}, preventDefault: () => {} });
    }
    if (asked_to_step.filter((index) => index === 0).length < 2 || session.walk_step_index !== 0) {
      throw new Error(`Pressing F on a finished run must also set the walk to step 1; asked=${JSON.stringify(asked_to_step)} step=${session.walk_step_index}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (standin.zoomReadout.textContent !== "100%") {
      throw new Error(`Pressing F must return the map to 100 percent zoom; it reads ${standin.zoomReadout.textContent}.`);
    }
    });
  });

  it("10.6-card-scroll: vertical scrolling over code chains to the card and code keeps sideways scroll without trapping", async () => {
    await run_feedback_row(async () => {
    const check_card_scroll_rules = (css: string): void => {
      const card_code = /\.card-code\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
      if (/overscroll-behavior\s*:\s*contain/.test(card_code)) {
        throw new Error("The code block must not trap vertical scrolling with overscroll-behavior: contain.");
      }
      if (!/overflow-x\s*:\s*auto/.test(card_code) || !/overflow-y\s*:\s*hidden/.test(card_code)) {
        throw new Error("The code block must keep horizontal scrolling and not become a vertical scroll container.");
      }
      if (!/\.hover-card,\s*\.pinned-card,\s*\.following-card\s*\{[^}]*touch-action\s*:\s*pan-y/s.test(css)) {
        throw new Error("Cards must allow vertical touch panning.");
      }
    };
    check_card_scroll_rules(make_the_whiteboard_layout_css());
    let broken_failed = false;
    try {
      check_card_scroll_rules(make_the_whiteboard_layout_css({ whether_the_code_block_traps_vertical_scroll: true }));
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("The code block must not trap vertical scrolling")) {
        throw error;
      }
      broken_failed = true;
    }
    if (!broken_failed) {
      throw new Error("The broken scroll CSS passed, so the check proves nothing.");
    }
    const layout = layout_of_the_fixture();
    const standin = create_a_map_painter_stand_in_document();
    standin.paint(contents_at(layout, 1, false));
    standin.clickBox("1");
    standin.cards.following.scrollTop = 90;
    standin.paint(contents_at(layout, 1, false));
    if (standin.cards.following.scrollTop !== 90) {
      throw new Error("A repaint of the same following card must keep its scroll position.");
    }
    });
  });

  it("10.7-missing-lines-baseline: consecutive numbering in one alive worker is not counted as missing lines", async () => {
    await run_feedback_row(async () => {
    const key = "feedback-missing-lines-baseline-run";
    await append_a_delivery(
      gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(key)),
      a_delivery([
        a_line({ number: 80, moment: "function_went_in", call: "1", position: "0" }),
        a_line({ number: 81, moment: "function_came_out", call: "1", position: "1" }),
      ]),
    );
    const stub = gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(key));
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
    });
    const body = (await read.json()) as { how_many_lines_of_the_run_were_not_saved?: number };
    if (body.how_many_lines_of_the_run_were_not_saved !== 0) {
      throw new Error(
        `A contiguous run numbered 80 and 81 in one alive worker has 0 missing lines; got ${body.how_many_lines_of_the_run_were_not_saved}.`,
      );
    }
    const gap_key = "feedback-missing-lines-gap-run";
    await append_a_delivery(
      gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(gap_key)),
      a_delivery([
        a_line({ number: 80, moment: "function_went_in", call: "1", position: "0" }),
        a_line({ number: 82, moment: "function_came_out", call: "1", position: "1" }),
      ]),
    );
    const gap_stub = gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(gap_key));
    const gap_read = await gap_stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
    });
    const gap_body = (await gap_read.json()) as { how_many_lines_of_the_run_were_not_saved?: number };
    if (gap_body.how_many_lines_of_the_run_were_not_saved !== 1) {
      throw new Error(`Numbers 80 and 82 have 1 gap inside the run; got ${gap_body.how_many_lines_of_the_run_were_not_saved}.`);
    }
    });
  });

  it("10.6-arrow-repeat-guard: a held arrow key does not run through steps, while each real press steps once", async () => {
    await run_feedback_row(async () => {
    const layout = layout_of_the_fixture();
    const recording_key = "feedback-arrow-repeat-run";
    create_empty_whiteboard_client_session();
    open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
    const strip = {
      recording_key,
      thing_kind_words: "Story",
      thing_name: "feedback_arrow_repeat_story",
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
    const tick = {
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
    } as unknown as PollTickJsonForScreen;
    const doc = create_minimal_whiteboard_document();
    apply_poll_tick_json_to_screen(doc, tick);
    set_walk_step(0);
    const listeners = new Map<string, Array<(event: Record<string, unknown>) => void>>();
    const fake_doc = doc as unknown as {
      addEventListener: (type: string, listener: (event: Record<string, unknown>) => void) => void;
    };
    fake_doc.addEventListener = (type, listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    };
    register_walk_and_map_keyboard_from_boot(fake_doc as never);
    const press = (key: string, repeat: boolean) => {
      for (const listener of listeners.get("keydown") ?? []) {
        listener({ key, repeat, target: {}, preventDefault: () => {} });
      }
    };
    const current_step = () => get_whiteboard_client_session().walk_step_index;
    press("ArrowRight", false);
    if (current_step() !== 1) {
      throw new Error(`One real ArrowRight press must advance one step to 1; got ${current_step()}.`);
    }
    press("ArrowRight", true);
    press("ArrowRight", true);
    if (current_step() !== 1) {
      throw new Error(`A held ArrowRight key repeat must not run through steps; got ${current_step()}.`);
    }
    press("ArrowLeft", false);
    if (current_step() !== 0) {
      throw new Error(`One real ArrowLeft press must go back one step to 0; got ${current_step()}.`);
    }
    });
  });

  it("10.6-unchanged-poll-skip: an unchanged poll answer repaints nothing and keeps the last slice objects", async () => {
    await run_feedback_row(async () => {
    const layout = layout_of_the_fixture();
    create_empty_whiteboard_client_session();
    open_tier_1_attempt_as_run_tab_on_whiteboard_session("feedback-poll-skip-run");
    const strip = {
      recording_key: "feedback-poll-skip-run",
      thing_kind_words: "Story",
      thing_name: "feedback_poll_skip_story",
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
    const map = {
      recording_key: "feedback-poll-skip-run",
      which_watched_recording_tier: "tier_1",
      whether_run_is_live: false,
      whether_temporary_run: false,
      layout,
    };
    const profile_flags_slice = expose_active_workbench_profile_to_page({
      active_profile_id: "laptop_quiet",
      prefer_bundled_for_worker: true,
    });
    const tick = {
      bar_screen_slice: {
        opened_tabs: [],
        running: { count: 0, visible_tabs: [], overflow_tabs: [] },
        whether_simulation_controls_visible: false,
      },
      run_strip_screen_slice: strip,
      run_map_layout_slice: map,
      profile_flags_slice,
    } as unknown as PollTickJsonForScreen;
    const doc = create_minimal_whiteboard_document();
    apply_poll_tick_json_to_screen(doc, tick);
    const first = read_last_run_slices();
    const reachability = doc.getElementById("whiteboard-reachability")!;
    reachability.textContent = "sentinel-no-repaint";
    const cloned = JSON.parse(JSON.stringify(tick)) as PollTickJsonForScreen;
    apply_poll_tick_json_to_screen(doc, cloned);
    const second = read_last_run_slices();
    if (second.map !== first.map) {
      throw new Error("An unchanged poll answer must not replace the kept map slice or repaint the map.");
    }
    if (reachability.textContent !== "sentinel-no-repaint") {
      throw new Error("An unchanged poll answer must not repaint the screen; the reachability region was repainted.");
    }
    const changed = JSON.parse(JSON.stringify(tick)) as PollTickJsonForScreen & {
      run_strip_screen_slice: { plain_words: string | null };
    };
    changed.run_strip_screen_slice.plain_words = "changed";
    apply_poll_tick_json_to_screen(doc, changed);
    if (read_last_run_slices().map === first.map) {
      throw new Error("A poll whose strip content changed must repaint.");
    }
    if (reachability.textContent === "sentinel-no-repaint") {
      throw new Error("A poll whose strip content changed must repaint the screen.");
    }
    // Equal-length value piece content changes are noticed by the signature.
    const with_piece = JSON.parse(JSON.stringify(tick)) as PollTickJsonForScreen & {
      value_pieces_for_page: Array<{ program: string; value_number: number; piece: number; pieces: number; text: string }>;
    };
    with_piece.value_pieces_for_page = [{ program: "p-", value_number: 1, piece: 0, pieces: 1, text: "aaaa" }];
    apply_poll_tick_json_to_screen(doc, with_piece);
    const third = read_last_run_slices();
    reachability.textContent = "sentinel-piece";
    const with_other_piece = JSON.parse(JSON.stringify(with_piece)) as typeof with_piece;
    with_other_piece.value_pieces_for_page = [{ program: "p-", value_number: 1, piece: 0, pieces: 1, text: "bbbb" }];
    apply_poll_tick_json_to_screen(doc, with_other_piece);
    if (reachability.textContent === "sentinel-piece") {
      throw new Error("A poll whose value piece content changed (same length) must repaint and remember the new piece.");
    }
    if (read_last_run_slices().map === third.map) {
      throw new Error("A poll whose value piece content changed must repaint the kept map.");
    }
    });
  });
});
