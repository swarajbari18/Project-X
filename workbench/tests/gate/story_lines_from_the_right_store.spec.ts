/**
 * 10.3-run-kept-in, 10.3-run-store-down, 10.3-both-down and 10.1-down: a tier-1 run is read
 * from the store its attempt row names, never from the other one because an answer was empty,
 * and each unreachable store names itself in the poll's words. The 10.1-down row proves the
 * log-service-only case (only DEV_LOG_SERVICE is unreachable there, and the run store answers)
 * and the page's words when the workbench program cannot be reached at all.
 *
 * Law, low_level_spec.md:
 *  - point E (:1950): "Which store a tier 1 run is read from is decided by the attempt row's
 *    `run_kept_in` mark, never by an empty answer: every new attempt row carries
 *    `run_kept_in = "shared run store"`, and a poll for it reads only `RUN_STORE`; a row without
 *    the mark is a run saved before the shared store, and the poll reads it only from
 *    `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM` ... A failure to reach one store is never a reason
 *    to read the other; it sets the run-store-unreachable words."
 *  - the binding table (:552, :554): `RUN_STORE` is used by "workbench program tier 1 read for
 *    an attempt row marked `run_kept_in = "shared run store"`"; `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM`
 *    is used by "only the old-run read, for an attempt row without the `run_kept_in` mark".
 *  - the read rule (:923): "An unreachable store sets the run-store-unreachable words; it is
 *    never a reason to read the other store."
 *  - RS9 (:437): "A run is read from the store its attempt row names in `run_kept_in`, never
 *    from the other one because an answer was empty (point E)."
 *  - screen 3.41 (:1622) holds the exact down words.
 * The 10.1-down plan row is at implementation_pieces.md :553: it measures the log-service-only
 * case and the page's words when the workbench program cannot be reached; the run-store-only
 * and both-down cases stay at piece 10.3. The 10.3 piece rows are at implementation_pieces.md
 * :891-893.
 *
 * The fault switches are looked up on their module at run time, so that while one is not
 * written yet the row fails with its own words instead of a module-load crash.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import * as the_poll_module from "../../workbench_program/assemble_poll_tick_response_for_browser";
import type { PollTickResponseBody } from "../../workbench_program/assemble_poll_tick_response_for_browser";
import * as the_run_store_choice_module from "../../workbench_program/read_tier_1_or_tier_2_watch_lines_for_page";
import * as the_attempt_row_module from "../../workbench_program/record_tier_1_attempt_metadata_from_starter";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import type { MinimalDocument } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { run_one_poll_tick_against_workbench_program } from "../../whiteboard/run_poll_loop_against_workbench_program";
import { a_delivery, a_line, append_a_delivery, read_lines_after } from "./harness_for_run_store_rows";
import {
  append_lines_to_run_store,
  poll_home,
  poll_the_run_tab,
  read_one_attempt_row,
  record_an_attempt_row as record_an_attempt_row_with_env,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/** Screen 3.41 (:1622), only the run store down. */
const RUN_STORE_ONLY_DOWN_WORDS =
  "The workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";

/** Screen 3.41 (:1622), only the log service down. */
const LOG_SERVICE_ONLY_DOWN_WORDS =
  "The log service cannot be reached, so this screen may be missing temporary runs. It is not saying that nothing ran.";

/** Screen 3.41 (:1622), both stores down. */
const BOTH_DOWN_WORDS =
  "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";

/** Screen 3.41 (:1622), the page cannot reach the workbench program itself. */
const WORKBENCH_PROGRAM_UNREACHABLE_WORDS =
  "Poll to the workbench program failed; try again when the bench is up.";

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/**
 * A switch the product exports for one gate row. It is read by name at run time: while the
 * product does not export it yet, the row says so in its own words and fails, never at load.
 */
function a_fault_switch_named(
  module_of_the_product: object,
  switch_name: string,
  row_id: string,
): (fault: string) => void {
  const found = (module_of_the_product as Record<string, unknown>)[switch_name];
  if (typeof found !== "function") {
    throw new Error(
      `${row_id}: the product has no fault switch ${switch_name} yet, so the row's broken version cannot be proved.`,
    );
  }
  return found as (fault: string) => void;
}

/**
 * GT3: runs one check, then the same check with the product's fault switched on, which must
 * fail by the row's own words. Any other error is thrown again raw, never counted as proof.
 */
async function the_broken_version_must_fail_by_its_own_words(
  switch_the_fault: (fault: string) => void,
  the_fault: string,
  holds: () => Promise<void>,
  first_words_of_the_rows_own_failures: readonly string[],
  the_broken_version_in_words: string,
): Promise<void> {
  let the_broken_version_failed = false;
  switch_the_fault(the_fault);
  try {
    await holds();
  } catch (error) {
    count_the_broken_version_failed_only_by_the_rows_own_words(error, first_words_of_the_rows_own_failures);
    the_broken_version_failed = true;
  } finally {
    switch_the_fault("none");
  }
  if (!the_broken_version_failed) {
    throw new Error(
      `The broken version, ${the_broken_version_in_words}, passed, so the fault ${the_fault} is missing or does nothing and the check proves nothing.`,
    );
  }
}

async function ask_the_home_catalog(body: Record<string, unknown>): Promise<Response> {
  const namespace = env.WORKBENCH_HOME_CATALOG;
  const stub = namespace.get(namespace.idFromName(HOME_CATALOG_SINGLETON));
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * One attempt row, recorded through the catalog DO's own operations, as a starter's call
 * records it. On the normal path the row carries `run_kept_in = "shared run store"`.
 */
async function record_an_attempt_row(thing_name: string, recording_key: string): Promise<void> {
  const number_answer = await ask_the_home_catalog({
    operation: "give_next_attempt_number_for_thing",
    thing_name,
  });
  if (!number_answer.ok) {
    throw new Error(`The catalog refused an attempt number: ${await number_answer.text()}`);
  }
  const { attempt_number_for_thing } = (await number_answer.json()) as {
    attempt_number_for_thing: number;
  };
  const record_answer = await ask_the_home_catalog({
    operation: "record_tier_1_attempt_metadata_from_starter",
    thing_name,
    attempt_number_for_thing,
    recording_key,
    started_at: "2026-12-22T00:00:00.000Z",
    how_started: "from the workbench",
  });
  if (!record_answer.ok) {
    throw new Error(`The catalog refused an attempt row: ${await record_answer.text()}`);
  }
}

/** The OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM binding (binding table :554), read from the gate env. */
function the_old_run_store(): DurableObjectNamespace {
  const old_run_store = (
    env as unknown as { OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM?: DurableObjectNamespace }
  ).OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM;
  if (!old_run_store) {
    throw new Error(
      "10.3-run-kept-in: the gate's workbench env has no OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM binding, so an old row's own store cannot be checked.",
    );
  }
  return old_run_store;
}

/** One real poll for one kept run, through the workbench program's own assemble job. */
async function poll_one_kept_run(
  poll_env: unknown,
  recording_key: string,
): Promise<PollTickResponseBody> {
  return the_poll_module.assemble_poll_tick_response_for_browser(poll_env as never, {
    poll_client_request_version: 1,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    laptop_time_zone_for_civil_day: "UTC",
    open_watch_tabs: [
      {
        which_watched_recording_tier: "tier_1",
        recording_key_for_tier_1: recording_key,
        display_line_number_after_which_to_read: 0,
        client_known_line_identities: [],
      },
    ],
  });
}

/** The marker each line of the tab's answer carries, so a line can be traced to its store. */
function the_store_markers_in(
  answer: PollTickResponseBody,
  recording_key: string,
): string[] {
  const lines = answer.per_tab_new_watch_lines[recording_key]?.new_dev_log_lines ?? [];
  return lines.map((line) => {
    const data = (line.data ?? line.payload ?? {}) as Record<string, unknown>;
    return String(data.store_marker ?? "");
  });
}

function the_box_count_of(answer: PollTickResponseBody): number {
  return answer.run_map_layout_slice?.layout.boxes.length ?? 0;
}

function assert_the_poll_words(
  answer: PollTickResponseBody,
  expected_words: string,
  when: string,
): void {
  const words = answer.reachability.reachability_message_for_page;
  if (words !== expected_words) {
    throw new Error(
      `${when}, the poll words must be exactly ${JSON.stringify(expected_words)}; got ${JSON.stringify(words ?? null)}.`,
    );
  }
}

/** A run-store namespace whose every read throws, as a store that cannot be reached. */
function a_run_store_that_cannot_be_reached(): DurableObjectNamespace {
  const stub_that_throws = {
    fetch: async (): Promise<Response> => {
      throw new Error("the run store cannot be reached in this row");
    },
  };
  return {
    idFromName: (name: string) => name,
    get: () => stub_that_throws,
  } as unknown as DurableObjectNamespace;
}

/** A service binding whose every call throws, as the log service down. */
function a_binding_that_cannot_be_reached(): { fetch: () => Promise<Response> } {
  return {
    fetch: async () => {
      throw new Error("this binding cannot be reached in this row");
    },
  };
}

/**
 * A real home-catalog Durable Object namespace whose poll singleton is a fresh catalog
 * object, holding only the attempt of the cached-answer scenario. The gate pool shares
 * storage across rows (`isolatedStorage: false`), so older rows' still-running attempts
 * would otherwise be read on the both-down poll and mark the run store unreachable on
 * their own, masking the reused cached answer. The real namespace and its real object
 * class still answer every call.
 */
function a_catalog_that_holds_only_the_cached_answer_scenario(): DurableObjectNamespace {
  const the_real_catalog = env.WORKBENCH_HOME_CATALOG;
  const fresh_singleton_name = `${HOME_CATALOG_SINGLETON}_for_the_cached_ended_attempt_row`;
  return {
    idFromName: (name: string) =>
      the_real_catalog.idFromName(
        name === HOME_CATALOG_SINGLETON ? fresh_singleton_name : name,
      ),
    get: (id: Parameters<typeof the_real_catalog.get>[0]) => the_real_catalog.get(id),
  } as unknown as DurableObjectNamespace;
}

describe("the run store a kept run is read from, and the words when one is down", () => {
  it("10.3-run-kept-in: each row reads its own store, and a marked row never falls back to the old one", async () => {
    const thing_name = "10.3-run-kept-in";
    const marked_key = "run-kept-in-marked";
    const old_key = "run-kept-in-old";

    const switch_the_attempt_row_fault = a_fault_switch_named(
      the_attempt_row_module,
      "switch_the_attempt_row_fault_for_one_gate_row",
      "10.3-run-kept-in",
    );
    await record_an_attempt_row(thing_name, marked_key);
    // The row without the mark: a run saved before the shared store (point E). Only the
    // product's own fault switch makes it, and it is switched off again in a finally.
    switch_the_attempt_row_fault("write_no_run_kept_in_mark");
    try {
      await record_an_attempt_row(thing_name, old_key);
    } finally {
      switch_the_attempt_row_fault("none");
    }

    const old_run_store = the_old_run_store();
    const shared_run_store = env.RUN_STORE;

    // The trap: a line in the old store under the marked row's own key. A marked row must
    // never read it, whether its shared store has answered or not.
    const trap_append = await append_a_delivery(
      old_run_store.get(old_run_store.idFromName(marked_key)),
      a_delivery(
        [a_line({ number: 1, moment: "function_went_in", call: "1", position: "0", data: { store_marker: "old trap" } })],
        { recording_key: marked_key },
      ),
    );
    if (!trap_append.ok) {
      throw new Error("Seeding the old store's trap line failed.");
    }
    const trap_read = await read_lines_after(old_run_store.get(old_run_store.idFromName(marked_key)), 0);
    if (!JSON.stringify(trap_read.lines).includes("old trap")) {
      throw new Error("Seeding the old store's trap line did not land, so the first-poll check would prove nothing.");
    }

    const the_first_poll_must_read_no_old_line = async (): Promise<void> => {
      const answer = await poll_one_kept_run(env, marked_key);
      const markers = the_store_markers_in(answer, marked_key);
      if (markers.length > 0) {
        throw new Error(
          `A marked row's first poll, before any line has arrived, must read no line from the old store; it read ${JSON.stringify(markers)}.`,
        );
      }
      const boxes = the_box_count_of(answer);
      if (boxes > 0) {
        throw new Error(
          `A marked row's first poll, before any line has arrived, must read no line from the old store; the map drew ${boxes} box(es).`,
        );
      }
    };
    await the_first_poll_must_read_no_old_line();

    const switch_the_run_store_choice_fault = a_fault_switch_named(
      the_run_store_choice_module,
      "switch_the_run_store_choice_fault_for_one_gate_row",
      "10.3-run-kept-in",
    );
    await the_broken_version_must_fail_by_its_own_words(
      switch_the_run_store_choice_fault,
      "read_the_old_store_when_the_shared_store_is_empty",
      the_first_poll_must_read_no_old_line,
      ["A marked row's first poll, before any line has arrived, must read no line from the old store"],
      "the marked row reading the old store because its shared store answered empty",
    );

    // Now each row's lines arrive in its own store.
    const shared_append = await append_a_delivery(
      shared_run_store.get(shared_run_store.idFromName(marked_key)),
      a_delivery(
        [a_line({ number: 1, moment: "function_went_in", call: "1", position: "0", data: { store_marker: "shared" } })],
        { recording_key: marked_key },
      ),
    );
    if (!shared_append.ok) {
      throw new Error("Seeding the shared run store's line failed.");
    }
    const old_append = await append_a_delivery(
      old_run_store.get(old_run_store.idFromName(old_key)),
      a_delivery(
        [a_line({ number: 1, moment: "function_went_in", call: "1", position: "0", data: { store_marker: "old" } })],
        { recording_key: old_key },
      ),
    );
    if (!old_append.ok) {
      throw new Error("Seeding the old run store's line failed.");
    }

    const each_answer_must_hold_only_its_own_stores_lines = async (): Promise<void> => {
      const marked_markers = the_store_markers_in(await poll_one_kept_run(env, marked_key), marked_key);
      if (!marked_markers.includes("shared") || marked_markers.includes("old trap")) {
        throw new Error(
          `The row marked "shared run store" must be read from the shared run store only; it read ${JSON.stringify(marked_markers)}.`,
        );
      }
      const old_markers = the_store_markers_in(await poll_one_kept_run(env, old_key), old_key);
      if (!old_markers.includes("old") || old_markers.includes("shared")) {
        throw new Error(
          `The row without the mark must be read from the old run store only; it read ${JSON.stringify(old_markers)}.`,
        );
      }
    };
    await each_answer_must_hold_only_its_own_stores_lines();
  });

  it("10.3-run-store-down: the poll names the run store alone when it is the only store down", async () => {
    await record_an_attempt_row("10.3-run-store-down", "run-store-down-row");
    const env_with_the_run_store_down = {
      ...env,
      RUN_STORE: a_run_store_that_cannot_be_reached(),
    };
    const the_poll_words_must_name_the_run_store_only = async (): Promise<void> => {
      const answer = await poll_one_kept_run(env_with_the_run_store_down, "run-store-down-row");
      assert_the_poll_words(answer, RUN_STORE_ONLY_DOWN_WORDS, "When only the run store is down");
    };
    await the_poll_words_must_name_the_run_store_only();
    const switch_the_poll_fault = a_fault_switch_named(
      the_poll_module,
      "switch_the_poll_fault_for_one_gate_row",
      "10.3-run-store-down",
    );
    await the_broken_version_must_fail_by_its_own_words(
      switch_the_poll_fault,
      "say_the_log_service_when_only_the_run_store_is_down",
      the_poll_words_must_name_the_run_store_only,
      ["When only the run store is down"],
      "the poll saying only the log service when only the run store is down",
    );
  });

  it("10.1-down: only the log service down says exactly the log service words with the run store reachable, and an unreachable workbench program says exactly the poll-failed words", async () => {
    /* (a) Only the log service is unreachable: in the pool only its binding is stubbed, and
       the run store is the real one. The live check cannot make this world: from piece 10.3
       (point E) one Worker owns both stores, so stopping a process takes both down. */
    await record_an_attempt_row("10.1-down", "log-service-down-row");
    const env_with_the_log_service_down = {
      ...env,
      DEV_LOG_SERVICE: a_binding_that_cannot_be_reached(),
    };
    const the_poll_words_must_name_the_log_service_only = async (): Promise<void> => {
      const answer = await poll_one_kept_run(env_with_the_log_service_down, "log-service-down-row");
      assert_the_poll_words(answer, LOG_SERVICE_ONLY_DOWN_WORDS, "When only the log service is down");
      if (answer.reachability.whether_run_store_binding_reachable !== true) {
        throw new Error(
          `When only the log service is down, the run store still answers, so whether_run_store_binding_reachable must stay true; got ${String(answer.reachability.whether_run_store_binding_reachable)}.`,
        );
      }
    };
    await the_poll_words_must_name_the_log_service_only();
    const switch_the_poll_fault = a_fault_switch_named(
      the_poll_module,
      "switch_the_poll_fault_for_one_gate_row",
      "10.1-down",
    );
    await the_broken_version_must_fail_by_its_own_words(
      switch_the_poll_fault,
      "say_both_when_only_the_log_service_is_down",
      the_poll_words_must_name_the_log_service_only,
      ["When only the log service is down"],
      "the poll saying both stores when only the log service is down",
    );

    /* (b) The page cannot reach the workbench program at all: the fetch throws, and the
       page's own poll-failure path has to say the locked words. */
    const fetch_the_workbench_program_that_cannot_be_reached = async (): Promise<Response> => {
      throw new Error("the workbench program cannot be reached in this row");
    };
    const the_page_words_must_say_the_workbench_program_cannot_be_reached = async (
      doc: MinimalDocument,
    ): Promise<void> => {
      await run_one_poll_tick_against_workbench_program(
        doc,
        fetch_the_workbench_program_that_cannot_be_reached,
      );
      const words = doc.getElementById("whiteboard-reachability")?.textContent ?? "";
      if (words !== WORKBENCH_PROGRAM_UNREACHABLE_WORDS) {
        throw new Error(
          `When the page cannot reach the workbench program, the page words must be exactly ${JSON.stringify(WORKBENCH_PROGRAM_UNREACHABLE_WORDS)}; got ${JSON.stringify(words)}.`,
        );
      }
    };
    const doc = create_minimal_whiteboard_document();
    await the_page_words_must_say_the_workbench_program_cannot_be_reached(doc);
    /* No fault switch exists for the page's poll-failure path, and the product's page module
       is not this row's to change, so the broken version is the other one the law names: an
       empty screen. With no reachability region the page's own `if (reach)` says nothing -
       exactly a screen that reads as "nothing ran". */
    const doc_with_no_reachability_region: MinimalDocument = {
      ...doc,
      getElementById: (id: string) =>
        id === "whiteboard-reachability" ? null : doc.getElementById(id),
    };
    let the_empty_screen_version_failed = false;
    try {
      await the_page_words_must_say_the_workbench_program_cannot_be_reached(
        doc_with_no_reachability_region,
      );
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "When the page cannot reach the workbench program",
      ]);
      the_empty_screen_version_failed = true;
    }
    if (!the_empty_screen_version_failed) {
      throw new Error(
        "The broken version, an empty screen that says nothing, passed, so the check proves nothing.",
      );
    }
  });

  it("10.3-both-down: the poll names both stores when both are down", async () => {
    let env_with_both_down: Record<string, unknown> | undefined;
    let answer_with_both_down: PollTickResponseBody | undefined;
    let answer_from_the_cached_ended_attempt_with_both_down:
      | PollTickResponseBody
      | undefined;

    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        await record_an_attempt_row("10.3-both-down", "both-down-row");
        env_with_both_down = {
          ...env,
          RUN_STORE: a_run_store_that_cannot_be_reached(),
          DEV_LOG_SERVICE: a_binding_that_cannot_be_reached(),
        };
        answer_with_both_down = await poll_one_kept_run(
          env_with_both_down,
          "both-down-row",
        );

        /* Second scenario: an ended attempt's whole-record answer was cached while the real
           run store answered, then both stores become unreachable for the same attempt and
           identity. The cached answer must not make the poll report the run store reachable. */
        const cached_answer_thing = "T24-a";
        const cached_answer_key = "both-down-cached-ended-row";
        const env_for_the_cached_answer_scenario = {
          ...env,
          WORKBENCH_HOME_CATALOG: a_catalog_that_holds_only_the_cached_answer_scenario(),
        } as unknown as GateEnvForStoryOnHomeRows;
        await record_an_attempt_row_with_env(env_for_the_cached_answer_scenario, {
          thing_name: cached_answer_thing,
          recording_key: cached_answer_key,
          started_at: "2026-12-22T00:00:00.000Z",
        });
        const cached_answer_seed = await append_lines_to_run_store(
          env_for_the_cached_answer_scenario,
          cached_answer_key,
          [
            a_line({
              number: 1,
              moment: "function_went_in",
              call: "1",
              position: "0",
              data: { store_marker: "cached ended attempt" },
            }),
            a_line({
              number: 2,
              moment: "run ended",
              call: "0",
              position: "0",
              data: { outcome: "finished" },
            }),
          ],
        );
        if (!cached_answer_seed.ok) {
          throw new Error(
            `10.3-both-down: seeding the cached-attempt scenario's run ended line failed (${cached_answer_seed.status}: ${await cached_answer_seed.text()}).`,
          );
        }
        await poll_the_run_tab(env_for_the_cached_answer_scenario, cached_answer_key);
        const catalog_row_after_the_tab_poll = await read_one_attempt_row(
          env_for_the_cached_answer_scenario,
          cached_answer_key,
        );
        if (catalog_row_after_the_tab_poll?.outcome !== "finished") {
          throw new Error(
            `10.3-both-down: after the run tab read the stored run ended line, the catalog attempt outcome must be finished so Home reads and caches the ended attempt's answer; it is ${JSON.stringify(catalog_row_after_the_tab_poll?.outcome ?? null)}.`,
          );
        }
        await poll_home(env_for_the_cached_answer_scenario, {
          calendar_day_key: "2026-12-22",
        });
        const env_with_both_stores_down_after_the_answer_was_cached = {
          ...env_for_the_cached_answer_scenario,
          RUN_STORE: a_run_store_that_cannot_be_reached(),
          DEV_LOG_SERVICE: a_binding_that_cannot_be_reached(),
        } as unknown as GateEnvForStoryOnHomeRows;
        answer_from_the_cached_ended_attempt_with_both_down = await poll_home(
          env_with_both_stores_down_after_the_answer_was_cached,
          { calendar_day_key: "2026-12-22" },
        );
      },
      expect_the_row: async () => {
        assert_the_poll_words(
          answer_with_both_down!,
          BOTH_DOWN_WORDS,
          "When both stores are down",
        );
        const the_poll_words_must_name_both = async (): Promise<void> => {
          const answer = await poll_one_kept_run(
            env_with_both_down!,
            "both-down-row",
          );
          assert_the_poll_words(answer, BOTH_DOWN_WORDS, "When both stores are down");
        };
        const switch_the_poll_fault = a_fault_switch_named(
          the_poll_module,
          "switch_the_poll_fault_for_one_gate_row",
          "10.3-both-down",
        );
        await the_broken_version_must_fail_by_its_own_words(
          switch_the_poll_fault,
          "say_the_log_service_when_only_the_run_store_is_down",
          the_poll_words_must_name_both,
          ["When both stores are down"],
          "the poll collapsing both stores' outage into one sentence",
        );

        const answer = answer_from_the_cached_ended_attempt_with_both_down!;
        const run_store_reachable = answer.reachability.whether_run_store_binding_reachable;
        const dev_log_service_reachable =
          answer.reachability.whether_dev_log_service_binding_reachable;
        const reachability_words = answer.reachability.reachability_message_for_page;
        if (run_store_reachable !== false || dev_log_service_reachable !== false) {
          throw new Error(
            `When the ended attempt answer is reused from cache and the run store is unreachable, the poll must report whether_run_store_binding_reachable false and whether_dev_log_service_binding_reachable false; it reports run store ${String(run_store_reachable)}, log service ${String(dev_log_service_reachable)} and reachability_message_for_page ${JSON.stringify(reachability_words ?? null)}.`,
          );
        }
        assert_the_poll_words(
          answer,
          BOTH_DOWN_WORDS,
          "When the ended attempt answer is reused from cache and the run store is unreachable",
        );
      },
    });
  });
});
