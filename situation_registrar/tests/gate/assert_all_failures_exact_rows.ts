import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { accept_situation_write } from "../../accept_situation_write";
import {
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";
import {
  create_business_register_door_calling_a_durable_object,
  type BusinessRegisterDoor,
} from "../../save_path_freshness/business_register_door";
import {
  create_person_file_door_calling_a_durable_object,
  type PersonFileDoor,
} from "../../save_path_freshness/person_file_door";
import {
  HEARER_MEMORY_AND_KNOWLEDGE,
  partner_mark_is_present,
} from "../../situation_save/change_kind_hearer_map";
import { run_situation_save } from "../../situation_save/run_situation_save";
import { write_version_into_person_file } from "../../save_path_freshness/write_version_into_person_file";
import { look_up_the_person_for_an_address } from "../../address_entry_store/address_entry_store_sqlite";
import { run_write_checks, type RunWriteChecksOptions } from "../../write_checks/run_write_checks";
import {
  create_situation_store_object,
  create_situation_write_request,
  create_situation_version_row,
  create_refused_write_result,
  reason_kind_is_from_locked_set,
  type StoreSqlExecutor,
  type SituationVersionRow,
} from "../../shapes/shapes_door";
import {
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
  type TheSituationStoreDoor,
} from "../../situation_store/situation_store_sqlite";
import {
  create_the_business_register_store_tables,
  ensure_the_business_register_store_belongs_to,
  read_created_rows_in_register,
  write_a_number_row_for_this_situation,
} from "../../business_register_store/business_register_store_sqlite";
import {
  create_the_person_file_store_tables,
  ensure_the_person_file_store_belongs_to,
  read_the_person_file,
} from "../../person_file_store/person_file_store_sqlite";
import { look_at_another_situation } from "../../situation_store/look_at_another_situation";
import {
  THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
  read_the_private_door_settings_from_the_request_header,
} from "../../the_private_doors_settings";
import {
  check_the_object_name_and_the_private_door_settings,
} from "../../situation_durable_object";
import {
  find_test_switches_in_product_sources,
  run_the_no_test_switch_search,
} from "../../scripts/run_the_no_test_switch_search";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";
import {
  create_in_memory_business_register_door,
  create_in_memory_person_file_door,
  create_in_memory_situation_store_for_save,
  create_in_memory_situation_tip_store,
  type InMemoryBusinessRegisterDoor,
} from "./fixture_situation_store_with_test_controls";
import { the_register_writers_of } from "./the_register_writers_a_test_save_passes";
import { prove_every_row_catches_its_fault } from "./fault_run_runner";

const COMPONENT_ROOT = join(import.meta.dirname, "../..");

function fail(message: string): never {
  throw new Error(message);
}

function is_plain_object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

type OneBrokenVersion = {
  what_is_broken: string;
  expected_fail_words: readonly string[];
  run_with_the_broken_version: () => Promise<void>;
};

async function prove_this_row(input: {
  row_id: string;
  row_story: string;
  run_on_the_real_product: () => Promise<void>;
  broken_versions: OneBrokenVersion[];
}): Promise<void> {
  await prove_every_row_catches_its_fault([
    {
      row_id: input.row_id,
      row_story: input.row_story,
      run_on_the_real_product: input.run_on_the_real_product,
      fault_runs: input.broken_versions.map((broken) => ({
        fault_story: broken.what_is_broken,
        expected_fail_words: broken.expected_fail_words,
        run_with_the_fault_injected: broken.run_with_the_broken_version,
      })),
    },
  ]);
}

function node_sqlite_executor(database: DatabaseSync): StoreSqlExecutor {
  return {
    run(statement, ...values) {
      database.prepare(statement).run(...values);
    },
    read_all(statement, ...values) {
      return database.prepare(statement).all(...values) as never;
    },
    read_one(statement, ...values) {
      const rows = database.prepare(statement).all(...values);
      return (rows[0] ?? undefined) as never;
    },
    with_one_transaction(work) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const answer = work();
        database.exec("COMMIT");
        return answer;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function durable_storage_over(executor: StoreSqlExecutor): never {
  return {
    sql: {
      exec(statement: string, ...values: (string | number | null)[]) {
        if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)) {
          const rows = executor.read_all(statement, ...values);
          return { toArray: () => rows };
        }
        executor.run(statement, ...values);
        return { toArray: () => [] };
      },
    },
    transactionSync<T>(work: () => T): T {
      return executor.with_one_transaction(work);
    },
  } as never;
}

function durable_state_named(object_name: string, executor: StoreSqlExecutor): never {
  return {
    id: { name: object_name },
    storage: durable_storage_over(executor),
  } as never;
}

function situation_headers(
  shop = "bloom",
  author = "conversation_manager",
): Headers {
  const headers = new Headers({ "content-type": "application/json" });
  headers.set(
    THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
    JSON.stringify({ TEND_SHOP: shop, TEND_AUTHOR: author }),
  );
  return headers;
}

async function read_json(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (text.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return is_plain_object(parsed) ? parsed : { raw: parsed };
  } catch {
    return { raw_text: text };
  }
}

// ---------------------------------------------------------------------------
// Test 1: EX-R36 — not JSON and null body refuse with R36, HTTP 200
// ---------------------------------------------------------------------------

async function assert_bad_body_envelope(response: Response): Promise<void> {
  if (response.status !== 200) {
    fail(
      `A not-JSON or null body must return HTTP 200 with the write envelope, never HTTP 500; got HTTP ${response.status}.`,
    );
  }
  const body = await read_json(response);
  const result = body.result;
  if (!is_plain_object(result)) {
    fail(
      `A not-JSON or null body must return the normal write envelope with result; got ${JSON.stringify(body)}.`,
    );
  }
  if (
    result.ok !== false ||
    result.outcome !== "refused" ||
    result.reason_kind !== "shape_wrong" ||
    result.rule_id !== "R36"
  ) {
    fail(
      `A not-JSON or null body must refuse shape_wrong with rule R36; got ${JSON.stringify(result)}.`,
    );
  }
  if (result.detail !== "The request body is not JSON or is null.") {
    fail(
      `A not-JSON or null body refusal must carry its exact detail; got ${JSON.stringify(result.detail)}.`,
    );
  }
  if (
    !Array.isArray(body.outer_chain_steps) ||
    body.outer_chain_steps.length !== 0 ||
    !Array.isArray(body.pending_acting_hearers_after_write) ||
    body.pending_acting_hearers_after_write.length !== 0 ||
    !Array.isArray(body.pending_freshness_hearers_after_write) ||
    body.pending_freshness_hearers_after_write.length !== 0 ||
    body.delivery_retry_alarm_armed !== false ||
    body.tip_newest_version !== null
  ) {
    fail(
      `A bad body envelope must carry empty steps/pending lists, delivery_retry_alarm_armed false and tip_newest_version null; got ${JSON.stringify(body)}.`,
    );
  }
}

async function post_accept_write(
  object: SituationStoreDurableObject,
  situation_id: string,
  raw_body: string,
): Promise<Response> {
  return object.fetch(
    new Request(
      `https://situation-store/accept_write?situation_id=${encodeURIComponent(situation_id)}`,
      {
        method: "POST",
        headers: situation_headers(),
        body: raw_body,
      },
    ),
  );
}

async function run_the_bad_body_row(): Promise<void> {
  const database = new DatabaseSync(":memory:");
  try {
    const executor = node_sqlite_executor(database);
    const object = new SituationStoreDurableObject(
      durable_state_named("bloom:S-r36", executor),
      {} as never,
    );
    const not_json = await post_accept_write(object, "S-r36", "{not json");
    await assert_bad_body_envelope(not_json);
    const null_body = await post_accept_write(object, "S-r36", "null");
    await assert_bad_body_envelope(null_body);
    const count = executor.read_one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM version_rows",
    );
    if ((count?.n ?? 0) !== 0) {
      fail("A bad body must save no version row.");
    }
  } finally {
    database.close();
  }
}

export async function assert_bad_json_and_null_body_return_r36_not_http_500(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R36",
    row_story: "a not-JSON body and a null body return the write envelope with shape_wrong R36, never HTTP 500",
    run_on_the_real_product: run_the_bad_body_row,
    broken_versions: [
      {
        what_is_broken: "today the route fails with HTTP 500 on a broken body",
        expected_fail_words: ["never HTTP 500"],
        run_with_the_broken_version: async () => {
          await assert_bad_body_envelope(
            new Response("Internal Server Error", { status: 500 }),
          );
        },
      },
      {
        what_is_broken: "a bare refusal at HTTP 400 instead of the normal write envelope",
        expected_fail_words: ["must return HTTP 200 with the write envelope"],
        run_with_the_broken_version: async () => {
          await assert_bad_body_envelope(
            Response.json(
              {
                ok: false,
                outcome: "refused",
                reason_kind: "shape_wrong",
                rule_id: "R36",
                detail: "The request body is not JSON or is null.",
              },
              { status: 400 },
            ),
          );
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 2: EX-R86 — every refusal site returns its exact reason_kind and rule id
// ---------------------------------------------------------------------------

type RefusalCase = {
  site: string;
  reason_kind: string;
  rule_id: string;
  run: () => Promise<unknown>;
};

function write_checks_options(
  overrides: Partial<RunWriteChecksOptions> = {},
): RunWriteChecksOptions {
  return {
    tip_store: create_in_memory_situation_tip_store(),
    ...overrides,
  };
}

function tip_at(version: number, extra: Record<string, unknown> = {}) {
  return create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: version,
        where_the_work_stands: "running",
        belongs_to_person_id: "person-meera",
        idempotency_keys_recent: {},
        ...extra,
      },
    },
  });
}

function the_refusal_cases(): RefusalCase[] {
  const base = () => build_fixture_situation_write_body();
  return [
    {
      site: "route: body not JSON, null or not an object",
      reason_kind: "shape_wrong",
      rule_id: "R36",
      run: async () => {
        const database = new DatabaseSync(":memory:");
        try {
          const object = new SituationStoreDurableObject(
            durable_state_named("bloom:S-r36", node_sqlite_executor(database)),
            {} as never,
          );
          const response = await object.fetch(
            new Request(
              "https://situation-store/accept_write?situation_id=S-r36",
              {
                method: "POST",
                headers: situation_headers(),
                body: "not json",
              },
            ),
          );
          const body = await read_json(response);
          return body.result;
        } finally {
          database.close();
        }
      },
    },
    {
      site: "write body shape (unknown field)",
      reason_kind: "shape_wrong",
      rule_id: "R81",
      run: async () =>
        run_write_checks(
          { ...base(), unexpected_extra: "x" },
          write_checks_options(),
        ),
    },
    {
      site: "write body shape (causer_person_id carried)",
      reason_kind: "shape_wrong",
      rule_id: "R81",
      run: async () =>
        run_write_checks(
          { ...base(), causer_person_id: "person-meera" },
          write_checks_options(),
        ),
    },
    {
      site: "the team rule (first version with neither team nor person)",
      reason_kind: "shape_wrong",
      rule_id: "R5",
      run: async () => {
        const body = base();
        delete body.belongs_to_person_id;
        delete body.team;
        return run_write_checks(body, write_checks_options());
      },
    },
    {
      site: "the team rule (team on a later version)",
      reason_kind: "shape_wrong",
      rule_id: "R5",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            team: "Bloom support",
            idempotency_key: "idem-team-later",
          },
          write_checks_options({ tip_store: tip_at(1) }),
        ),
    },
    {
      site: "shape_version not accepted and not newer",
      reason_kind: "shape_wrong",
      rule_id: "R82",
      run: async () =>
        run_write_checks({ ...base(), shape_version: 1 }, write_checks_options()),
    },
    {
      site: "shape_version newer than code knows",
      reason_kind: "unknown_shape_version",
      rule_id: "R82",
      run: async () =>
        run_write_checks({ ...base(), shape_version: 4 }, write_checks_options()),
    },
    {
      site: "body written_by differs from the private door settings author",
      reason_kind: "author_not_allowed",
      rule_id: "R34",
      run: async () =>
        run_write_checks(base(), {
          ...write_checks_options(),
          author_from_settings: "situation_worker",
        }),
    },
    {
      site: "author × change_kind (worker completed)",
      reason_kind: "author_not_allowed",
      rule_id: "R45",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            written_by: "situation_worker",
            change_kind: "completed",
            partners: { outcome: "done" },
          },
          {
            ...write_checks_options({ tip_store: tip_at(1) }),
            author_from_settings: "situation_worker",
          },
        ),
    },
    {
      site: "version 1 written by an author other than the conversation manager",
      reason_kind: "author_not_allowed",
      rule_id: "R51",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            written_by: "situation_worker",
            change_kind: "plan",
          },
          {
            ...write_checks_options(),
            author_from_settings: "situation_worker",
          },
        ),
    },
    {
      site: "required partner missing or malformed",
      reason_kind: "parts_missing",
      rule_id: "R46",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            change_kind: "completed",
            idempotency_key: "idem-part-missing",
          },
          write_checks_options({ tip_store: tip_at(1) }),
        ),
    },
    {
      site: "opened-for write with no reason",
      reason_kind: "parts_missing",
      rule_id: "R46",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              opened_for_situation_id: "s-other",
              opened_for_request_id: "r-1",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "malformed wait add",
      reason_kind: "parts_missing",
      rule_id: "R50",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            change_kind: "waits",
            partners: {
              wait_add_set: [{ wait_id: "W-malformed", what_it_waits_on: "x" }],
            },
          },
          write_checks_options({ tip_store: tip_at(1) }),
        ),
    },
    {
      site: "state move, version 1 state included",
      reason_kind: "state_move_not_allowed",
      rule_id: "R47",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 0,
            change_kind: "completed",
            partners: { outcome: "done" },
            where_the_work_stands_after: "completed",
          },
          write_checks_options(),
        ),
    },
    {
      site: "base older than tip",
      reason_kind: "built_on_old_version",
      rule_id: "R48",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 5,
            idempotency_key: "idem-old-base",
          },
          write_checks_options({ tip_store: tip_at(6) }),
        ),
    },
    {
      site: "built-on does not exist",
      reason_kind: "base_version_missing",
      rule_id: "R48",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 99,
            idempotency_key: "idem-missing-base",
          },
          write_checks_options({ tip_store: tip_at(6) }),
        ),
    },
    {
      site: "same key with different content",
      reason_kind: "idempotency_key_reused_with_different_content",
      rule_id: "R44",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 6,
            idempotency_key: "K",
          },
          write_checks_options({
            tip_store: tip_at(6, {
              idempotency_keys_recent: { K: 6 },
              content_of_recent_keys: { K: "a different saved content" },
            }),
          }),
        ),
    },
    {
      site: "cancel of an unknown wait",
      reason_kind: "wait_unknown",
      rule_id: "R50",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            change_kind: "waits",
            partners: { wait_cancel_set: ["W-missing"] },
          },
          write_checks_options({ tip_store: tip_at(1) }),
        ),
    },
    {
      site: "add with an existing wait id",
      reason_kind: "wait_id_reused",
      rule_id: "R50",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            change_kind: "waits",
            partners: {
              wait_add_set: [
                {
                  wait_id: "W1",
                  what_it_waits_on: "outside",
                  what_ends_it: "done",
                },
              ],
            },
          },
          write_checks_options({
            tip_store: tip_at(1),
            parts_reads: {
              situation_is_listed_in_the_register: () => true,
              open_wait_ids_for_this_situation: () => ["W1"],
            },
          }),
        ),
    },
    {
      site: "belongs_to_person_id differs",
      reason_kind: "person_mismatch",
      rule_id: "R52",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            belongs_to_person_id: "person-kabir",
            idempotency_key: "idem-person-mismatch",
          },
          write_checks_options({ tip_store: tip_at(1) }),
        ),
    },
    {
      site: "object name vs message id",
      reason_kind: "object_name_is_not_this_shops",
      rule_id: "R35",
      run: async () =>
        check_the_object_name_and_the_private_door_settings({
          object_name: "bloom:S-42",
          request: new Request("https://bloom/accept_write", {
            headers: situation_headers(),
          }),
          situation_id_in_the_message: "S-99",
        }),
    },
    {
      site: "message id wrong shape",
      reason_kind: "id_shape_wrong",
      rule_id: "R35",
      run: async () =>
        check_the_object_name_and_the_private_door_settings({
          object_name: "bloom:S-42",
          request: new Request("https://bloom/accept_write", {
            headers: situation_headers(),
          }),
          situation_id_in_the_message: "bloom:S-42",
        }),
    },
    {
      site: "create door given a raw name or constructor",
      reason_kind: "id_shape_wrong",
      rule_id: "R30",
      run: async () =>
        create_situation_store_object({ shop: "", situation_id: "S-1" }),
    },
    {
      site: "opened-for request id of another shape",
      reason_kind: "id_shape_wrong",
      rule_id: "R19",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              opened_for_reason: "central",
              opened_for_situation_id: "s-61",
              opened_for_request_id: "not a valid request id!",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "asking situation not in this shop's register",
      reason_kind: "opened_for_situation_unknown",
      rule_id: "R46",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              opened_for_reason: "central",
              opened_for_situation_id: "s-99",
              opened_for_request_id: "r-1",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "opened-for names itself",
      reason_kind: "opened_for_itself",
      rule_id: "R46",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              opened_for_reason: "central",
              opened_for_situation_id: "S-meera-1",
              opened_for_request_id: "r-1",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "later version carrying another opened-for",
      reason_kind: "opened_for_mismatch",
      rule_id: "R46",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            built_on_version: 1,
            idempotency_key: "idem-opened-mismatch",
            partners: {
              opened_for_reason: "central",
              opened_for_situation_id: "s-62",
              opened_for_request_id: "r-2",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options({
            tip_store: tip_at(1),
            parts_reads: {
              situation_is_listed_in_the_register: () => true,
              open_wait_ids_for_this_situation: () => [],
              stored_opened_for: () => ({
                opened_for_reason: "central",
                opened_for_situation_id: "s-61",
                opened_for_request_id: "r-1",
                opened_for_question: "q",
                opened_for_deadline: "d",
              }),
            },
          }),
        ),
    },
    {
      site: "send over budget",
      reason_kind: "send_budget_spent",
      rule_id: "R16",
      run: async () => {
        const database = new DatabaseSync(":memory:");
        try {
          const executor = node_sqlite_executor(database);
          create_the_situation_store_tables(executor);
          ensure_the_situation_store_belongs_to(executor, {
            shop: "bloom",
            situation_id: "s-61",
          });
          const store = create_the_situation_store_door(executor);
          let last: unknown;
          for (let n = 1; n <= 4; n += 1) {
            last = store.count_a_send_against_the_budget({
              receiving_situation_id: "s-61",
              sending_situation_id: "s-50",
              sent_at: "2026-12-24T09:00:00.000Z",
            });
          }
          return last;
        } finally {
          database.close();
        }
      },
    },
    {
      site: "number entry with no source",
      reason_kind: "number_source_missing",
      rule_id: "R12",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            numbers_first_recorded: [{ number_kind: "order", number: "8830" }],
          },
          write_checks_options(),
        ),
    },
    {
      site: "link row with an unknown reason",
      reason_kind: "link_reason_unknown",
      rule_id: "R9",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              link_rows: [{ other_situation_id: "s-61", reason: "friend of a friend" }],
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "opened-for write with an unknown reason",
      reason_kind: "link_reason_unknown",
      rule_id: "R9",
      run: async () =>
        run_write_checks(
          {
            ...base(),
            partners: {
              opened_for_reason: "friend of a friend",
              opened_for_situation_id: "s-61",
              opened_for_request_id: "r-1",
              opened_for_question: "q",
              opened_for_deadline: "d",
            },
          },
          write_checks_options(),
        ),
    },
    {
      site: "look when no look condition holds",
      reason_kind: "look_not_allowed",
      rule_id: "R13",
      run: async () =>
        look_at_another_situation({
          asking: {
            situation_id: "s-50",
            belongs_to_person_id: "person-meera",
            numbers_tied_to_this_person: [],
            opened_for_situation_ids: [],
          },
          other: {
            situation_id: "s-61",
            belongs_to_person_id: "person-kabir",
            numbers: [],
            status: "running",
            change_kind: "arrival_needs_work",
            waits: [],
            current_understanding: "",
          },
        }),
    },
    {
      site: "stop-switch throw: a third switch name",
      reason_kind: "shape_wrong",
      rule_id: "R91",
      run: async () =>
        create_in_memory_business_register_door().throw_stop_switch({
          settings: {
            shop: "bloom",
            person_id: "person-owner",
            role: "owner",
          },
          switch_name: "stop_saving_per_folder",
          scope: "one_business",
          turned_on: true,
          thrown_at: "2026-12-24T09:00:00.000Z",
        }),
    },
    {
      site: "stop-switch throw: a wrong role",
      reason_kind: "author_not_allowed",
      rule_id: "R92",
      run: async () =>
        create_in_memory_business_register_door().throw_stop_switch({
          settings: {
            shop: "bloom",
            person_id: "person-owner",
            role: "owner",
          },
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
          thrown_at: "2026-12-24T09:00:00.000Z",
        }),
    },
    {
      site: "stop-switch throw: a missing second person",
      reason_kind: "parts_missing",
      rule_id: "R92",
      run: async () =>
        create_in_memory_business_register_door().throw_stop_switch({
          settings: {
            shop: "bloom",
            person_id: "person-product-a",
            role: "product_team",
          },
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
          thrown_at: "2026-12-24T09:00:00.000Z",
        }),
    },
    {
      site: "stop-switch throw: the same second person",
      reason_kind: "parts_missing",
      rule_id: "R92",
      run: async () =>
        create_in_memory_business_register_door().throw_stop_switch({
          settings: {
            shop: "bloom",
            person_id: "person-product-a",
            role: "product_team",
            second_person_id: "person-product-a",
          },
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
          thrown_at: "2026-12-24T09:00:00.000Z",
        }),
    },
    {
      site: "address lookup down",
      reason_kind: "store_unavailable",
      rule_id: "R39",
      run: async () => {
        const database = new DatabaseSync(":memory:");
        try {
          return look_up_the_person_for_an_address(
            node_sqlite_executor(database),
          );
        } finally {
          database.close();
        }
      },
    },
    {
      site: "told-before-send person-file door down",
      reason_kind: "store_unavailable",
      rule_id: "R67",
      run: async () =>
        write_version_into_person_file({
          person_id: "person-meera",
          situation_id: "S-told-1",
          version_number: 9,
          person_file: {
            async write_taken_in_situation_version() {
              return { ok: false, reason: "person_file_write_failed" };
            },
            async version_held_for_situation() {
              return undefined;
            },
          },
        }),
    },
    {
      site: "stop-saving switch on at the entry",
      reason_kind: "stopped",
      rule_id: "R93",
      run: async () => {
        const register = create_in_memory_business_register_door();
        const thrown = await register.throw_stop_switch({
          settings: {
            shop: "bloom",
            person_id: "person-owner",
            role: "owner",
          },
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
          thrown_at: "2026-12-24T09:00:00.000Z",
        });
        if (!thrown.ok) fail("The stop switch throw must land.");
        return accept_situation_write(base(), {
          ...the_register_writers_of(register),
          clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
          tip_store: create_in_memory_situation_store_for_save(),
          situation_store: create_in_memory_situation_store_for_save(),
          person_file: create_in_memory_person_file_door(),
          register,
          author_from_settings: "conversation_manager",
        });
      },
    },
    {
      site: "settings header missing or incomplete at the object",
      reason_kind: "private_door_settings_missing",
      rule_id: "R103",
      run: async () =>
        read_the_private_door_settings_from_the_request_header(
          new Request("https://bloom/accept_write"),
        ),
    },
    {
      site: "tip read fault inside write_checks",
      reason_kind: "store_unavailable",
      rule_id: "R37",
      run: async () =>
        run_write_checks(
          base(),
          write_checks_options({
            tip_store: create_in_memory_situation_tip_store({ unavailable: true }),
          }),
        ),
    },
    {
      site: "save transaction fault (begin)",
      reason_kind: "store_unavailable",
      rule_id: "R53",
      run: async () => {
        const store = create_in_memory_situation_store_for_save();
        store.mark_unavailable();
        const checked = create_situation_write_request(base());
        if (!checked.ok) fail("The fixture write must pass the shape door.");
        return run_situation_save(checked.write, {
          clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
          situation_store: store,
        });
      },
    },
    {
      site: "stop-switch read fault at the save entry",
      reason_kind: "store_unavailable",
      rule_id: "R93",
      run: async () => {
        const real = create_in_memory_business_register_door();
        const register: InMemoryBusinessRegisterDoor = {
          ...real,
          async read_stop_switches() {
            return { ok: false, reason: "cannot_read" };
          },
        };
        return accept_situation_write(base(), {
          ...the_register_writers_of(register),
          clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
          tip_store: create_in_memory_situation_store_for_save(),
          situation_store: create_in_memory_situation_store_for_save(),
          person_file: create_in_memory_person_file_door(),
          register,
          author_from_settings: "conversation_manager",
        });
      },
    },
  ];
}

function assert_refusal_matches_the_table(
  site: string,
  result: unknown,
  expected_reason_kind: string,
  expected_rule_id: string,
): void {
  if (!is_plain_object(result)) {
    fail(`The refusal for ${site} must be a return-value object; got ${JSON.stringify(result)}.`);
  }
  if (result.ok !== false) {
    fail(`The refusal for ${site} must have ok false; got ${JSON.stringify(result)}.`);
  }
  if (result.outcome !== "refused" && result.outcome !== "fault") {
    fail(`The refusal for ${site} must name outcome refused or fault; got ${JSON.stringify(result)}.`);
  }
  if (!reason_kind_is_from_locked_set(result.reason_kind)) {
    fail(`The refusal for ${site} must have a reason_kind from the locked set; got ${JSON.stringify(result.reason_kind)}.`);
  }
  if (result.reason_kind !== expected_reason_kind) {
    fail(`The refusal for ${site} must have reason_kind ${expected_reason_kind}; got ${JSON.stringify(result.reason_kind)}.`);
  }
  if (typeof result.rule_id !== "string" || result.rule_id.length === 0) {
    fail(`The refusal for ${site} must carry its rule_id; got ${JSON.stringify(result.rule_id)}.`);
  }
  if (result.rule_id !== expected_rule_id) {
    fail(`The refusal for ${site} must carry rule ${expected_rule_id}; got ${String(result.rule_id)}.`);
  }
}

async function run_the_every_refusal_site_row(): Promise<void> {
  for (const entry of the_refusal_cases()) {
    const result = await entry.run();
    assert_refusal_matches_the_table(
      entry.site,
      result,
      entry.reason_kind,
      entry.rule_id,
    );
  }
}

export async function assert_every_refusal_site_returns_its_exact_reason_kind_and_rule_id(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R86",
    row_story: "every refusal site returns its exact reason_kind and rule id from the Spec table",
    run_on_the_real_product: run_the_every_refusal_site_row,
    broken_versions: [
      {
        what_is_broken: "an old refusal with no rule id",
        expected_fail_words: ["must carry its rule_id"],
        run_with_the_broken_version: async () => {
          assert_refusal_matches_the_table(
            "base older than tip",
            {
              ok: false,
              outcome: "refused",
              reason_kind: "built_on_old_version",
            },
            "built_on_old_version",
            "R48",
          );
        },
      },
      {
        what_is_broken: "a refusal carrying another site's rule id (stopped carrying R91)",
        expected_fail_words: ["must carry rule R93"],
        run_with_the_broken_version: async () => {
          assert_refusal_matches_the_table(
            "stop-saving switch on at the entry",
            create_refused_write_result("stopped", "R91", "wrong site rule id"),
            "stopped",
            "R93",
          );
        },
      },
      {
        what_is_broken: "a refusal returning store_unavailable with no rule id",
        expected_fail_words: ["must carry its rule_id"],
        run_with_the_broken_version: async () => {
          assert_refusal_matches_the_table(
            "tip read fault inside write_checks",
            { ok: false, outcome: "fault", reason_kind: "store_unavailable" },
            "store_unavailable",
            "R37",
          );
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 3: EX-R96 — no test switch in product code
// ---------------------------------------------------------------------------

function old_situation_store_hooks_source(): string {
  return [
    "export type OldHooks = {",
    "  seed_version_row: (row: unknown) => void;",
    "  seed_wait_row: (row: unknown) => void;",
    "  set_tip: (situation_id: string, tip: unknown) => void;",
    "  fail_next_pending_notice_insert: () => void;",
    "  person_file_write_count: () => number;",
    "  notice_deliver_count: () => number;",
    "  record_notice_deliver_attempt: () => void;",
    "  ai_invoke_count: () => number;",
    "  situation_save_call_count: () => number;",
    "  saved_version_count: () => number;",
    "};",
  ].join("\n");
}

async function run_the_no_test_switch_row(): Promise<void> {
  const searched = run_the_no_test_switch_search(COMPONENT_ROOT);
  if (searched < 30) {
    fail(`The product search must cover product modules; it searched only ${searched} files.`);
  }
  const findings = find_test_switches_in_product_sources(COMPONENT_ROOT);
  if (findings.length !== 0) {
    fail(`Product code must hold no test switch; found ${JSON.stringify(findings)}.`);
  }
  const productStore = join(COMPONENT_ROOT, "situation_store/situation_store_for_save.ts");
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(productStore, "utf8");
  if (/seed_version_row|set_tip|fail_next_pending_notice_insert|person_file_write_count/.test(source)) {
    fail("situation_store_for_save.ts must hold no test hook.");
  }
}

export async function assert_no_test_switch_remains_in_product_code(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R96",
    row_story: "product code holds no test switch; test-only behaviour lives in test code",
    run_on_the_real_product: run_the_no_test_switch_row,
    broken_versions: [
      {
        what_is_broken:
          "the old situation_store_for_save.ts with seed, set_tip, fail-next and fixed counters in product code",
        expected_fail_words: ["Product code holds", "seed_version_row", "set_tip"],
        run_with_the_broken_version: async () => {
          const root = mkdtempSync(join(tmpdir(), "registrar-65-r96-"));
          try {
            mkdirSync(join(root, "situation_store"), { recursive: true });
            writeFileSync(
              join(root, "situation_store", "situation_store_for_save.ts"),
              old_situation_store_hooks_source(),
            );
            run_the_no_test_switch_search(root);
          } finally {
            rmSync(root, { recursive: true, force: true });
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 4: EX-R22 — half-save never; rollback clears staged pending rows
// ---------------------------------------------------------------------------

async function run_the_half_save_row(
  make_store: () => {
    store: ReturnType<typeof create_in_memory_situation_store_for_save>;
    staged_count: () => number;
  },
): Promise<void> {
  const { store, staged_count } = make_store();
  store.fail_next_pending_notice_insert();
  const checked = create_situation_write_request(
    build_fixture_situation_write_body({
      situation_id: "S-half",
      idempotency_key: "idem-half-save",
      partners: {
        wait_add_set: [
          {
            wait_id: "W-half",
            what_it_waits_on: "outside",
            what_ends_it: "done",
          },
        ],
      },
    }),
  );
  if (!checked.ok) {
    fail("The half-save fixture write must pass the shape door.");
  }
  const before_tip = store.read_tip_snapshot_for_situation("S-half");
  if (!before_tip.ok || before_tip.tip.newest_version !== 0) {
    fail("The half-save fixture store must start with no saved version.");
  }
  const result = run_situation_save(checked.write, {
    clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
    situation_store: store,
  });
  if (result.ok) {
    fail("A pending-notice insert failure must not commit a half-save.");
  }
  const tip_after = store.read_tip_snapshot_for_situation("S-half");
  if (!tip_after.ok || tip_after.tip.newest_version !== 0) {
    fail("After a failed pending insert, the tip must stay unchanged at version 0.");
  }
  if (store.read_version_row("S-half", 1) !== undefined) {
    fail("After a failed pending insert, no version row may exist.");
  }
  if (store.list_wait_rows("S-half").length !== 0) {
    fail("After a failed pending insert, no wait row may exist.");
  }
  if (store.list_pending_notice_rows("S-half").length !== 0) {
    fail("After a failed pending insert, no pending notice row may exist.");
  }
  if (staged_count() !== 0) {
    fail(
      `After the fault the staged pending rows must be 0 to prove rollback cleared them; it is ${staged_count()}.`,
    );
  }
}

export async function assert_a_failed_pending_insert_never_leaves_a_half_save(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R22",
    row_story: "a pending-row insert failure rolls back everything and clears staged pending rows",
    run_on_the_real_product: async () => {
      await run_the_half_save_row(() => {
        const real = create_in_memory_situation_store_for_save();
        let last: ReturnType<typeof real.begin_situation_save_transaction> | undefined;
        const store = {
          ...real,
          begin_situation_save_transaction(situation_id: string) {
            last = real.begin_situation_save_transaction(situation_id);
            return last;
          },
        } as ReturnType<typeof create_in_memory_situation_store_for_save>;
        return {
          store,
          staged_count: () => last?.read_staged_pending_count() ?? 0,
        };
      });
    },
    broken_versions: [
      {
        what_is_broken:
          "a rollback that does not clear the staged pending rows (staged pending count after the fault is not 0)",
        expected_fail_words: ["staged pending rows must be 0"],
        run_with_the_broken_version: async () => {
          await run_the_half_save_row(() => {
            const real = create_in_memory_situation_store_for_save();
            let last: ReturnType<typeof real.begin_situation_save_transaction> | undefined;
            const store = {
              ...real,
              begin_situation_save_transaction(situation_id: string) {
                const tx = real.begin_situation_save_transaction(situation_id);
                const broken = {
                  ...tx,
                  rollback() {
                    // Broken version: leaves the staged rows behind.
                  },
                };
                last = broken;
                return broken;
              },
            } as ReturnType<typeof create_in_memory_situation_store_for_save>;
            return {
              store,
              staged_count: () => last?.read_staged_pending_count() ?? 0,
            };
          });
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 5: EX-R95 — arrival held while writes stopped
// ---------------------------------------------------------------------------

async function run_the_stopped_arrival_row(
  register: ReturnType<typeof create_in_memory_business_register_door>,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const thrown = await register.throw_stop_switch({
    settings: {
      shop: "bloom",
      person_id: "person-owner",
      role: "owner",
    },
    switch_name: "stop_saving",
    scope: "one_business",
    turned_on: true,
    thrown_at: "2026-12-24T09:00:00.000Z",
  });
  if (!thrown.ok) {
    fail("The stop switch throw must land before the arrival is tried.");
  }
  const body = build_fixture_situation_write_body({
    situation_id: "S-stop-1",
    idempotency_key: "idem-stopped-arrival",
  });
  const options = {
    ...the_register_writers_of(register),
    clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
    tip_store: store,
    situation_store: store,
    person_file,
    register,
    author_from_settings: "conversation_manager" as const,
  };
  const refused = await accept_situation_write(body, options);
  if (
    refused.ok ||
    refused.outcome !== "refused" ||
    refused.reason_kind !== "stopped" ||
    refused.rule_id !== "R93"
  ) {
    fail(
      `Stop saving must refuse the write stopped with rule R93; got ${JSON.stringify(refused)}.`,
    );
  }
  const tip_refused = store.read_tip_snapshot_for_situation("S-stop-1");
  if (!tip_refused.ok || tip_refused.tip.newest_version !== 0) {
    fail("A stop-saving refusal must leave the tip unchanged.");
  }
  if (
    store.list_version_rows("S-stop-1").length !== 0 ||
    store.list_wait_rows("S-stop-1").length !== 0 ||
    store.list_pending_notice_rows("S-stop-1").length !== 0
  ) {
    fail("A stop-saving refusal must leave no version, wait or pending row.");
  }
  const unstopped = await register.throw_stop_switch({
    settings: {
      shop: "bloom",
      person_id: "person-owner",
      role: "owner",
    },
    switch_name: "stop_saving",
    scope: "one_business",
    turned_on: false,
    thrown_at: "2026-12-24T09:01:00.000Z",
  });
  if (!unstopped.ok) {
    fail("The stop switch must unstop Bloom.");
  }
  const saved = await accept_situation_write(body, options);
  if (!saved.ok || saved.outcome !== "situation_write_save_done") {
    fail(
      `After unstop, the same keyed arrival must save; got ${JSON.stringify(saved)}.`,
    );
  }
  const tip_saved = store.read_tip_snapshot_for_situation("S-stop-1");
  if (!tip_saved.ok || tip_saved.tip.newest_version !== 1) {
    fail("After unstop, the same arrival must save version 1.");
  }
}

export async function assert_an_arrival_is_held_while_writes_are_stopped_and_saves_after_unstop(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R95",
    row_story: "with writes stopped an arrival is refused stopped R93 and nothing is saved; after unstop the same key saves",
    run_on_the_real_product: async () => {
      await run_the_stopped_arrival_row(create_in_memory_business_register_door());
    },
    broken_versions: [
      {
        what_is_broken: "no switch exists, so the write saves while stopped",
        expected_fail_words: ["Stop saving must refuse the write stopped"],
        run_with_the_broken_version: async () => {
          const real = create_in_memory_business_register_door();
          const no_switch: ReturnType<typeof create_in_memory_business_register_door> = {
            ...real,
            async read_stop_switches() {
              return {
                ok: true,
                stop_saving: false,
                pause_notice_delivery: false,
              };
            },
          };
          await run_the_stopped_arrival_row(no_switch);
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 6: EX-R70 — the register matches the situations (check, not replay)
// ---------------------------------------------------------------------------

type RealStoresWorld = {
  situation_store: TheSituationStoreDoor;
  situation_executor: StoreSqlExecutor;
  register_executor: StoreSqlExecutor;
  person_executor_for: (person_id: string) => StoreSqlExecutor;
  register_door: BusinessRegisterDoor;
  person_file_door: PersonFileDoor;
  save: (situation_id: string, body: Record<string, unknown>) => Promise<void>;
  close: () => void;
};

function open_the_real_stores_world(): RealStoresWorld {
  const databases: DatabaseSync[] = [];
  const make_executor = (): { executor: StoreSqlExecutor; database: DatabaseSync } => {
    const database = new DatabaseSync(":memory:");
    databases.push(database);
    return { executor: node_sqlite_executor(database), database };
  };
  const situation_db = make_executor();
  const situation_executor = situation_db.executor;
  create_the_situation_store_tables(situation_executor);
  ensure_the_situation_store_belongs_to(situation_executor, {
    shop: "bloom",
    situation_id: "S-world-placeholder",
  });
  const situation_store = create_the_situation_store_door(situation_executor);

  const register_db = make_executor();
  const register_executor = register_db.executor;
  create_the_business_register_store_tables(register_executor);
  ensure_the_business_register_store_belongs_to(register_executor, { shop: "bloom" });
  const register_object = new BusinessRegisterStoreDurableObject(
    durable_state_named("bloom:register", register_executor),
    {} as never,
  );
  const register_door = create_business_register_door_calling_a_durable_object({
    register_object: () => ({
      fetch: (request: Request) => register_object.fetch(request),
    }),
  });

  const person_executors = new Map<
    string,
    { executor: StoreSqlExecutor; object: PersonFileStoreDurableObject }
  >();
  const person_entry = (person_id: string) => {
    let entry = person_executors.get(person_id);
    if (entry !== undefined) return entry;
    const { executor } = make_executor();
    create_the_person_file_store_tables(executor);
    ensure_the_person_file_store_belongs_to(executor, {
      shop: "bloom",
      person_id,
    });
    const object = new PersonFileStoreDurableObject(
      durable_state_named(`bloom:person:${person_id}`, executor),
      {} as never,
    );
    entry = { executor, object };
    person_executors.set(person_id, entry);
    return entry;
  };
  const person_file_door = create_person_file_door_calling_a_durable_object({
    person_file_object_for: (person_id) => {
      const { object } = person_entry(person_id);
      return { fetch: (request: Request) => object.fetch(request) };
    },
  });

  // Make the situation store's belongs_to table accept the real situation ids.
  const belongs = situation_executor.read_one<{ shop: string; object_identity: string }>(
    "SELECT shop, object_identity FROM belongs_to WHERE one_row = 1",
  );
  if (belongs?.object_identity === "S-world-placeholder") {
    situation_executor.run(
      "UPDATE belongs_to SET object_identity = ? WHERE one_row = 1",
      "S-world-1",
    );
  }

  return {
    situation_store,
    situation_executor,
    register_executor,
    person_executor_for: (person_id) => person_entry(person_id).executor,
    register_door,
    person_file_door,
    save: async (situation_id, body) => {
      const saved = await accept_situation_write(
        { ...build_fixture_situation_write_body({ situation_id }), ...body },
        {
          ...the_register_writers_of(register_door),
          clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
          tip_store: situation_store,
          situation_store,
          person_file: person_file_door,
          register: register_door,
          author_from_settings: "conversation_manager",
        },
      );
      if (!saved.ok) {
        fail(
          `The R70 fixture save for ${situation_id} must land; got ${JSON.stringify(saved)}.`,
        );
      }
    },
    close: () => {
      for (const database of databases) {
        try {
          database.close();
        } catch {
          // already closed
        }
      }
    },
  };
}

function check_the_register_matches_the_situations(world: RealStoresWorld): void {
  const created = read_created_rows_in_register(world.register_executor);
  if (!created.ok) {
    fail(`The register's created rows must be readable: ${created.detail}`);
  }
  const created_situations = created.value.filter(
    (row) => row.created_kind === "situation",
  );
  if (created_situations.length === 0) {
    fail("The R70 check must find created situation rows in the register.");
  }
  const live_number_rows = world.register_executor.read_all<{
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: string;
  }>("SELECT number_kind, number, situation_id, source FROM number_rows");
  const live_numbers = new Map<string, string>();
  for (const row of live_number_rows) {
    live_numbers.set(`${row.number_kind}:${row.number}:${row.situation_id}`, row.source);
  }
  const derived_numbers = new Map<string, string>();

  for (const created_row of created_situations) {
    const situation_id = created_row.created_id;
    const versions = world.situation_store.list_version_rows(situation_id);
    if (versions.length === 0) {
      fail(`Created situation ${situation_id} must have saved versions to derive its copy.`);
    }
    const held = versions[versions.length - 1]!;
    const version_held = held.version_number;
    const person =
      [...versions]
        .reverse()
        .find((row) => row.belongs_to_person_id.length > 0)?.belongs_to_person_id ?? "";
    if (person.length === 0) {
      fail(`Created situation ${situation_id} must name the person its copy belongs to.`);
    }
    const closed_or_open =
      held.where_the_work_stands === "completed" ? "closed" : "open";
    const derived_number_map = new Map<string, string>();
    for (const version of versions) {
      if (version.version_number > version_held) continue;
      for (const entry of version.numbers_first_recorded) {
        const key = `${entry.number_kind}:${entry.number}`;
        const prior = derived_number_map.get(key);
        if (prior === undefined) {
          derived_number_map.set(key, entry.source);
        } else if (
          prior === "typed_only" &&
          entry.source !== "typed_only"
        ) {
          derived_number_map.set(key, entry.source);
        }
      }
    }
    for (const [key, source] of derived_number_map) {
      derived_numbers.set(`${key}:${situation_id}`, source);
    }
    const waits = world.situation_store
      .list_open_wait_rows(situation_id)
      .map((row) => row.wait_id)
      .sort();
    const understanding_version = [...versions]
      .reverse()
      .find(
        (row) =>
          typeof row.payload.current_understanding === "string",
      );
    const understanding =
      understanding_version === undefined
        ? undefined
        : (understanding_version.payload.current_understanding as string);

    const file = read_the_person_file(world.person_executor_for(person));
    if (!file.ok) {
      fail(
        `The person file for ${person} must resolve through read_person_file: ${file.detail}`,
      );
    }
    const copy = file.value.per_situation.find(
      (row) => row.situation_id === situation_id,
    );
    if (copy === undefined) {
      fail(
        `The person-file copy for situation ${situation_id} must exist in ${person}'s file.`,
      );
    }
    if (copy.version_held !== version_held) {
      fail(
        `The person-file copy for situation ${situation_id} must hold version ${version_held}; it holds ${copy.version_held}.`,
      );
    }
    if (copy.kind_of_last_change !== held.change_kind) {
      fail(
        `The person-file copy for situation ${situation_id} must carry kind ${held.change_kind}; it carries ${copy.kind_of_last_change}.`,
      );
    }
    if (copy.status !== held.where_the_work_stands) {
      fail(
        `The person-file copy for situation ${situation_id} must carry status ${held.where_the_work_stands}; it carries ${copy.status}.`,
      );
    }
    if (copy.last_movement_time !== held.when) {
      fail(
        `The person-file copy for situation ${situation_id} must carry last movement time ${held.when}; it carries ${copy.last_movement_time}.`,
      );
    }
    if (copy.closed_or_open !== closed_or_open) {
      fail(
        `The person-file copy for situation ${situation_id} must be ${closed_or_open}; it is ${copy.closed_or_open}.`,
      );
    }
    const expected_numbers = [...derived_number_map.entries()]
      .map(([kind_number, source]) => {
        const [number_kind, number] = kind_number.split(":") as [
          "order" | "incident",
          string,
        ];
        return `${number_kind}:${number}:${source}`;
      })
      .sort();
    const copy_numbers = copy.numbers
      .map((entry) => `${entry.number_kind}:${entry.number}:${entry.source}`)
      .sort();
    if (copy_numbers.join("|") !== expected_numbers.join("|")) {
      fail(
        `The person-file copy's numbers for situation ${situation_id} must be [${expected_numbers.join(", ")}]; it is [${copy_numbers.join(", ")}].`,
      );
    }
    if ([...copy.waits].sort().join("|") !== waits.join("|")) {
      fail(
        `The person-file copy's waits for situation ${situation_id} must be [${waits.join(", ")}]; it is [${copy.waits.join(", ")}].`,
      );
    }
    if (understanding !== undefined && copy.current_understanding !== understanding) {
      fail(
        `The person-file copy's current understanding for situation ${situation_id} must be '${understanding}'; it is '${copy.current_understanding}'.`,
      );
    }
  }

  const live_keys = [...live_numbers.keys()].sort();
  const derived_keys = [...derived_numbers.keys()].sort();
  if (live_keys.join("|") !== derived_keys.join("|")) {
    fail(
      `The register must have exactly one number row per (number, situation) derived from its versions; live [${live_keys.join(", ")}], derived [${derived_keys.join(", ")}].`,
    );
  }
  for (const key of derived_keys) {
    if (live_numbers.get(key) !== derived_numbers.get(key)) {
      fail(
        `The register number row ${key} must have source ${derived_numbers.get(key)}; it has ${live_numbers.get(key)}.`,
      );
    }
  }
  for (const created_row of created.value) {
    if (created_row.created_kind !== "person") continue;
    const file = read_the_person_file(world.person_executor_for(created_row.created_id));
    if (!file.ok) {
      fail(
        `Person created row ${created_row.created_id} must resolve through read_person_file.`,
      );
    }
  }
}

async function seed_the_r70_world(world: RealStoresWorld): Promise<void> {
  // Accepted world rows still live in the situation store's belongs_to table;
  // this gate world keeps one belongs_to row, so its id is the world's first
  // situation id (s-50).
  await world.save("S-world-1", {
    built_on_version: 0,
    idempotency_key: "idem-r70-a1",
    belongs_to_person_id: "person-meera",
    caused_by: { kind: "person", person_id: "person-meera" },
    change_kind: "arrival_needs_work",
    numbers_first_recorded: [
      { number_kind: "order", number: "8830", source: "business_system" },
    ],
    partners: {
      wait_add_set: [
        {
          wait_id: "W-r70",
          what_it_waits_on: "outside",
          what_ends_it: "done",
        },
      ],
    },
    payload: { current_understanding: "first reading" },
  });
  await world.save("S-world-1", {
    built_on_version: 1,
    idempotency_key: "idem-r70-a2",
    belongs_to_person_id: "person-meera",
    caused_by: { kind: "person", person_id: "person-meera" },
    change_kind: "update_worth_telling",
    numbers_first_recorded: [],
    payload: {},
  });
  await world.save("S-world-1", {
    built_on_version: 2,
    idempotency_key: "idem-r70-a3",
    belongs_to_person_id: "person-meera",
    caused_by: { kind: "person", person_id: "person-meera" },
    change_kind: "arrival_needs_work",
    numbers_first_recorded: [],
    payload: { current_understanding: "second reading" },
  });
  await world.register_door.write_a_created_row({
    created_kind: "person",
    created_id: "person-meera",
    created_time: "t-person",
    team: "",
    unassigned_mark: false,
    opened_for_situation_id: "",
    open: true,
  });
}

export async function assert_the_register_rows_and_copies_match_what_the_situations_say(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R70",
    row_story:
      "the register's created rows, number rows and live person-file copies match what the situations' versions say, including current understanding",
    run_on_the_real_product: async () => {
      const world = open_the_real_stores_world();
      try {
        await seed_the_r70_world(world);
        check_the_register_matches_the_situations(world);
      } finally {
        world.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "a stale person-file copy whose held version is one behind",
        expected_fail_words: ["must hold version"],
        run_with_the_broken_version: async () => {
          const world = open_the_real_stores_world();
          try {
            await seed_the_r70_world(world);
            world
              .person_executor_for("person-meera")
              .run(
                "UPDATE per_situation SET version_held = version_held - 1 WHERE situation_id = ?",
                "S-world-1",
              );
            check_the_register_matches_the_situations(world);
          } finally {
            world.close();
          }
        },
      },
      {
        what_is_broken: "a leftover number row in the register that the situation's versions do not derive",
        expected_fail_words: ["exactly one number row per (number, situation) derived"],
        run_with_the_broken_version: async () => {
          const world = open_the_real_stores_world();
          try {
            await seed_the_r70_world(world);
            write_a_number_row_for_this_situation(world.register_executor, {
              number_kind: "order",
              number: "ORPHAN-1",
              situation_id: "S-world-1",
              source: "typed_only",
              raised_by: "person-meera",
              raised_at: "t-orphan",
            });
            check_the_register_matches_the_situations(world);
          } finally {
            world.close();
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 7: EX-R98 — a delivered hearer is never listed as pending
// ---------------------------------------------------------------------------

function stub_namespaces() {
  const person_stub = {
    async fetch(request: Request): Promise<Response> {
      const path = new URL(request.url).pathname;
      if (path === "/write_taken_in_situation_version") {
        return Response.json({ ok: true, already_held: false });
      }
      if (path === "/read_person_file_hold") {
        return Response.json({ version_held: 1 });
      }
      return new Response("not found", { status: 404 });
    },
  };
  const register_stub = {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname === "/read_stop_switches") {
        return Response.json({
          ok: true,
          stop_saving: false,
          pause_notice_delivery: false,
          uses: [],
        });
      }
      if (url.pathname === "/list_situation_under_number") {
        return Response.json({ ok: true, already_listed: false });
      }
      if (url.pathname === "/write_created_row" || url.pathname === "/write_link_row") {
        return Response.json({ ok: true, already_written: false });
      }
      if (url.pathname === "/read_created_rows") {
        return Response.json({ listed: true, rows: [] });
      }
      if (url.pathname === "/read_a_situation_for_a_look") {
        return Response.json({
          ok: true,
          belongs_to_person_id: "",
          numbers: [],
          link_partners: [],
        });
      }
      if (url.pathname === "/count_open_problems") {
        return Response.json({ ok: true, open_problems: 0 });
      }
      if (url.pathname === "/read_situations_under_number") {
        return Response.json({ situation_ids: [] });
      }
      return new Response("not found", { status: 404 });
    },
  };
  const namespace_for = (stub: { fetch: (request: Request) => Promise<Response> }) =>
    ({
      idFromName: (name: string) => ({ name }),
      get: () => stub,
    }) as never;
  return {
    PERSON_FILE_STORE: namespace_for(person_stub),
    BUSINESS_REGISTER_STORE: namespace_for(register_stub),
    TEND_STAGE: "production",
  };
}

type PendingReply = {
  pending_acting_hearers_after_write: unknown;
  pending_freshness_hearers_after_write: unknown;
};

function assert_pending_lists_omit_delivered_hearer(reply: PendingReply): void {
  const acting = reply.pending_acting_hearers_after_write;
  const freshness = reply.pending_freshness_hearers_after_write;
  if (!Array.isArray(acting) || !Array.isArray(freshness)) {
    fail("The save reply must carry the two pending hearer lists.");
  }
  if (acting.includes(HEARER_MEMORY_AND_KNOWLEDGE)) {
    fail(
      `A delivered hearer must not be listed as pending; the reply listed ${HEARER_MEMORY_AND_KNOWLEDGE}.`,
    );
  }
}

async function run_the_delivered_hearer_row(): Promise<void> {
  const database = new DatabaseSync(":memory:");
  try {
    const object = new SituationStoreDurableObject(
      durable_state_named("bloom:S-r98", node_sqlite_executor(database)),
      stub_namespaces() as never,
    );
    const raw_write = build_fixture_situation_write_body({
      situation_id: "S-r98",
      idempotency_key: "idem-r98",
    });
    const first = await object.fetch(
      new Request(
        "https://situation-store/accept_write?situation_id=S-r98",
        {
          method: "POST",
          headers: situation_headers(),
          body: JSON.stringify({ raw_write }),
        },
      ),
    );
    const first_body = await read_json(first);
    if (!is_plain_object(first_body.result) || first_body.result.ok !== true) {
      fail(`The first save must commit; got ${JSON.stringify(first_body)}.`);
    }
    const first_acting = first_body.pending_acting_hearers_after_write;
    if (!Array.isArray(first_acting) || !first_acting.includes(HEARER_MEMORY_AND_KNOWLEDGE)) {
      fail(
        `An undelivered hearer must be listed as pending before delivery; got ${JSON.stringify(first_acting)}.`,
      );
    }

    const drain = await object.fetch(
      new Request("https://situation-store/drain_pending?situation_id=S-r98", {
        method: "POST",
        headers: situation_headers(),
        body: JSON.stringify({ situation_id: "S-r98" }),
      }),
    );
    if (!drain.ok) {
      fail(`The drain must answer HTTP 200; got HTTP ${drain.status}.`);
    }

    const retry = await object.fetch(
      new Request(
        "https://situation-store/accept_write?situation_id=S-r98",
        {
          method: "POST",
          headers: situation_headers(),
          body: JSON.stringify({ raw_write }),
        },
      ),
    );
    const retry_body = await read_json(retry);
    assert_pending_lists_omit_delivered_hearer({
      pending_acting_hearers_after_write: retry_body.pending_acting_hearers_after_write,
      pending_freshness_hearers_after_write:
        retry_body.pending_freshness_hearers_after_write,
    });
  } finally {
    database.close();
  }
}

export async function assert_a_delivered_hearer_is_never_listed_as_pending(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R98",
    row_story: "a save reply lists a hearer pending only while its row is undelivered; a delivered hearer is never listed",
    run_on_the_real_product: run_the_delivered_hearer_row,
    broken_versions: [
      {
        what_is_broken:
          "list_pending_acting_hearers_for_version does not skip delivered rows, so the reply lists a delivered hearer",
        expected_fail_words: ["A delivered hearer must not be listed as pending"],
        run_with_the_broken_version: async () => {
          const store = create_in_memory_situation_store_for_save();
          const tx = store.begin_situation_save_transaction("S-r98");
          tx.append_version_row(
            create_situation_version_row({
              situation_id: "S-r98",
              version_number: 1,
              built_on_version: 0,
              shape_version: 3,
              idempotency_key: "idem-r98-broken",
              written_by: "conversation_manager",
              change_kind: "arrival_needs_work",
              belongs_to_person_id: "person-meera",
              caused_by: { kind: "person", person_id: "person-meera" },
              numbers_first_recorded: [],
              why: "broken",
              when: "t1",
              where_the_work_stands: "running",
              partners: {},
              payload: {},
            }),
          );
          tx.insert_pending_notice_row({
            situation_id: "S-r98",
            version_number: 1,
            hearer: HEARER_MEMORY_AND_KNOWLEDGE,
            notice_kind: "arrival_needs_work",
            delivered: true,
            attempt_count: 1,
          });
          tx.commit();
          const old_reader = {
            ...store,
            list_pending_acting_hearers_for_version(situation_id: string, version_number: number) {
              return store
                .list_pending_notice_rows(situation_id)
                .filter(
                  (row) =>
                    row.version_number === version_number &&
                    row.hearer !== "person_file" &&
                    row.hearer !== "register",
                )
                .map((row) => row.hearer);
            },
          };
          assert_pending_lists_omit_delivered_hearer({
            pending_acting_hearers_after_write:
              old_reader.list_pending_acting_hearers_for_version("S-r98", 1),
            pending_freshness_hearers_after_write: [],
          });
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 8: EX-R99 — a mark is present only when exactly true
// ---------------------------------------------------------------------------

function old_partner_mark_is_present(
  partners: Record<string, unknown>,
  field: string,
): boolean {
  if (!(field in partners)) return false;
  const value = partners[field];
  if (value === null || value === undefined || value === false) return false;
  if (typeof value === "string" && value.length === 0) return false;
  return true;
}

function assert_marks_only_exactly_true(
  is_present: (partners: Record<string, unknown>, field: string) => boolean,
): void {
  const field = "owner_alert_shaped_mark";
  if (is_present({ [field]: true }, field) !== true) {
    fail("A mark valued exactly true must be present.");
  }
  for (const value of ["false", 0, null, ""]) {
    if (is_present({ [field]: value }, field) !== false) {
      fail(
        `A mark valued ${JSON.stringify(value)} must be absent; only exactly true is present.`,
      );
    }
  }
  if (is_present({}, field) !== false) {
    fail("A missing mark field must be absent.");
  }
}

export async function assert_a_mark_is_present_only_when_its_value_is_exactly_true(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R99",
    row_story: "a mark is present only when exactly true; false-string, 0, null, empty and missing are absent",
    run_on_the_real_product: async () => {
      assert_marks_only_exactly_true(partner_mark_is_present);
    },
    broken_versions: [
      {
        what_is_broken:
          "partner_mark_is_present reads \"false\" and 0 as present",
        expected_fail_words: ["must be absent"],
        run_with_the_broken_version: async () => {
          assert_marks_only_exactly_true(old_partner_mark_is_present);
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Test 9: EX-R100 — a stored version's nested content is a deep copy
// ---------------------------------------------------------------------------

function nested_version_fields(): SituationVersionRow {
  return {
    situation_id: "S-r100",
    version_number: 1,
    built_on_version: 0,
    shape_version: 3,
    idempotency_key: "idem-r100",
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: "person-meera",
    caused_by: {
      kind: "person",
      person_id: "person-meera",
      detail: "original",
    },
    numbers_first_recorded: [
      { number_kind: "order", number: "8830", source: "business_system" },
    ],
    why: "new_arrival",
    when: "t1",
    where_the_work_stands: "running",
    partners: {
      outcome: "original",
      nested: { label: "partner-original", deeper: { count: 1 } },
    },
    payload: {
      current_understanding: "original understanding",
      nested: { label: "payload-original", deeper: { count: 1 } },
    },
  };
}

function shallow_create_version_row(fields: SituationVersionRow): SituationVersionRow {
  return {
    ...fields,
    partners: { ...fields.partners },
    payload: { ...fields.payload },
  };
}

function assert_stored_version_is_deep_copy(
  create_row: (fields: SituationVersionRow) => SituationVersionRow,
): void {
  const fields = nested_version_fields();
  const saved = create_row(fields);
  (fields.partners.nested as { label: string; deeper: { count: number } }).label =
    "partner-changed";
  (fields.payload.nested as { label: string; deeper: { count: number } }).label =
    "payload-changed";
  (saved.partners.nested as { label: string; deeper: { count: number } }).deeper.count = 99;
  const after = create_row(nested_version_fields());
  if (
    (saved.partners.nested as { label: string }).label !== "partner-original" ||
    (saved.payload.nested as { label: string }).label !== "payload-original"
  ) {
    fail(
      "A stored version's nested partners and payload must be a deep copy; the caller's change reached the stored version.",
    );
  }
  if (
    (saved.partners.nested as { deeper: { count: number } }).deeper.count !== 99
  ) {
    fail("The test's own marker must be visible in the returned row.");
  }
  if (
    (after.partners.nested as { deeper: { count: number } }).deeper.count !== 1
  ) {
    fail("A new create must not share nested objects with an earlier row.");
  }
}

async function run_the_deep_copy_row(): Promise<void> {
  assert_stored_version_is_deep_copy(create_situation_version_row);
  // Also prove a real save through the store keeps nested content frozen after
  // the caller mutates its nested objects.
  const store = create_in_memory_situation_store_for_save();
  const checked = create_situation_write_request(
    build_fixture_situation_write_body({
      situation_id: "S-r100-save",
      idempotency_key: "idem-r100-save",
      partners: { nested: { label: "partner-save" } },
      payload: { current_understanding: "saved", nested: { label: "payload-save" } },
    }),
  );
  if (!checked.ok) fail("The R100 write fixture must pass the shape door.");
  const saved = run_situation_save(checked.write, {
    clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
    situation_store: store,
  });
  if (!saved.ok) fail("The R100 save must commit.");
  (checked.write.partners.nested as { label: string }).label = "changed-after-save";
  (checked.write.payload.nested as { label: string }).label = "changed-after-save";
  const stored = store.read_version_row("S-r100-save", 1);
  if (
    stored === undefined ||
    (stored.partners.nested as { label: string }).label !== "partner-save" ||
    (stored.payload.nested as { label: string }).label !== "payload-save"
  ) {
    fail("The stored version must hold a deep copy of nested partners and payload.");
  }
}

export async function assert_a_stored_version_is_a_deep_copy_of_its_nested_content(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R100",
    row_story: "a stored version's nested partners and payload are a deep copy; changing the caller's nested objects changes nothing stored",
    run_on_the_real_product: run_the_deep_copy_row,
    broken_versions: [
      {
        what_is_broken:
          "version_row_contract.ts spreads only the top level of partners and payload",
        expected_fail_words: ["nested partners and payload must be a deep copy"],
        run_with_the_broken_version: async () => {
          assert_stored_version_is_deep_copy(shallow_create_version_row);
        },
      },
    ],
  });
}

export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R36": assert_bad_json_and_null_body_return_r36_not_http_500,
  "EX-R86": assert_every_refusal_site_returns_its_exact_reason_kind_and_rule_id,
  "EX-R96": assert_no_test_switch_remains_in_product_code,
  "EX-R22": assert_a_failed_pending_insert_never_leaves_a_half_save,
  "EX-R95": assert_an_arrival_is_held_while_writes_are_stopped_and_saves_after_unstop,
  "EX-R70": assert_the_register_rows_and_copies_match_what_the_situations_say,
  "EX-R98": assert_a_delivered_hearer_is_never_listed_as_pending,
  "EX-R99": assert_a_mark_is_present_only_when_its_value_is_exactly_true,
  "EX-R100": assert_a_stored_version_is_a_deep_copy_of_its_nested_content,
};
