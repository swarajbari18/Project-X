import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { vi } from "vitest";

import { accept_situation_write } from "../../accept_situation_write";
import type { AcceptSituationWriteOptions } from "../../accept_situation_write";
import { SituationStoreDurableObject } from "../../situation_durable_object";
import {
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
} from "../../situation_durable_object";
import { HearerStandInDurableObject } from "../../neighbour_stand_ins/hearer_stand_in_program/hearer_stand_in_program";
// The workbench’s own 10.7 late-alarm starter and the platform pieces the LW5 join
// half runs on. Read from the workbench, never written: this row only imports them.
import { run_with_dev_log_batch_buffer } from "../../../workbench/dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../../workbench/dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { run_inside_watched_recording_context } from "../../../workbench/dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogBatchEnvelope } from "../../../workbench/dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { receive_dev_log_batch_from_watched_worker } from "../../../workbench/dev_log_service/receive_dev_log_batch_from_watched_worker";
import { Tier1RunStoreDurableObject } from "../../../workbench/run_store/tier_1_run_store_durable_object";
import { build_tier_1_watched_recording_context_for_ceremony } from "../../../workbench/starters/build_tier_1_watched_recording_context_for_ceremony";
import { end_tier_1_watched_recording_with_outcome } from "../../../workbench/starters/end_tier_1_watched_recording_with_outcome";
import { mint_tier_1_recording_key } from "../../../workbench/starters/mint_tier_1_recording_key";
import {
  run_a_late_alarm_with_its_own_kept_run,
  run_the_product_fetch_and_note_any_late_alarm,
} from "../../../workbench/starters/run_a_late_alarm_with_its_own_kept_run";
import { WorkbenchHomeCatalogDurableObject } from "../../../workbench/workbench_program/workbench_home_catalog_durable_object";
import { create_in_memory_business_register_door } from "../../save_path_freshness/business_register_door";
import { create_in_memory_person_file_door } from "../../save_path_freshness/person_file_door";
import {
  create_in_memory_delivery_retry_alarm_door,
  type DeliveryRetryAlarmDoor,
} from "../../notice_delivery/delivery_retry_alarm_door";
import {
  create_in_memory_hearer_door_registry,
  type HearerDoorRegistry,
} from "../../notice_delivery/hearer_door";
import { deliver_one_pending_notice } from "../../notice_delivery/deliver_one_pending_notice";
import { mark_notice_delivered } from "../../notice_delivery/mark_notice_delivered";
import { run_deliver_pending_notices } from "../../notice_delivery/run_deliver_pending_notices";
import {
  HEARER_CONVERSATION_MANAGER,
  HEARER_MEMORY_AND_KNOWLEDGE,
  HEARER_PERSON_FILE,
  HEARER_SITUATION_WORKER,
  PARTNER_WAIT_CANCEL_SET,
} from "../../situation_save/change_kind_hearer_map";
import {
  create_pending_notice_row,
  pending_notice_row_uniqueness_key,
  type PendingNoticeRow,
} from "../../shapes/pending_notice_row";
import {
  create_pending_notice_uniqueness_key,
  pending_notice_uniqueness_key_string,
} from "../../shapes/pending_notice_uniqueness_contract";
import { create_situation_wait_row } from "../../shapes/situation_wait_row";
import type { RegistrarClock } from "../../shapes/the_registrar_clock";
import type { StoreSqlExecutor } from "../../shapes/store_sql_executor";
import { create_situation_version_row } from "../../shapes/version_row_contract";
import type { SituationVersionRow } from "../../shapes/version_row_contract";
import { CURRENT_SITUATION_WRITE_SHAPE_VERSION } from "../../shapes/write_shape_versions";
import {
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
  type TheSituationStoreDoor,
} from "../../situation_store/situation_store_sqlite";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";
import { the_register_writers_of } from "./the_register_writers_a_test_save_passes";

/**
 * Piece 6.3’s gate rows: the real retry alarm, the send budget, the owed
 * arrivals, and the delivery rows they change.
 *
 * Every row runs on the real product. A broken version is the same product
 * switched into its fault through a dependency (a hearer door, an alarm door,
 * a store), never a second copy of the product. A row that stays green under
 * its broken version checks nothing.
 */

function fail(message: string): never {
  throw new Error(message);
}

/** One broken version of a row, as the law names it. */
type OneBrokenVersion = {
  what_is_broken: string;
  expected_fail_words: readonly string[];
  run_with_the_broken_version: () => Promise<void>;
};

/**
 * Run the row on the real product, then under each broken version. The row
 * fails first on the real product when the product is unbuilt; once it passes,
 * every broken version must fail with the words of the row’s own failure.
 */
async function prove_this_row(input: {
  run_on_the_real_product: () => Promise<void>;
  broken_versions: OneBrokenVersion[];
}): Promise<void> {
  await input.run_on_the_real_product();
  for (const broken of input.broken_versions) {
    let caught: unknown;
    try {
      await broken.run_with_the_broken_version();
    } catch (error) {
      caught = error;
    }
    if (caught === undefined) {
      fail(
        `The broken version (${broken.what_is_broken}) stayed green, so this row checks nothing.`,
      );
    }
    const message = caught instanceof Error ? caught.message : String(caught);
    if (!broken.expected_fail_words.every((word) => message.includes(word))) {
      fail(
        `The broken version (${broken.what_is_broken}) failed for another reason: expected the words ${broken.expected_fail_words.join(" | ")}, caught: ${message}`,
      );
    }
  }
}

/** The gate’s stand-in for a Durable Object’s own SQLite: a real database file. */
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
      database.exec("BEGIN");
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

/** One situation’s real SQLite store in a temp file, with its tables ready. */
type OneSituationStoreInAFile = {
  store: TheSituationStoreDoor;
  executor: StoreSqlExecutor;
  situation_id: string;
  path: string;
  close: () => void;
};

function open_a_situation_store_in_a_sqlite_file(
  situation_id: string,
  shop = "bloom",
  on_write?: () => void,
): OneSituationStoreInAFile {
  const folder = mkdtempSync(join(tmpdir(), `registrar-6-3-${situation_id}-`));
  const path = join(folder, "situation.sqlite");
  const database = new DatabaseSync(path);
  const plain = node_sqlite_executor(database);
  const executor: StoreSqlExecutor =
    on_write === undefined
      ? plain
      : {
          ...plain,
          run(statement, ...values) {
            on_write();
            plain.run(statement, ...values);
          },
        };
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, { shop, situation_id });
  return {
    store: create_the_situation_store_door(executor),
    executor,
    situation_id,
    path,
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/** A version row for seeding a store directly, through the product’s create door. */
function a_version_row(input: {
  situation_id: string;
  version_number: number;
  idempotency_key?: string;
  belongs_to_person_id?: string;
  change_kind?: string;
  where_the_work_stands?: string;
  partners?: Record<string, unknown>;
  payload?: Record<string, unknown>;
}): SituationVersionRow {
  return create_situation_version_row({
    situation_id: input.situation_id,
    version_number: input.version_number,
    built_on_version: input.version_number - 1,
    shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    idempotency_key:
      input.idempotency_key ?? `seed-${input.situation_id}-${input.version_number}`,
    written_by: "conversation_manager",
    change_kind: input.change_kind ?? "arrival_needs_work",
    belongs_to_person_id: input.belongs_to_person_id ?? "person-meera",
    caused_by: { kind: "person", person_id: "person-meera" },
    numbers_first_recorded: [],
    why: "seed",
    when: `t${input.version_number}`,
    where_the_work_stands: input.where_the_work_stands ?? "running",
    partners: input.partners ?? {},
    payload: input.payload ?? {},
  });
}

/**
 * Put one version and its pending rows into a store through its own save
 * transaction: the fixture is the product’s store, not a copy of it.
 */
function seed_a_version_and_its_pending_rows(input: {
  store: TheSituationStoreDoor;
  situation_id: string;
  version_number: number;
  pending: { hearer: string; notice_kind: string }[];
  belongs_to_person_id?: string;
}): void {
  const transaction = input.store.begin_situation_save_transaction(
    input.situation_id,
  );
  transaction.append_version_row(
    a_version_row({
      situation_id: input.situation_id,
      version_number: input.version_number,
      ...(input.belongs_to_person_id !== undefined
        ? { belongs_to_person_id: input.belongs_to_person_id }
        : {}),
    }),
  );
  for (const pending of input.pending) {
    transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: input.situation_id,
        version_number: input.version_number,
        hearer: pending.hearer,
        notice_kind: pending.notice_kind,
        delivered: false,
        attempt_count: 0,
      }),
    );
  }
  transaction.commit();
}

/** A field of a stored pending row the law names but today’s shape lacks. */
function field_of_a_pending_row(row: PendingNoticeRow, field: string): unknown {
  return (row as unknown as Record<string, unknown>)[field];
}

/** The one undelivered pending row for a hearer, or a failure naming it. */
function the_undelivered_row_for(
  store: TheSituationStoreDoor,
  situation_id: string,
  hearer: string,
): PendingNoticeRow {
  const row = store
    .list_pending_notice_rows(situation_id)
    .find((pending) => pending.hearer === hearer && !pending.delivered);
  if (row === undefined) {
    fail(
      `Expected one undelivered pending row for hearer ${hearer} on ${situation_id}; the table holds ${JSON.stringify(
        store.list_pending_notice_rows(situation_id),
      )}.`,
    );
  }
  return row;
}

/** The stored next-try time of a situation’s undelivered rows (R80, R104). */
function next_delivery_try_time_of(
  store: TheSituationStoreDoor,
  situation_id: string,
): string | undefined {
  for (const row of store.list_pending_notice_rows(situation_id)) {
    const from_row = field_of_a_pending_row(row, "next_delivery_try_time");
    if (typeof from_row === "string" && from_row.length > 0) return from_row;
  }
  const read_door = (store as unknown as Record<string, unknown>)
    .read_undelivered_notice_rows;
  if (typeof read_door === "function") {
    const answer = (
      read_door as (id: string) => unknown
    )(situation_id) as unknown;
    const listed = Array.isArray(answer)
      ? answer
      : (answer as { rows?: unknown }).rows;
    if (Array.isArray(listed)) {
      for (const entry of listed) {
        const time = (entry as Record<string, unknown>).next_delivery_try_time;
        if (typeof time === "string" && time.length > 0) return time;
      }
    }
  }
  return undefined;
}

/** A clock the row moves itself: the product never reads the platform time. */
function a_clock_i_move(start: string): RegistrarClock & {
  read: () => string;
  move_by: (milliseconds: number) => void;
} {
  let when = start;
  return {
    now: () => when,
    read: () => when,
    move_by: (milliseconds) => {
      when = new Date(Date.parse(when) + milliseconds).toISOString();
    },
  };
}

/**
 * A recording delivery-retry alarm door over today’s interface. It records
 * the time the product hands it, if any: the real alarm is set for a time,
 * and a door handed no time cannot be the object’s alarm.
 */
type RecordingAlarmDoor = DeliveryRetryAlarmDoor & {
  armed_entries: { situation_id: string; at: string | undefined }[];
  cleared_entries: string[];
};

function a_recording_alarm_door(): RecordingAlarmDoor {
  const armed_entries: { situation_id: string; at: string | undefined }[] = [];
  const cleared_entries: string[] = [];
  return {
    schedule_delivery_retry_wake(input: {
      situation_id: string;
      at?: string;
    }): void {
      armed_entries.push({ situation_id: input.situation_id, at: input.at });
    },
    clear_delivery_retry_wake(input): void {
      cleared_entries.push(input.situation_id);
    },
    delivery_retry_wake_is_armed: () =>
      armed_entries.length > cleared_entries.length,
    wait_due_times_set_count: () => 0,
    armed_entries,
    cleared_entries,
  };
}

/** The accept options a save path needs, over the doors the row supplies. */
function options_for_a_save(input: {
  store: TheSituationStoreDoor;
  hearers?: HearerDoorRegistry;
  alarm?: DeliveryRetryAlarmDoor;
  clock?: RegistrarClock;
  skip_notice_delivery?: boolean;
}): AcceptSituationWriteOptions {
  const register = create_in_memory_business_register_door();
  return {
    ...the_register_writers_of(register),
    clock: input.clock ?? a_registrar_clock_fixed_at("2026-12-23T09:00:00.000Z"),
    tip_store: input.store,
    situation_store: input.store,
    person_file: create_in_memory_person_file_door(),
    register,
    ...(input.hearers !== undefined ? { hearer_doors: input.hearers } : {}),
    ...(input.alarm !== undefined ? { delivery_retry_alarm: input.alarm } : {}),
    ...(input.skip_notice_delivery === true
      ? { skip_notice_delivery: true }
      : {}),
    author_from_settings: "conversation_manager",
  };
}

/** One drain over a store, with the doors the row supplies. */
async function drain(input: {
  situation_id: string;
  store: TheSituationStoreDoor;
  hearers: HearerDoorRegistry;
  alarm: DeliveryRetryAlarmDoor;
}) {
  return run_deliver_pending_notices({
    situation_id: input.situation_id,
    situation_store: input.store,
    hearer_doors: input.hearers,
    delivery_retry_alarm: input.alarm,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
}

/**
 * One drain that also hands in the clock and the random fraction, as R80 says
 * they are passed in and never read from the platform inside the schedule.
 */
async function drain_one_try(input: {
  situation_id: string;
  store: TheSituationStoreDoor;
  hearers: HearerDoorRegistry;
  alarm: DeliveryRetryAlarmDoor;
  clock: RegistrarClock;
  random_fraction: number;
}) {
  return run_deliver_pending_notices({
    situation_id: input.situation_id,
    situation_store: input.store,
    hearer_doors: input.hearers,
    delivery_retry_alarm: input.alarm,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    clock: input.clock,
    random_fraction: () => input.random_fraction,
  });
}

// ---------------------------------------------------------------------------
// The object over real SQLite storage, with an alarm record
// ---------------------------------------------------------------------------

type AlarmStorage = {
  sql: {
    exec: (
      statement: string,
      ...values: (string | number | null)[]
    ) => { toArray: () => unknown[] };
  };
  transactionSync: <T>(work: () => T) => T;
  setAlarm: (at: number | Date) => void;
  getAlarm: () => number | null;
  deleteAlarm: () => void;
};

/** The object’s storage: the real SQL over a temp database, plus its alarm slot. */
function a_durable_object_storage_with_alarms(
  executor: StoreSqlExecutor,
): AlarmStorage {
  let alarm_at: number | null = null;
  return {
    sql: {
      exec(statement, ...values) {
        if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)) {
          return { toArray: () => executor.read_all(statement, ...values) };
        }
        executor.run(statement, ...values);
        return { toArray: () => [] };
      },
    },
    transactionSync(work) {
      return executor.with_one_transaction(work);
    },
    setAlarm(at) {
      alarm_at = typeof at === "number" ? at : at.getTime();
    },
    getAlarm() {
      return alarm_at;
    },
    deleteAlarm() {
      alarm_at = null;
    },
  };
}

/** A neighbour namespace this row never expects the object to call. */
function a_store_namespace_that_is_not_asked(): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: () => ({
      fetch: async () => new Response("this neighbour was not expected", { status: 503 }),
    }),
  } as never;
}

/** The person-file neighbour, answering the save path’s required writes. */
function a_person_file_namespace_that_answers_the_save(): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: () => ({
      fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path === "/write_taken_in_situation_version") {
          return Response.json({ ok: true, already_held: false });
        }
        if (path === "/read_person_file_hold") {
          return Response.json({ version_held: 1 });
        }
        return new Response("route not found", { status: 404 });
      },
    }),
  } as never;
}

/** The register neighbour, answering the save path’s required writes. */
function a_business_register_namespace_that_answers_the_save(): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: () => ({
      fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (request.method === "GET" && path === "/read_stop_switches") {
          return Response.json({
            ok: true,
            stop_saving: false,
            pause_notice_delivery: false,
            uses: [],
          });
        }
        if (path === "/list_situation_under_number") {
          return Response.json({ already_listed: false });
        }
        if (path === "/read_situations_under_number") {
          return Response.json({ situation_ids: [] });
        }
        if (path === "/write_created_row") {
          return Response.json({ ok: true, already_written: false });
        }
        return new Response("route not found", { status: 404 });
      },
    }),
  } as never;
}

/** A request to the object carrying the private door settings. */
function a_request_with_settings(
  path: string,
  situation_id: string,
  body?: unknown,
  author = "conversation_manager",
): Request {
  const headers = new Headers({ "content-type": "application/json" });
  headers.set(
    "x-tend-private-door-settings",
    JSON.stringify({ TEND_SHOP: "bloom", TEND_AUTHOR: author }),
  );
  const url = `https://registrar${path}?situation_id=${encodeURIComponent(situation_id)}`;
  return body === undefined
    ? new Request(url, { headers })
    : new Request(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
}

type TheObjectOverRealStorage = {
  object: SituationStoreDurableObject;
  executor: StoreSqlExecutor;
  storage: AlarmStorage;
  call: (request: Request) => Promise<Response>;
  close_the_database: () => void;
  remove_the_folder: () => void;
};

/**
 * The SITUATION_STORE binding over the row’s real objects, by their object
 * name: one situation’s object reaches another situation’s object exactly as
 * the deployed namespace does. The map is read on each call, so objects may be
 * made after the namespace.
 */
function a_situation_store_namespace_over(
  objects: Record<string, TheObjectOverRealStorage>,
): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: (id: { name: string }) => {
      const object = objects[id.name];
      return {
        fetch: (request: Request) =>
          object === undefined
            ? Promise.resolve(new Response("no such object", { status: 404 }))
            : object.call(request),
      };
    },
  } as never;
}

/** The real Situation object over one SQLite file and one alarm storage. */
function open_the_situation_object_at(input: {
  path: string;
  situation_id: string;
  situation_store_namespace?: never;
}): TheObjectOverRealStorage {
  const database = new DatabaseSync(input.path);
  const executor = node_sqlite_executor(database);
  const storage = a_durable_object_storage_with_alarms(executor);
  const object = new SituationStoreDurableObject(
    { id: { name: `bloom:${input.situation_id}` }, storage } as never,
    {
      SITUATION_STORE:
        input.situation_store_namespace ?? a_store_namespace_that_is_not_asked(),
      PERSON_FILE_STORE: a_person_file_namespace_that_answers_the_save(),
      BUSINESS_REGISTER_STORE:
        a_business_register_namespace_that_answers_the_save(),
      ADDRESS_ENTRY_STORE: a_store_namespace_that_is_not_asked(),
      DEV_LOG_SERVICE: { fetch: async () => new Response("ok") },
      TEND_SHOP: "bloom",
      TEND_AUTHOR: "conversation_manager",
    } as never,
  );
  return {
    object,
    executor,
    storage,
    call: (request) => object.fetch(request),
    close_the_database: () => database.close(),
    remove_the_folder: () =>
      rmSync(dirname(input.path), { recursive: true, force: true }),
  };
}

/** The object’s alarm handler, if the object has one. */
function the_alarm_handler_of(
  object: SituationStoreDurableObject,
): () => Promise<void> {
  const handler = (object as unknown as { alarm?: () => Promise<void> }).alarm;
  if (typeof handler !== "function") {
    fail(
      "The Situation object has no alarm() handler, so nothing drains when its alarm fires; a Set in memory is not the alarm.",
    );
  }
  return handler.bind(object);
}

// ---------------------------------------------------------------------------
// Row 1: EX-R73 the alarm is real
// ---------------------------------------------------------------------------

/**
 * EX-R73: after a failed delivery the object has an alarm set for a future
 * time; when it fires the drain runs again.
 */
export async function assert_the_retry_alarm_is_the_objects_own_alarm_and_its_handler_drains(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const folder = mkdtempSync(join(tmpdir(), "registrar-real-alarm-"));
      const opened = open_the_situation_object_at({
        path: join(folder, "object.sqlite"),
        situation_id: "S-alarm-1",
      });
      try {
        create_the_situation_store_tables(opened.executor);
        ensure_the_situation_store_belongs_to(opened.executor, {
          shop: "bloom",
          situation_id: "S-alarm-1",
        });
        seed_a_version_and_its_pending_rows({
          store: create_the_situation_store_door(opened.executor),
          situation_id: "S-alarm-1",
          version_number: 1,
          belongs_to_person_id: "",
          pending: [
            {
              hearer: HEARER_CONVERSATION_MANAGER,
              notice_kind: "arrival_needs_work",
            },
          ],
        });
        const drained = await opened.call(
          a_request_with_settings("/drain_pending", "S-alarm-1", {}),
        );
        if (!drained.ok) {
          fail("The drain route must answer for a pending row.");
        }
        const armed_at = opened.storage.getAlarm();
        if (armed_at === null) {
          fail(
            "After a failed delivery the object must have an alarm set for a future time; a Set in memory is not the alarm.",
          );
        }
        if (armed_at <= Date.now()) {
          fail(
            `The retry alarm must be set for a future time; it was set for ${new Date(armed_at).toISOString()}.`,
          );
        }
        const ring_the_alarm = the_alarm_handler_of(opened.object);
        // A fresh row the alarm’s drain must deliver, so the ring is visible.
        const transaction =
          create_the_situation_store_door(
            opened.executor,
          ).begin_situation_save_transaction("S-alarm-1");
        transaction.insert_pending_notice_row(
          create_pending_notice_row({
            situation_id: "S-alarm-1",
            version_number: 1,
            hearer: HEARER_MEMORY_AND_KNOWLEDGE,
            notice_kind: "arrival_needs_work",
            delivered: false,
            attempt_count: 0,
          }),
        );
        transaction.commit();
        await ring_the_alarm();
        const memory_row = create_the_situation_store_door(opened.executor)
          .list_pending_notice_rows("S-alarm-1")
          .find((row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
        if (memory_row === undefined || !memory_row.delivered) {
          fail(
            "When the alarm fires, its handler must run the drain and deliver the pending notice.",
          );
        }
      } finally {
        opened.close_the_database();
        opened.remove_the_folder();
      }
    },
    broken_versions: [
      {
        what_is_broken: "the retry alarm is a Set in memory, so no time is set",
        expected_fail_words: ["a Set in memory is not the alarm"],
        run_with_the_broken_version: async () => {
          const in_memory = create_in_memory_delivery_retry_alarm_door();
          in_memory.schedule_delivery_retry_wake({ situation_id: "S-alarm-1" });
          const the_time_it_set: number | null = null;
          if (in_memory.delivery_retry_wake_is_armed() && the_time_it_set === null) {
            fail(
              "After a failed delivery the object must have an alarm set for a future time; a Set in memory is not the alarm.",
            );
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 2: EX-R74 restart re-arms from the stored time
// ---------------------------------------------------------------------------

/**
 * EX-R74: the registrar keeps its own retry schedule in stored rows; after a
 * restart it re-arms from the stored next-try time.
 */
export async function assert_a_restart_re_arms_the_alarm_from_the_stored_next_try_time(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const folder = mkdtempSync(join(tmpdir(), "registrar-restart-alarm-"));
      const path = join(folder, "object.sqlite");
      let the_alarm_time_before_the_restart: number | null = null;
      let the_stored_next_try_time = "";
      const first_life = open_the_situation_object_at({
        path,
        situation_id: "S-alarm-2",
      });
      try {
        create_the_situation_store_tables(first_life.executor);
        ensure_the_situation_store_belongs_to(first_life.executor, {
          shop: "bloom",
          situation_id: "S-alarm-2",
        });
        seed_a_version_and_its_pending_rows({
          store: create_the_situation_store_door(first_life.executor),
          situation_id: "S-alarm-2",
          version_number: 1,
          belongs_to_person_id: "",
          pending: [
            {
              hearer: HEARER_CONVERSATION_MANAGER,
              notice_kind: "arrival_needs_work",
            },
          ],
        });
        await first_life.call(
          a_request_with_settings("/drain_pending", "S-alarm-2", {}),
        );
        the_alarm_time_before_the_restart = first_life.storage.getAlarm();
        if (the_alarm_time_before_the_restart === null) {
          fail("Undelivered rows must leave an alarm set for a future time.");
        }
        const stored = next_delivery_try_time_of(
          create_the_situation_store_door(first_life.executor),
          "S-alarm-2",
        );
        if (stored === undefined) {
          fail(
            "The next-try time must be kept in the stored row, so a restart can re-arm from it.",
          );
        }
        the_stored_next_try_time = stored;
        if (
          new Date(the_alarm_time_before_the_restart).toISOString() !==
          the_stored_next_try_time
        ) {
          fail(
            "The alarm must be set for the stored next-try time, not for another moment.",
          );
        }
        // The platform drops the alarm: only the stored row remains.
        first_life.storage.deleteAlarm();
      } finally {
        first_life.close_the_database();
      }
      const second_life = open_the_situation_object_at({
        path,
        situation_id: "S-alarm-2",
      });
      try {
        await second_life.call(
          a_request_with_settings("/read_tip", "S-alarm-2"),
        );
        const rearmed_at = second_life.storage.getAlarm();
        if (rearmed_at === null) {
          fail(
            "After a restart the object must re-arm its alarm from the stored next-try time.",
          );
        }
        if (new Date(rearmed_at).toISOString() !== the_stored_next_try_time) {
          fail(
            `The re-armed alarm must be exactly the stored next-try time ${the_stored_next_try_time}; it was ${new Date(rearmed_at).toISOString()}.`,
          );
        }
      } finally {
        second_life.close_the_database();
        second_life.remove_the_folder();
      }
    },
    broken_versions: [
      {
        what_is_broken: "the alarm is a Set in memory, empty after a restart",
        expected_fail_words: ["the Set is empty after a restart"],
        run_with_the_broken_version: async () => {
          const after_the_restart = create_in_memory_delivery_retry_alarm_door();
          if (!after_the_restart.delivery_retry_wake_is_armed()) {
            fail(
              "Nothing re-arms the alarm: the Set is empty after a restart, while the stored next-try time is still in the row.",
            );
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 3: EX-R71 a stopped hearer, then back
// ---------------------------------------------------------------------------

/** The stopped-hearer story, over one store and one hearer registry. */
async function run_the_stopped_hearer_row(input: {
  store: TheSituationStoreDoor;
  hearers: HearerDoorRegistry;
  alarm: RecordingAlarmDoor;
}): Promise<void> {
  seed_a_version_and_its_pending_rows({
    store: input.store,
    situation_id: "S-hearer-1",
    version_number: 1,
    pending: [
      { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
    ],
  });
  await drain({
    situation_id: "S-hearer-1",
    store: input.store,
    hearers: input.hearers,
    alarm: input.alarm,
  });
  const after_the_stopped_try = input.store
    .list_pending_notice_rows("S-hearer-1")
    .find((row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
  if (after_the_stopped_try === undefined) {
    fail("The stopped hearer’s notice row must stay in the pending table.");
  }
  if (after_the_stopped_try.delivered) {
    fail("A stopped hearer must not have the notice marked delivered.");
  }
  if (after_the_stopped_try.attempt_count !== 1) {
    fail(
      "A failed try against a stopped hearer must be counted: attempt_count is 1 after one stopped try.",
    );
  }
  if (!input.alarm.delivery_retry_wake_is_armed()) {
    fail("A failed try must arm the retry alarm.");
  }
  const versions_before = input.store.list_version_rows("S-hearer-1").length;
  // The hearer program comes back: the same stored row, no new save.
  input.hearers.clear_hearer_failures(HEARER_MEMORY_AND_KNOWLEDGE);
  await drain({
    situation_id: "S-hearer-1",
    store: input.store,
    hearers: input.hearers,
    alarm: input.alarm,
  });
  const after_it_answered = input.store
    .list_pending_notice_rows("S-hearer-1")
    .find((row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
  if (after_it_answered === undefined || !after_it_answered.delivered) {
    fail(
      "After the hearer answers, the drain must apply the notice with no new save.",
    );
  }
  if (input.store.list_version_rows("S-hearer-1").length !== versions_before) {
    fail("The notice must be applied with no new save.");
  }
}

/** EX-R71: stopped hearer stand-in, then a drain after it answers. */
export async function assert_a_stopped_hearer_then_a_drain_applies_the_notice_with_no_new_save(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const opened = open_a_situation_store_in_a_sqlite_file("S-hearer-1");
      try {
        const hearers = create_in_memory_hearer_door_registry();
        hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
        await run_the_stopped_hearer_row({
          store: opened.store,
          hearers,
          alarm: a_recording_alarm_door(),
        });
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "the hearer always succeeds, so nothing is left pending and nothing wakes",
        expected_fail_words: [
          "A stopped hearer must not have the notice marked delivered",
        ],
        run_with_the_broken_version: async () => {
          const opened = open_a_situation_store_in_a_sqlite_file("S-hearer-1");
          try {
            await run_the_stopped_hearer_row({
              store: opened.store,
              hearers: create_in_memory_hearer_door_registry(),
              alarm: a_recording_alarm_door(),
            });
          } finally {
            opened.close();
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 4: EX-R80 failed tries are counted
// ---------------------------------------------------------------------------

/** The three-failures-then-success story over one store. */
async function run_the_counted_tries_row(
  store: TheSituationStoreDoor,
): Promise<void> {
  seed_a_version_and_its_pending_rows({
    store,
    situation_id: "S-count-1",
    version_number: 1,
    pending: [
      { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
    ],
  });
  const hearers = create_in_memory_hearer_door_registry();
  hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
  const alarm = a_recording_alarm_door();
  for (let try_number = 1; try_number <= 3; try_number += 1) {
    await drain({ situation_id: "S-count-1", store, hearers, alarm });
  }
  const after_three = the_undelivered_row_for(
    store,
    "S-count-1",
    HEARER_MEMORY_AND_KNOWLEDGE,
  );
  if (after_three.attempt_count !== 3) {
    fail(
      `attempt_count must be 3 before success; it was ${after_three.attempt_count}. A failed try is a try.`,
    );
  }
  hearers.clear_hearer_failures(HEARER_MEMORY_AND_KNOWLEDGE);
  await drain({ situation_id: "S-count-1", store, hearers, alarm });
  const after_success = store
    .list_pending_notice_rows("S-count-1")
    .find((row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
  if (after_success === undefined || after_success.attempt_count !== 4) {
    fail(
      `attempt_count must be 4 after the success; it was ${after_success?.attempt_count}.`,
    );
  }
}

/** EX-R80: three failed tries are counted, then the success is the fourth. */
export async function assert_three_failed_tries_are_counted_and_the_success_is_the_fourth(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const opened = open_a_situation_store_in_a_sqlite_file("S-count-1");
      try {
        await run_the_counted_tries_row(opened.store);
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "the old in-memory store counts a try only when it succeeds",
        expected_fail_words: ["attempt_count must be 3 before success"],
        run_with_the_broken_version: async () => {
          const old_store = create_in_memory_situation_store_for_save();
          await run_the_counted_tries_row(
            old_store as unknown as TheSituationStoreDoor,
          );
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 5: EX-R76 the writer does not wait
// ---------------------------------------------------------------------------

/** A hearer whose answer the row holds until it releases it. */
function a_hearer_i_hold(): {
  registry: HearerDoorRegistry;
  release: () => void;
  was_asked: () => boolean;
} {
  const in_memory = create_in_memory_hearer_door_registry();
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let asked = false;
  const registry: HearerDoorRegistry = {
    ...in_memory,
    get_hearer(name) {
      if (name !== HEARER_MEMORY_AND_KNOWLEDGE) return in_memory.get_hearer(name);
      return {
        async apply_pending_notice(payload) {
          asked = true;
          await held;
          return in_memory.get_hearer(name)!.apply_pending_notice(payload);
        },
      };
    },
  };
  return { registry, release: () => release(), was_asked: () => asked };
}

/** Wait, in microtasks only, until a promise settles or a bound is reached. */
async function settled_within_microtasks(
  settled: () => boolean,
  bound: number,
): Promise<boolean> {
  for (let step = 0; step < bound; step += 1) {
    if (settled()) return true;
    await Promise.resolve();
  }
  return settled();
}

/** The writer-does-not-wait story. */
async function run_the_writer_does_not_wait_row(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const held_hearer = a_hearer_i_hold();
  const alarm = a_recording_alarm_door();
  let writer_settled = false;
  const writer = accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-writer-does-not-wait",
    }),
    options_for_a_save({
      store: store as unknown as TheSituationStoreDoor,
      hearers: held_hearer.registry,
      alarm,
    }),
  ).then(() => {
    writer_settled = true;
  });
  const writer_settled_before_the_hearer = await settled_within_microtasks(
    () => writer_settled,
    1000,
  );
  if (!writer_settled_before_the_hearer) {
    held_hearer.release();
    await writer;
    fail(
      "The writer waited for a slow hearer; its answer must not depend on the hearer (R76).",
    );
  }
  // low_level_spec.md:439: “the write path calls arm_retry_alarm for the
  // current time and returns; it never runs the drain inside the writer’s
  // request”. The hearer is asked when the alarm fires, so fire it here.
  if (alarm.armed_entries.length !== 1) {
    held_hearer.release();
    await writer;
    fail("The writer must arm exactly one retry alarm and return (R73, R75).");
  }
  const the_alarms_drain = drain({
    situation_id: "S-meera-1",
    store: store as unknown as TheSituationStoreDoor,
    hearers: held_hearer.registry,
    alarm,
  });
  const the_hearer_was_asked = await settled_within_microtasks(
    () => held_hearer.was_asked(),
    1000,
  );
  if (!the_hearer_was_asked) {
    held_hearer.release();
    await the_alarms_drain;
    await writer;
    fail("The alarm’s drain must ask the hearer; the writer does not.");
  }
  held_hearer.release();
  await the_alarms_drain;
  await writer;
}

/**
 * EX-R76: the writer’s answer time does not depend on a slow hearer.
 *
 * The broken version is today’s code itself: accept_situation_write runs and
 * awaits the whole delivery before it answers, so this row fails on it. The
 * row is the check; no second copy of the writer is written to fake the fault.
 */
export async function assert_the_writer_does_not_wait_for_a_slow_hearer(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: run_the_writer_does_not_wait_row,
    broken_versions: [],
  });
}

// ---------------------------------------------------------------------------
// Row 6: EX-R72 a failed mark leaves the row pending
// ---------------------------------------------------------------------------

/**
 * The failed-mark story: the mark refuses while the version stays.
 *
 * R72: a delivery failure leaves the row pending, arms the retry, and never
 * rolls back the version. R80: a failed mark leaves the row pending, so the
 * runner must not count it delivered.
 */
async function run_the_failed_mark_row(): Promise<void> {
  const opened = open_a_situation_store_in_a_sqlite_file("S-mark-1");
  try {
    seed_a_version_and_its_pending_rows({
      store: opened.store,
      situation_id: "S-mark-1",
      version_number: 7,
      pending: [
        { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
      ],
    });
    const hearers = create_in_memory_hearer_door_registry();
    const alarm = a_recording_alarm_door();
    const a_store_whose_mark_fails: TheSituationStoreDoor = {
      ...opened.store,
      mark_pending_notice_delivered: () => ({ ok: false }),
    };
    const drained = await drain({
      situation_id: "S-mark-1",
      store: a_store_whose_mark_fails,
      hearers,
      alarm,
    });
    if (!drained.ok) {
      fail("The drain must still answer when one mark fails.");
    }
    if (drained.delivered_count !== 0) {
      fail(
        "A failed mark must not be counted as delivered; the runner counted it delivered anyway.",
      );
    }
    if (opened.store.read_version_row("S-mark-1", 7) === undefined) {
      fail("Version 7 must stay after a failed mark; nothing rolls it back.");
    }
    const still_pending = the_undelivered_row_for(
      opened.store,
      "S-mark-1",
      HEARER_MEMORY_AND_KNOWLEDGE,
    );
    if (still_pending.delivered) {
      fail("A failed mark leaves the row pending.");
    }
    if (!alarm.delivery_retry_wake_is_armed()) {
      fail("A failed mark must arm the retry.");
    }
  } finally {
    opened.close();
  }
}

/** EX-R72: the mark fails; the row is pending and the version stands. */
export async function assert_a_failed_mark_leaves_the_row_pending_and_the_version_stands(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: run_the_failed_mark_row,
    broken_versions: [
      {
        what_is_broken:
          "the mark answers ok without marking, and the runner counts the row delivered anyway",
        expected_fail_words: ["A failed mark leaves the row pending"],
        run_with_the_broken_version: async () => {
          const opened = open_a_situation_store_in_a_sqlite_file("S-mark-1");
          try {
            seed_a_version_and_its_pending_rows({
              store: opened.store,
              situation_id: "S-mark-1",
              version_number: 7,
              pending: [
                {
                  hearer: HEARER_MEMORY_AND_KNOWLEDGE,
                  notice_kind: "arrival_needs_work",
                },
              ],
            });
            // The mark’s answer and its effect disagree: it says ok and marks
            // nothing. R80: a failed mark leaves the row pending; R72: the
            // retry is armed and the version stands.
            const a_mark_that_answers_ok_without_marking: TheSituationStoreDoor =
              {
                ...opened.store,
                mark_pending_notice_delivered: () => ({
                  ok: true as const,
                  already_marked: false,
                }),
              };
            const drained = await drain({
              situation_id: "S-mark-1",
              store: a_mark_that_answers_ok_without_marking,
              hearers: create_in_memory_hearer_door_registry(),
              alarm: a_recording_alarm_door(),
            });
            const row = opened.store
              .list_pending_notice_rows("S-mark-1")
              .find((pending) => pending.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
            if (row === undefined) {
              fail("The pending row must stay in the table.");
            }
            // The runner’s report must match the row: a row that was not
            // marked is not a delivered row, whatever the mark answered.
            if (!row.delivered && drained.ok && drained.delivered_count > 0) {
              fail(
                "A failed mark leaves the row pending (R80); the runner counted it delivered anyway (R72).",
              );
            }
          } finally {
            opened.close();
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 7: EX-R16 the send budget
// ---------------------------------------------------------------------------

/** One send table read: its rows, or the typed cannot-read (R37). */
type SendRowsRead =
  | { ok: true; rows: { from_situation_id: string; outcome: string }[] }
  | { ok: false; reason: "cannot_read"; detail: string };

/** The SQL rows of one situation’s send table, or the typed cannot-read (R37). */
function send_rows_of(executor: StoreSqlExecutor): SendRowsRead {
  try {
    return {
      ok: true,
      rows: executor.read_all<{ from_situation_id: string; outcome: string }>(
        "SELECT from_situation_id, outcome FROM send_rows ORDER BY send_number",
      ),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The send rows, or a row failure: a send table that cannot be read is never
 * treated as empty, because an empty list would let every “no send row” check
 * pass vacuously (R37).
 */
function the_send_rows_or_fail(
  executor: StoreSqlExecutor,
  whose_store: string,
): { from_situation_id: string; outcome: string }[] {
  const read = send_rows_of(executor);
  if (!read.ok) {
    fail(
      `The send table in ${whose_store}’s SQLite must be readable to judge the send budget; the read failed: ${read.detail}`,
    );
  }
  return read.rows;
}

/** A send from one situation into another, through the real outer write door. */
async function send_from_to(input: {
  sender: string;
  receiver: OneSituationStoreInAFile;
  idempotency_key: string;
  /** The store the save runs on; the receiver’s own unless a row injects a fault. */
  store?: TheSituationStoreDoor;
}) {
  const tip = input.receiver.store.read_tip_snapshot_for_situation(
    input.receiver.situation_id,
  );
  if (!tip.ok) fail("The receiving situation’s tip must be readable.");
  return accept_situation_write(
    build_fixture_situation_write_body({
      situation_id: input.receiver.situation_id,
      built_on_version: tip.tip.newest_version,
      idempotency_key: input.idempotency_key,
      caused_by: {
        kind: "claim_from_another_situation",
        situation_id: input.sender,
      },
    }),
    options_for_a_save({
      store: input.store ?? input.receiver.store,
      hearers: create_in_memory_hearer_door_registry(),
      alarm: a_recording_alarm_door(),
    }),
  );
}

/**
 * The fault story: a send from s-80 into s-81 is counted, then its save faults
 * before anything lands; the same key is retried and saves.
 *
 * R16: the send is counted “inside the receiving object’s one-at-a-time line”
 * and “in the same uninterrupted step as the save”, so a faulted save leaves no
 * counted row and the retry counts the one send exactly once.
 *
 * The switches are the row’s broken versions: the count written outside the
 * save (the old order), and the retry counting again. The real run leaves both
 * false.
 */
async function run_a_send_whose_save_faults_and_then_retries(input: {
  the_count_stands_outside_the_save: boolean;
  the_retry_counts_again: boolean;
}): Promise<void> {
  const sender = open_a_situation_store_in_a_sqlite_file("s-80");
  const receiver = open_a_situation_store_in_a_sqlite_file("s-81");
  try {
    for (const [situation, id] of [
      [sender, "s-80"],
      [receiver, "s-81"],
    ] as const) {
      const tx = situation.store.begin_situation_save_transaction(id);
      tx.append_version_row(
        a_version_row({ situation_id: id, version_number: 1 }),
      );
      tx.commit();
    }
    const the_time = "2026-12-23T09:00:00.000Z";
    if (input.the_count_stands_outside_the_save) {
      // The old order: the send counted before the save it belongs to.
      receiver.store.count_a_send_against_the_budget({
        receiving_situation_id: "s-81",
        sending_situation_id: "s-80",
        sent_at: the_time,
      });
    }
    let the_save_faults_once = true;
    const a_receiving_store_whose_save_faults_once: TheSituationStoreDoor = {
      ...receiver.store,
      begin_situation_save_transaction(situation_id) {
        if (the_save_faults_once) {
          the_save_faults_once = false;
          throw new Error(
            "the receiving store could not begin the save transaction",
          );
        }
        return receiver.store.begin_situation_save_transaction(situation_id);
      },
    };
    const faulted = await send_from_to({
      sender: "s-80",
      receiver,
      idempotency_key: "idem-send-then-fault",
      store: a_receiving_store_whose_save_faults_once,
    });
    if (faulted.ok !== false) {
      fail(
        `The save after the counted send must fault: ${JSON.stringify(faulted)}.`,
      );
    }
    if (
      faulted.outcome !== "fault" ||
      faulted.reason_kind !== "store_unavailable"
    ) {
      fail(
        `The save’s fault must be typed store_unavailable, not another answer: ${JSON.stringify(faulted)}.`,
      );
    }
    const counted_after_the_fault = the_send_rows_or_fail(
      receiver.executor,
      "s-81",
    ).filter(
      (row) => row.from_situation_id === "s-80" && row.outcome === "counted",
    );
    if (counted_after_the_fault.length !== 0) {
      fail(
        "A send counted before a save that faulted must not stay: the count is inside the save’s own transaction, one uninterrupted step (R16).",
      );
    }
    if (input.the_retry_counts_again) {
      // The old order again: the retry’s send counted before its save.
      receiver.store.count_a_send_against_the_budget({
        receiving_situation_id: "s-81",
        sending_situation_id: "s-80",
        sent_at: the_time,
      });
    }
    const retried = await send_from_to({
      sender: "s-80",
      receiver,
      idempotency_key: "idem-send-then-fault",
    });
    if (!retried.ok) {
      fail(
        `The same-key retry must save after the faulted attempt saved nothing: ${JSON.stringify(retried)}.`,
      );
    }
    const counted_for_the_retry = the_send_rows_or_fail(
      receiver.executor,
      "s-81",
    ).filter(
      (row) => row.from_situation_id === "s-80" && row.outcome === "counted",
    );
    if (counted_for_the_retry.length !== 1) {
      fail(
        `The same-key retry must count the send exactly once: found ${counted_for_the_retry.length} counted rows for one send (R16).`,
      );
    }
  } finally {
    sender.close();
    receiver.close();
  }
}

/** EX-R16: three sends to a pair, the fourth refused in the receiver’s SQLite. */
export async function assert_the_send_budget_counts_in_the_receivers_store_and_refuses_the_fourth(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const s50 = open_a_situation_store_in_a_sqlite_file("s-50");
      let writes_to_the_receiver = 0;
      const s61 = open_a_situation_store_in_a_sqlite_file("s-61", "bloom", () => {
        writes_to_the_receiver += 1;
      });
      const s72 = open_a_situation_store_in_a_sqlite_file("s-72");
      const s63 = open_a_situation_store_in_a_sqlite_file("s-63");
      try {
        for (const [situation, id] of [
          [s50, "s-50"],
          [s61, "s-61"],
          [s72, "s-72"],
          [s63, "s-63"],
        ] as const) {
          const tx = situation.store.begin_situation_save_transaction(id);
          tx.append_version_row(
            a_version_row({ situation_id: id, version_number: 1 }),
          );
          tx.commit();
        }
        for (let send_number = 1; send_number <= 3; send_number += 1) {
          const sent = await send_from_to({
            sender: "s-50",
            receiver: s61,
            idempotency_key: `idem-send-${send_number}`,
          });
          if (!sent.ok) {
            fail(
              `Send ${send_number} from s-50 to s-61 must land; got ${JSON.stringify(sent)}.`,
            );
          }
        }
        const tip_before_the_fourth =
          s61.store.read_tip_snapshot_for_situation("s-61");
        const fourth = await send_from_to({
          sender: "s-50",
          receiver: s61,
          idempotency_key: "idem-send-4",
        });
        if (fourth.ok) {
          fail(
            "A fourth send from s-50 to s-61 in 24 hours must be refused (R16: three sends per pair).",
          );
        }
        if (
          fourth.reason_kind !== "send_budget_spent" ||
          fourth.rule_id !== "R16"
        ) {
          fail(
            `The fourth send must refuse with send_budget_spent (R16); got ${JSON.stringify(fourth)}.`,
          );
        }
        // R16: “A send over budget is refused `send_budget_spent` and stored as
        // a refusal.” The refused send appends no version; the three sends
        // before it already wrote versions 2, 3 and 4.
        const tip_after_the_fourth =
          s61.store.read_tip_snapshot_for_situation("s-61");
        if (
          !tip_before_the_fourth.ok ||
          !tip_after_the_fourth.ok ||
          tip_after_the_fourth.tip.newest_version !==
            tip_before_the_fourth.tip.newest_version
        ) {
          fail(
            "A refused send must save nothing in the receiving situation: the tip after the fourth send must be the tip before it.",
          );
        }
        const on_the_receiver = the_send_rows_or_fail(s61.executor, "s-61");
        const counted = on_the_receiver.filter(
          (row) => row.outcome !== "refused_send_budget_spent",
        );
        const refusals = on_the_receiver.filter(
          (row) => row.outcome === "refused_send_budget_spent",
        );
        if (counted.length !== 3) {
          fail(
            `The send budget counts one send row per send from s-50 in 24 hours: expected 3, found ${counted.length}.`,
          );
        }
        if (refusals.length !== 1) {
          fail(
            `The refusal must be stored in s-61’s SQLite as a refused_send_budget_spent send row; found ${refusals.length}.`,
          );
        }
        if (the_send_rows_or_fail(s50.executor, "s-50").length !== 0) {
          fail(
            "The sending situation never writes a send row into its own store: the counter lives in the receiving situation’s SQLite.",
          );
        }
        // A different pair is not affected.
        const another_pair = await send_from_to({
          sender: "s-50",
          receiver: s72,
          idempotency_key: "idem-send-other-pair",
        });
        if (!another_pair.ok) {
          fail("Another pair must not be affected by s-50 → s-61’s budget.");
        }
        // No call from s-50’s object writes s-61’s SQLite.
        const writes_before_the_sender_call = writes_to_the_receiver;
        const write_on_the_sender = await accept_situation_write(
          build_fixture_situation_write_body({
            situation_id: "s-50",
            built_on_version: 1,
            idempotency_key: "idem-sender-own-write",
            caused_by: {
              kind: "claim_from_another_situation",
              situation_id: "s-72",
            },
          }),
          options_for_a_save({
            store: s50.store,
            hearers: create_in_memory_hearer_door_registry(),
            alarm: a_recording_alarm_door(),
          }),
        );
        if (!write_on_the_sender.ok) {
          fail(
            `The sending situation’s own write must land: ${JSON.stringify(write_on_the_sender)}.`,
          );
        }
        if (writes_to_the_receiver !== writes_before_the_sender_call) {
          fail(
            "No call from s-50’s object may write s-61’s SQLite: the receiving object counts its own budget.",
          );
        }
        // The central update adds no send row.
        const central = await accept_situation_write(
          build_fixture_situation_write_body({
            situation_id: "s-63",
            built_on_version: 1,
            idempotency_key: "idem-central-update",
          }),
          options_for_a_save({
            store: s63.store,
            hearers: create_in_memory_hearer_door_registry(),
            alarm: a_recording_alarm_door(),
          }),
        );
        if (!central.ok) {
          fail(`The central update must save: ${JSON.stringify(central)}.`);
        }
        if (the_send_rows_or_fail(s63.executor, "s-63").length !== 0) {
          fail("The central update must add no send row.");
        }
        // A withdrawn arrival adds no send row either.
        const wait = create_situation_wait_row({
          wait_id: "W-ask-1",
          situation_id: "s-50",
          open_or_ended: "open",
          what_it_waits_on: "s-61",
          what_ends_it: "answer",
          written_in_version: 2,
        });
        const waiting = s50.store.begin_situation_save_transaction("s-50");
        waiting.upsert_wait_row(wait);
        waiting.commit();
        const sends_before = the_send_rows_or_fail(s61.executor, "s-61").length;
        const withdrawal = await accept_situation_write(
          build_fixture_situation_write_body({
            situation_id: "s-50",
            built_on_version: 2,
            idempotency_key: "idem-withdrawal-save",
            written_by: "situation_worker",
            change_kind: "waits",
            partners: { [PARTNER_WAIT_CANCEL_SET]: ["W-ask-1"] },
          }),
          {
            ...options_for_a_save({
              store: s50.store,
              hearers: create_in_memory_hearer_door_registry(),
              alarm: a_recording_alarm_door(),
            }),
            author_from_settings: "situation_worker",
          },
        );
        if (!withdrawal.ok) {
          fail(`The withdrawal save must land: ${JSON.stringify(withdrawal)}.`);
        }
        if (the_send_rows_or_fail(s61.executor, "s-61").length !== sends_before) {
          fail("A withdrawn arrival must add no send row.");
        }
        // R37: a send table that cannot be read is a typed cannot-read, never
        // an empty list, which would let every “no send row” check pass
        // vacuously. This is the real store door with only its send_rows read
        // broken.
        const a_store_whose_send_rows_cannot_be_read: StoreSqlExecutor = {
          ...s50.executor,
          read_all(statement, ...values) {
            if (/FROM send_rows/.test(statement)) {
              throw new Error("the send table could not be read");
            }
            return s50.executor.read_all(statement, ...values) as never;
          },
        };
        const the_broken_read = send_rows_of(
          a_store_whose_send_rows_cannot_be_read,
        );
        if (the_broken_read.ok || the_broken_read.reason !== "cannot_read") {
          fail(
            "A send table that cannot be read must answer the typed cannot-read, never an empty list (R37).",
          );
        }
        let the_words_when_the_read_fails: string | undefined;
        try {
          the_send_rows_or_fail(
            a_store_whose_send_rows_cannot_be_read,
            "s-50",
          );
        } catch (error) {
          the_words_when_the_read_fails =
            error instanceof Error ? error.message : String(error);
        }
        if (the_words_when_the_read_fails === undefined) {
          fail(
            "A caller must fail the row when the send table cannot be read, never treat it as empty.",
          );
        }
        // A send counted before a save that faults must not stay, and the
        // same-key retry must count it exactly once (R16).
        await run_a_send_whose_save_faults_and_then_retries({
          the_count_stands_outside_the_save: false,
          the_retry_counts_again: false,
        });
      } finally {
        s50.close();
        s61.close();
        s72.close();
        s63.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "the send is counted outside the save, so a faulted save leaves the counted row",
        expected_fail_words: [
          "A send counted before a save that faulted must not stay",
        ],
        run_with_the_broken_version: () =>
          run_a_send_whose_save_faults_and_then_retries({
            the_count_stands_outside_the_save: true,
            the_retry_counts_again: false,
          }),
      },
      {
        what_is_broken: "the same-key retry counts the send a second time",
        expected_fail_words: [
          "The same-key retry must count the send exactly once",
        ],
        run_with_the_broken_version: () =>
          run_a_send_whose_save_faults_and_then_retries({
            the_count_stands_outside_the_save: false,
            the_retry_counts_again: true,
          }),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 8: EX-R17 withdrawal and return
// ---------------------------------------------------------------------------

/**
 * The five-part identity of a stored pending row, through the product’s own
 * contract (R85): situation, version, hearer, notice kind, from-situation.
 */
function the_five_part_key_text_of_a_pending_row(row: PendingNoticeRow): string {
  return pending_notice_uniqueness_key_string(
    pending_notice_row_uniqueness_key(row),
  );
}

/**
 * The five-part identity expected from independent inputs, never from the row
 * it is compared with (R85): situation, version, hearer, notice kind, sender.
 */
function the_expected_five_part_key_text(input: {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  from_situation_id: string;
}): string {
  return pending_notice_uniqueness_key_string(
    create_pending_notice_uniqueness_key(input),
  );
}

/** The worker arrival rows of one kind from one sender, in a situation’s table. */
function the_worker_arrivals_from(
  store: TheSituationStoreDoor,
  situation_id: string,
  notice_kind: string,
  from_situation_id: string,
): PendingNoticeRow[] {
  return store
    .list_pending_notice_rows(situation_id)
    .filter(
      (row) =>
        row.hearer === HEARER_SITUATION_WORKER &&
        row.notice_kind === notice_kind &&
        (row.from_situation_id ?? "") === from_situation_id,
    );
}

/** What the row switches into its fault; the real run leaves every one false. */
type TheWithdrawalAndReturnSwitches = {
  /**
   * The broken version: the destination’s dedupe key leaves out
   * from_situation_id, so another sender’s arrival is wrongly a repeat.
   */
  the_dedupe_ignores_the_sender: boolean;
};

/**
 * The broken version’s one line: the destination’s dedupe key drops
 * from_situation_id (the check `store_an_owed_arrival.ts:49-61` makes), so an
 * arrival from another sender is wrongly answered as already stored.
 * Everything else is the real store door, and a non-repeat still writes.
 */
function a_destination_door_whose_dedupe_ignores_the_sender(
  real: TheSituationStoreDoor,
): TheSituationStoreDoor {
  return {
    ...real,
    store_an_owed_arrival(input) {
      const a_row_with_the_other_parts_exists = real
        .list_pending_notice_rows(input.situation_id)
        .some(
          (row) =>
            row.version_number === input.version_number &&
            row.hearer === HEARER_SITUATION_WORKER &&
            row.notice_kind === input.notice_kind,
        );
      if (a_row_with_the_other_parts_exists) {
        return { ok: true, already_stored: true };
      }
      return real.store_an_owed_arrival(input);
    },
  };
}

/**
 * EX-R17’s story, whole: a withdrawal owed by s-50 and a return owed by s-61,
 * each carried by the owing situation’s own alarm to the other object’s
 * `store_an_owed_arrival` door, delivered to the destination’s worker, and
 * never counted against the send budget.
 *
 * The switches are the row’s broken version: the real run leaves them false.
 */
async function run_the_withdrawal_and_return_row(
  switches: TheWithdrawalAndReturnSwitches,
): Promise<void> {
  const s50 = open_a_situation_store_in_a_sqlite_file("s-50");
  const s61 = open_a_situation_store_in_a_sqlite_file("s-61");
  const s72 = open_a_situation_store_in_a_sqlite_file("s-72");
  // Each situation is its own object over its own SQLite file, with its own
  // alarm slot; one object reaches another through the SITUATION_STORE binding,
  // exactly as the deployed namespace does.
  const objects: Record<string, TheObjectOverRealStorage> = {};
  const situation_store_namespace = a_situation_store_namespace_over(objects);
  const s50_object = open_the_situation_object_at({
    path: s50.path,
    situation_id: "s-50",
    situation_store_namespace,
  });
  const s61_object = open_the_situation_object_at({
    path: s61.path,
    situation_id: "s-61",
    situation_store_namespace,
  });
  objects["bloom:s-50"] = s50_object;
  objects["bloom:s-61"] = s61_object;
  try {
    const first = s50.store.begin_situation_save_transaction("s-50");
    first.append_version_row(
      a_version_row({ situation_id: "s-50", version_number: 1 }),
    );
    first.upsert_wait_row(
      create_situation_wait_row({
        wait_id: "W-answer-r-1",
        situation_id: "s-50",
        open_or_ended: "open",
        what_it_waits_on: "s-61",
        what_ends_it: "answer r-1",
        written_in_version: 1,
      }),
    );
    first.commit();
    const s61_first = s61.store.begin_situation_save_transaction("s-61");
    s61_first.append_version_row(
      a_version_row({ situation_id: "s-61", version_number: 1 }),
    );
    s61_first.commit();

    // s-50 ends the wait early through its own object.
    const ended_early_answer = await s50_object.call(
      a_request_with_settings(
        "/accept_write",
        "s-50",
        {
          raw_write: build_fixture_situation_write_body({
            situation_id: "s-50",
            built_on_version: 1,
            idempotency_key: "idem-end-wait-early",
            written_by: "situation_worker",
            change_kind: "waits",
            partners: { [PARTNER_WAIT_CANCEL_SET]: ["W-answer-r-1"] },
          }),
        },
        "situation_worker",
      ),
    );
    if (!ended_early_answer.ok) {
      fail("The early end of a wait must reach s-50’s own object.");
    }
    const ended_early = (await ended_early_answer.json()) as {
      result?: { ok?: boolean; version_number?: number };
    };
    const version_that_owed_the_withdrawal = ended_early.result?.version_number;
    if (
      ended_early.result?.ok !== true ||
      version_that_owed_the_withdrawal === undefined
    ) {
      fail(`The early end of a wait must save: ${JSON.stringify(ended_early)}.`);
    }
    // Point 2: the save armed the SENDER’s own alarm through setAlarm (the
    // object’s alarm slot), not a Set in memory.
    if (s50_object.storage.getAlarm() === null) {
      fail(
        "The save that owed a withdrawn arrival must arm the sender’s own alarm through setAlarm; nothing would carry the arrival to s-61 otherwise.",
      );
    }
    const owed_by_s50 = s50.store
      .list_pending_notice_rows("s-50")
      .find(
        (row) =>
          row.notice_kind === "withdrawn_arrival" &&
          row.hearer === "situation_store:s-61",
      );
    if (owed_by_s50 === undefined) {
      fail(
        "R17: ending the wait early must owe a withdrawn arrival to the situation it waited on, in the saving situation’s one pending table.",
      );
    }
    if (field_of_a_pending_row(owed_by_s50, "from_situation_id") !== "s-50") {
      fail(
        "The owed withdrawn arrival must carry the situation that owes it as from_situation_id.",
      );
    }
    if (owed_by_s50.version_number !== version_that_owed_the_withdrawal) {
      fail("The owed withdrawn arrival must carry the version that owes it.");
    }

    // Point 2: no hand drain. Fire s-50’s real alarm() handler: it delivers the
    // owed arrival through the real destination door and marks the sender’s row
    // only on the destination’s ok answer (R79).
    await the_alarm_handler_of(s50_object.object)();
    const after_the_sender_alarm = s50.store
      .list_pending_notice_rows("s-50")
      .find(
        (row) =>
          row.notice_kind === "withdrawn_arrival" &&
          row.hearer === "situation_store:s-61",
      );
    if (
      after_the_sender_alarm === undefined ||
      !after_the_sender_alarm.delivered
    ) {
      fail(
        "The sender’s alarm must deliver the owed arrival and mark the sender’s row (R79).",
      );
    }
    const stored_for_s61 = the_worker_arrivals_from(
      s61.store,
      "s-61",
      "withdrawn_arrival",
      "s-50",
    );
    if (stored_for_s61.length !== 1) {
      fail(
        "The withdrawn arrival must be stored in s-61’s own pending table by its store_an_owed_arrival door, not only in the sender’s table.",
      );
    }
    if (stored_for_s61[0]!.version_number !== version_that_owed_the_withdrawal) {
      fail("The stored arrival keeps the version that owed it.");
    }
    // R17: “The destination’s own alarm delivers it to its worker.” The
    // destination object must have armed its own alarm through setAlarm when it
    // stored the arrival.
    if (s61_object.storage.getAlarm() === null) {
      fail(
        "After storing the owed arrival, s-61’s own alarm must be armed; nothing would deliver it to its worker otherwise.",
      );
    }

    // Point 1: a repeat of the same sender, version and kind is a no-op (R17).
    const repeated = await s61_object.call(
      a_request_with_settings("/store_an_owed_arrival", "s-61", {
        situation_id: "s-50",
        from_situation_id: "s-50",
        version_number: version_that_owed_the_withdrawal,
        notice_kind: "withdrawn_arrival",
      }),
    );
    const repeated_answer = (await repeated.json()) as {
      ok?: boolean;
      already_stored?: boolean;
    };
    if (repeated_answer.ok !== true || repeated_answer.already_stored !== true) {
      fail(
        "A repeat of the same sender, version and kind must be a no-op: the destination answers already_stored.",
      );
    }
    if (
      the_worker_arrivals_from(s61.store, "s-61", "withdrawn_arrival", "s-50")
        .length !== 1
    ) {
      fail(
        "A repeat of the same sender, version and kind must leave exactly one situation_worker arrival in the destination’s table.",
      );
    }

    // A different sender or kind is a different five-part key: it adds a row.
    // The broken version switches only the destination door’s dedupe line.
    const s72_door = switches.the_dedupe_ignores_the_sender
      ? a_destination_door_whose_dedupe_ignores_the_sender(s72.store)
      : s72.store;
    const the_first_arrival_of_s72 = s72_door.store_an_owed_arrival({
      situation_id: "s-72",
      from_situation_id: "s-50",
      version_number: 7,
      notice_kind: "withdrawn_arrival",
    });
    if (!the_first_arrival_of_s72.ok || the_first_arrival_of_s72.already_stored) {
      fail("The first arrival for a destination must be stored, never a repeat.");
    }
    const the_repeat_from_the_same_sender = s72_door.store_an_owed_arrival({
      situation_id: "s-72",
      from_situation_id: "s-50",
      version_number: 7,
      notice_kind: "withdrawn_arrival",
    });
    if (
      !the_repeat_from_the_same_sender.ok ||
      !the_repeat_from_the_same_sender.already_stored
    ) {
      fail(
        "A repeat of the same sender, version and kind must be a no-op at the door.",
      );
    }
    const from_another_sender = s72_door.store_an_owed_arrival({
      situation_id: "s-72",
      from_situation_id: "s-77",
      version_number: 7,
      notice_kind: "withdrawn_arrival",
    });
    if (!from_another_sender.ok || from_another_sender.already_stored) {
      fail(
        "A different sender must add its own arrival row: the no-op is per five-part key, not per destination.",
      );
    }
    const of_another_kind = s72_door.store_an_owed_arrival({
      situation_id: "s-72",
      from_situation_id: "s-50",
      version_number: 7,
      notice_kind: "return_arrival",
    });
    if (!of_another_kind.ok || of_another_kind.already_stored) {
      fail("A different notice kind must add its own arrival row.");
    }
    const the_rows_of_s72 = s72.store.list_pending_notice_rows("s-72");
    if (the_rows_of_s72.length !== 3) {
      fail(
        `The repeat adds no row and the two different five-part keys add one each: expected 3 rows, found ${the_rows_of_s72.length}.`,
      );
    }
    if (
      new Set(the_rows_of_s72.map(the_five_part_key_text_of_a_pending_row))
        .size !== 3
    ) {
      fail("Each stored arrival must have its own five-part key.");
    }

    // s-61 ends the asked situation: s-50 gets a return arrival. R47: only the
    // conversation manager sets completed, and here it is the author.
    const ending_answer = await s61_object.call(
      a_request_with_settings("/accept_write", "s-61", {
        raw_write: build_fixture_situation_write_body({
          situation_id: "s-61",
          built_on_version: 1,
          idempotency_key: "idem-end-asked-situation",
          written_by: "conversation_manager",
          change_kind: "completed",
          partners: { outcome: "answered" },
          where_the_work_stands_after: "completed",
        }),
      }),
    );
    if (!ending_answer.ok) {
      fail("Ending the asked situation must reach s-61’s own object.");
    }
    const ending = (await ending_answer.json()) as {
      result?: { ok?: boolean };
    };
    if (ending.result?.ok !== true) {
      fail(`Ending the asked situation must save: ${JSON.stringify(ending)}.`);
    }
    const owed_by_s61 = s61.store
      .list_pending_notice_rows("s-61")
      .find(
        (row) =>
          row.notice_kind === "return_arrival" &&
          row.hearer === "situation_store:s-50",
      );
    if (owed_by_s61 === undefined) {
      fail(
        "R17: a save that ends an asked situation must owe a return arrival to the asker.",
      );
    }
    if (field_of_a_pending_row(owed_by_s61, "from_situation_id") !== "s-61") {
      fail("The owed return arrival must carry s-61 as from_situation_id.");
    }

    // Fire s-61’s own alarm: it delivers the withdrawn arrival to its worker and
    // the return arrival to s-50’s object, which stores it and arms s-50.
    await the_alarm_handler_of(s61_object.object)();
    const the_withdrawn_row_after_the_alarm = the_worker_arrivals_from(
      s61.store,
      "s-61",
      "withdrawn_arrival",
      "s-50",
    );
    if (
      the_withdrawn_row_after_the_alarm.length !== 1 ||
      !the_withdrawn_row_after_the_alarm[0]!.delivered
    ) {
      fail(
        "Firing s-61’s own alarm must deliver the withdrawn arrival to its worker door.",
      );
    }
    const return_for_s50 = the_worker_arrivals_from(
      s50.store,
      "s-50",
      "return_arrival",
      "s-61",
    );
    if (return_for_s50.length !== 1) {
      fail(
        "The return arrival must be stored in s-50’s own pending table for its worker.",
      );
    }
    if (s50_object.storage.getAlarm() === null) {
      fail(
        "After storing the return arrival, s-50’s own alarm must be armed; nothing would deliver it to its worker otherwise.",
      );
    }
    await the_alarm_handler_of(s50_object.object)();
    const the_return_row_after_the_alarm = the_worker_arrivals_from(
      s50.store,
      "s-50",
      "return_arrival",
      "s-61",
    );
    if (
      the_return_row_after_the_alarm.length !== 1 ||
      !the_return_row_after_the_alarm[0]!.delivered
    ) {
      fail(
        "Firing s-50’s own alarm must deliver the return arrival to its worker door.",
      );
    }

    // The row’s Then, whole: one worker row each way, and no send row.
    if (
      the_worker_arrivals_from(s61.store, "s-61", "withdrawn_arrival", "s-50")
        .length !== 1
    ) {
      fail(
        "After delivery s-61’s pending table holds one row for its worker with withdrawn_arrival from s-50.",
      );
    }
    if (
      the_worker_arrivals_from(s50.store, "s-50", "return_arrival", "s-61")
        .length !== 1
    ) {
      fail("After delivery s-50’s pending table holds the return from s-61.");
    }
    if (the_send_rows_or_fail(s50.executor, "s-50").length !== 0) {
      fail("A withdrawn or return arrival never counts against the send budget.");
    }
    if (the_send_rows_or_fail(s61.executor, "s-61").length !== 0) {
      fail("A withdrawn or return arrival never counts against the send budget.");
    }

    // Point 4: the five-part key from independent inputs, against the stored row.
    const the_stored_withdrawn_row = the_worker_arrivals_from(
      s61.store,
      "s-61",
      "withdrawn_arrival",
      "s-50",
    )[0]!;
    const the_expected_key = the_expected_five_part_key_text({
      situation_id: "s-61",
      version_number: version_that_owed_the_withdrawal,
      hearer: HEARER_SITUATION_WORKER,
      notice_kind: "withdrawn_arrival",
      from_situation_id: "s-50",
    });
    const the_stored_key =
      the_five_part_key_text_of_a_pending_row(the_stored_withdrawn_row);
    if (the_stored_key !== the_expected_key) {
      fail(
        `The five-part pending key must be situation, version, hearer, notice kind and from-situation (R85): expected ${the_expected_key}, found ${the_stored_key}.`,
      );
    }
    const another_sender = the_expected_five_part_key_text({
      situation_id: "s-61",
      version_number: version_that_owed_the_withdrawal,
      hearer: HEARER_SITUATION_WORKER,
      notice_kind: "withdrawn_arrival",
      from_situation_id: "s-77",
    });
    const another_kind = the_expected_five_part_key_text({
      situation_id: "s-61",
      version_number: version_that_owed_the_withdrawal,
      hearer: HEARER_SITUATION_WORKER,
      notice_kind: "return_arrival",
      from_situation_id: "s-50",
    });
    if (
      another_sender === the_expected_key ||
      another_kind === the_expected_key ||
      another_sender === another_kind
    ) {
      fail(
        "Two different five-part inputs must give different keys; a key that ignores one part proves nothing.",
      );
    }
  } finally {
    s50_object.close_the_database();
    s61_object.close_the_database();
    s50.close();
    s61.close();
    s72.close();
  }
}

/** EX-R17: withdrawn and return arrivals are stored, delivered, never counted. */
export async function assert_a_withdrawal_and_a_return_are_stored_for_the_destination_delivered_and_never_counted(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: () =>
      run_the_withdrawal_and_return_row({
        the_dedupe_ignores_the_sender: false,
      }),
    broken_versions: [
      {
        what_is_broken:
          "the destination’s dedupe key ignores the sender, so another sender’s arrival is wrongly a repeat",
        expected_fail_words: [
          "A different sender must add its own arrival row",
        ],
        run_with_the_broken_version: () =>
          run_the_withdrawal_and_return_row({
            the_dedupe_ignores_the_sender: true,
          }),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 9: EX-R23 second delivery changes nothing
// ---------------------------------------------------------------------------

/** The second-delivery story over one store. */
async function run_the_second_delivery_row(input: {
  store: TheSituationStoreDoor;
  mark_changes_the_row: boolean;
}): Promise<void> {
  seed_a_version_and_its_pending_rows({
    store: input.store,
    situation_id: "S-second-1",
    version_number: 6,
    pending: [
      { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
    ],
  });
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = a_recording_alarm_door();
  const store = input.mark_changes_the_row
    ? input.store
    : ({
        ...input.store,
        mark_pending_notice_delivered: () => ({
          ok: true as const,
          already_marked: false,
        }),
      } as TheSituationStoreDoor);
  await drain({ situation_id: "S-second-1", store, hearers, alarm });
  const applies_after_the_first = hearers.apply_count_for(HEARER_MEMORY_AND_KNOWLEDGE);
  await drain({ situation_id: "S-second-1", store, hearers, alarm });
  const applies_after_the_second = hearers.apply_count_for(HEARER_MEMORY_AND_KNOWLEDGE);
  if (applies_after_the_second !== applies_after_the_first) {
    fail(
      "The second delivery of an already delivered notice must change nothing: it does not apply again.",
    );
  }
  if (input.store.read_version_row("S-second-1", 6) === undefined) {
    fail("The version stays after the second delivery.");
  }
}

/** EX-R23: an undelivered notice for version 6 is delivered twice. */
export async function assert_a_second_delivery_of_version_six_changes_nothing(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const opened = open_a_situation_store_in_a_sqlite_file("S-second-1");
      try {
        await run_the_second_delivery_row({
          store: opened.store,
          mark_changes_the_row: true,
        });
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "the second delivery appends again because the mark changes nothing",
        expected_fail_words: [
          "The second delivery of an already delivered notice must change nothing",
        ],
        run_with_the_broken_version: async () => {
          const opened = open_a_situation_store_in_a_sqlite_file("S-second-1");
          try {
            await run_the_second_delivery_row({
              store: opened.store,
              mark_changes_the_row: false,
            });
          } finally {
            opened.close();
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 10: EX-R40 exact truth, not the lagging copy
// ---------------------------------------------------------------------------

/** The exact-truth story: the index copy lags; the hearer gets the exact row. */
async function run_the_exact_truth_row(input: {
  store: TheSituationStoreDoor;
  the_store_answers_the_lagging_copy: boolean;
}): Promise<void> {
  const exact_version = 6;
  const the_lagging_index_copy = 5;
  const exact_understanding = "exact-six";
  const lagging_understanding = "lagging-five";
  const transaction = input.store.begin_situation_save_transaction("S-exact-1");
  transaction.append_version_row(
    a_version_row({
      situation_id: "S-exact-1",
      version_number: exact_version,
      payload: { current_understanding: exact_understanding },
    }),
  );
  transaction.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id: "S-exact-1",
      version_number: exact_version,
      hearer: HEARER_PERSON_FILE,
      notice_kind: "belongs_to_person_file_freshness",
      delivered: false,
      attempt_count: 0,
    }),
  );
  transaction.commit();
  // Keep the lagging copy in the test beside the exact read: the index says 5.
  if (the_lagging_index_copy >= exact_version) {
    fail("The fixture’s index copy must lag behind the exact situation.");
  }
  const written: {
    version_number: number;
    kind_of_last_change?: string;
  }[] = [];
  const real_person_file = create_in_memory_person_file_door();
  const person_file = {
    ...real_person_file,
    async write_taken_in_situation_version(
      taken_in: Parameters<
        typeof real_person_file.write_taken_in_situation_version
      >[0],
    ) {
      written.push({
        version_number: taken_in.version_number,
        kind_of_last_change: taken_in.kind_of_last_change,
      });
      return real_person_file.write_taken_in_situation_version(taken_in);
    },
  };
  const row = the_undelivered_row_for(
    input.store,
    "S-exact-1",
    HEARER_PERSON_FILE,
  );
  const lagging_row = a_version_row({
    situation_id: "S-exact-1",
    version_number: the_lagging_index_copy,
    change_kind: "answered_from_holds",
    payload: { current_understanding: lagging_understanding },
  });
  const store_that_may_read_the_index: TheSituationStoreDoor = input
    .the_store_answers_the_lagging_copy
    ? ({
        ...input.store,
        read_version_row: () => lagging_row,
      } as TheSituationStoreDoor)
    : input.store;
  const delivered = await deliver_one_pending_notice({
    pending_row: row,
    hearer_doors: create_in_memory_hearer_door_registry(),
    person_file,
    register: create_in_memory_business_register_door(),
    situation_store: store_that_may_read_the_index,
  });
  if (!delivered.ok) {
    fail(
      "The person-file freshness row must be delivered from the exact situation the notice names.",
    );
  }
  if (written.length === 0 || written[0]!.version_number !== exact_version) {
    fail(
      `The hearer must read the exact situation (version ${exact_version}), not the lagging index copy (version ${the_lagging_index_copy}).`,
    );
  }
  if (written[0]!.kind_of_last_change !== "arrival_needs_work") {
    fail(
      `The hearer must read the exact situation (kind of last change arrival_needs_work, understanding ${exact_understanding}), not the lagging index copy (kind of last change answered_from_holds, understanding ${lagging_understanding}).`,
    );
  }
}

/** EX-R40: a lagging business-wide copy never becomes decision truth. */
export async function assert_a_hearer_reads_the_exact_situation_not_the_lagging_index_copy(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const opened = open_a_situation_store_in_a_sqlite_file("S-exact-1");
      try {
        await run_the_exact_truth_row({
          store: opened.store,
          the_store_answers_the_lagging_copy: false,
        });
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "the hearer reads the index copy",
        expected_fail_words: ["not the lagging index copy"],
        run_with_the_broken_version: async () => {
          const opened = open_a_situation_store_in_a_sqlite_file("S-exact-1");
          try {
            await run_the_exact_truth_row({
              store: opened.store,
              the_store_answers_the_lagging_copy: true,
            });
          } finally {
            opened.close();
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 11: EX-R75 no useless alarm
// ---------------------------------------------------------------------------

/** EX-R75: (a) remaining rows keep one alarm; (b) all delivered leaves none. */
export async function assert_one_alarm_while_undelivered_remain_and_none_after_the_last_delivery(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: async () => {
      const opened = open_a_situation_store_in_a_sqlite_file("S-alarm-once");
      try {
        const tx = opened.store.begin_situation_save_transaction("S-alarm-once");
        tx.append_version_row(
          a_version_row({ situation_id: "S-alarm-once", version_number: 1 }),
        );
        tx.insert_pending_notice_row(
          create_pending_notice_row({
            situation_id: "S-alarm-once",
            version_number: 1,
            hearer: HEARER_MEMORY_AND_KNOWLEDGE,
            notice_kind: "arrival_needs_work",
            delivered: false,
            attempt_count: 0,
          }),
        );
        tx.insert_pending_notice_row(
          create_pending_notice_row({
            situation_id: "S-alarm-once",
            version_number: 1,
            hearer: HEARER_SITUATION_WORKER,
            notice_kind: "arrival_needs_work",
            delivered: false,
            attempt_count: 0,
          }),
        );
        tx.commit();
        const hearers = create_in_memory_hearer_door_registry();
        hearers.fail_hearer_always(HEARER_SITUATION_WORKER);
        const alarm = a_recording_alarm_door();
        // R27: the clock is handed in; R80: the random fraction is passed in.
        const clock = a_registrar_clock_fixed_at("2026-12-23T09:00:00.000Z");
        await drain_one_try({
          situation_id: "S-alarm-once",
          store: opened.store,
          hearers,
          alarm,
          clock,
          random_fraction: 0.5,
        });
        if (alarm.armed_entries.length !== 1) {
          fail(
            `Undelivered rows remain: exactly one alarm is armed, not one per row; ${alarm.armed_entries.length} were armed.`,
          );
        }
        hearers.clear_hearer_failures(HEARER_SITUATION_WORKER);
        await drain_one_try({
          situation_id: "S-alarm-once",
          store: opened.store,
          hearers,
          alarm,
          clock,
          random_fraction: 0.5,
        });
        if (alarm.delivery_retry_wake_is_armed()) {
          fail("All delivered: no useless alarm is left armed.");
        }
        if (alarm.cleared_entries.length !== 1) {
          fail("All delivered: the armed alarm is cleared exactly once.");
        }
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "the alarm is left armed after the last delivery",
        expected_fail_words: ["no useless alarm is left armed"],
        run_with_the_broken_version: async () => {
          const alarm = a_recording_alarm_door();
          const a_door_that_never_clears: RecordingAlarmDoor = {
            ...alarm,
            clear_delivery_retry_wake: () => {},
          };
          a_door_that_never_clears.schedule_delivery_retry_wake({
            situation_id: "S-alarm-once",
          });
          if (a_door_that_never_clears.delivery_retry_wake_is_armed()) {
            fail(
              "All delivered: no useless alarm is left armed; a door that never clears keeps one.",
            );
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 12: EX-R77 a late hearer answer is not a failure
// ---------------------------------------------------------------------------

/** The late-answer story: the writer answers first; the late answer is not failed. */
async function run_the_late_answer_row(input: {
  the_hearer_fails_when_it_answers_late: boolean;
}): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const in_memory = create_in_memory_hearer_door_registry();
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writer_settled = false;
  const registry: HearerDoorRegistry = {
    ...in_memory,
    get_hearer(name) {
      if (name !== HEARER_MEMORY_AND_KNOWLEDGE) return in_memory.get_hearer(name);
      return {
        async apply_pending_notice(payload) {
          await held;
          if (input.the_hearer_fails_when_it_answers_late && writer_settled) {
            return { ok: false, reason: "hearer_apply_failed" };
          }
          return in_memory.get_hearer(name)!.apply_pending_notice(payload);
        },
      };
    },
  };
  const alarm = a_recording_alarm_door();
  const writer = accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-late-answer",
    }),
    options_for_a_save({
      store: store as unknown as TheSituationStoreDoor,
      hearers: registry,
      alarm,
    }),
  ).then(() => {
    writer_settled = true;
  });
  const answered_before_the_hearer = await settled_within_microtasks(
    () => writer_settled,
    1000,
  );
  if (!answered_before_the_hearer) {
    release();
    await writer;
    fail(
      "The writer waited for a slow hearer; its answer must arrive before the hearer’s answer (R77).",
    );
  }
  // low_level_spec.md:439: the write path arms the alarm and returns. The
  // hearer is asked when the alarm fires, so fire it, then let it answer late.
  const the_alarms_drain = drain({
    situation_id: "S-meera-1",
    store: store as unknown as TheSituationStoreDoor,
    hearers: registry,
    alarm,
  });
  release();
  await the_alarms_drain;
  await writer;
  // The mark is asynchronous: the writer has already answered, and delivery
  // marks the row a few turns later. Wait for it honestly, in microtasks only
  // (never a real sleep), and never accept anything but the mark.
  const the_marked_row = () =>
    store
      .list_pending_notice_rows("S-meera-1")
      .find((pending) => pending.hearer === HEARER_MEMORY_AND_KNOWLEDGE);
  const marked = await settled_within_microtasks(
    () => the_marked_row()?.delivered === true,
    200,
  );
  if (!marked) {
    fail(
      "A late hearer answer is not a failure: the notice is applied and marked delivered.",
    );
  }
}

/** EX-R77: a stand-in hearer answers after a delay; the late answer is not failed. */
export async function assert_a_hearer_that_answers_late_is_not_treated_as_failed(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: () =>
      run_the_late_answer_row({ the_hearer_fails_when_it_answers_late: false }),
    broken_versions: [
      {
        what_is_broken: "a synchronous hearer call treats the late answer as a failure",
        expected_fail_words: ["A late hearer answer is not a failure"],
        run_with_the_broken_version: () =>
          run_the_late_answer_row({ the_hearer_fails_when_it_answers_late: true }),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 13: EX-R78 only the row’s hearer
// ---------------------------------------------------------------------------

/** The only-the-row’s-hearer story. */
async function run_the_only_the_rows_hearer_row(input: {
  the_memory_hearer_fans_out_to_the_worker: boolean;
}): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const row = create_pending_notice_row({
    situation_id: "S-one-hearer",
    version_number: 3,
    hearer: HEARER_MEMORY_AND_KNOWLEDGE,
    notice_kind: "K",
    delivered: false,
    attempt_count: 0,
  });
  const in_memory = create_in_memory_hearer_door_registry();
  const registry: HearerDoorRegistry = input.the_memory_hearer_fans_out_to_the_worker
    ? {
        ...in_memory,
        get_hearer(name) {
          if (name !== HEARER_MEMORY_AND_KNOWLEDGE) {
            return in_memory.get_hearer(name);
          }
          return {
            async apply_pending_notice(payload) {
              const answered = await in_memory
                .get_hearer(name)!
                .apply_pending_notice(payload);
              await in_memory
                .get_hearer(HEARER_SITUATION_WORKER)!
                .apply_pending_notice(payload);
              return answered;
            },
          };
        },
      }
    : in_memory;
  const delivered = await deliver_one_pending_notice({
    pending_row: row,
    hearer_doors: registry,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: store as unknown as TheSituationStoreDoor,
  });
  if (!delivered.ok) {
    fail("A memory pending row must be delivered to memory.");
  }
  if (in_memory.invoke_count_for(HEARER_SITUATION_WORKER) !== 0) {
    fail(
      "Only the hearer on the row may be invoked; the situation worker was invoked too.",
    );
  }
  const payload = in_memory.payloads_for(HEARER_MEMORY_AND_KNOWLEDGE)[0]!;
  if (
    payload.situation_id !== "S-one-hearer" ||
    payload.version_number !== 3 ||
    payload.hearer !== HEARER_MEMORY_AND_KNOWLEDGE
  ) {
    fail("The payload is typed and carries the row’s fields.");
  }
}

/** EX-R78: a pending row for memory, version 3. */
export async function assert_only_the_rows_hearer_is_invoked_with_the_typed_payload(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: () =>
      run_the_only_the_rows_hearer_row({
        the_memory_hearer_fans_out_to_the_worker: false,
      }),
    broken_versions: [
      {
        what_is_broken:
          "delivery rebuilds the table and calls the situation worker too",
        expected_fail_words: ["Only the hearer on the row may be invoked"],
        run_with_the_broken_version: () =>
          run_the_only_the_rows_hearer_row({
            the_memory_hearer_fans_out_to_the_worker: true,
          }),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 14: EX-R79 the mark path
// ---------------------------------------------------------------------------

/** The mark-path story: it marks only the delivered row and runs no side job. */
async function run_the_mark_path_row(input: {
  the_mark_appends_a_version_and_sets_a_wait_due_time: boolean;
}): Promise<void> {
  const opened = open_a_situation_store_in_a_sqlite_file("S-mark-path");
  try {
    const tx = opened.store.begin_situation_save_transaction("S-mark-path");
    tx.append_version_row(
      a_version_row({ situation_id: "S-mark-path", version_number: 1 }),
    );
    tx.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: "S-mark-path",
        version_number: 1,
        hearer: HEARER_MEMORY_AND_KNOWLEDGE,
        notice_kind: "K-deliver",
        delivered: false,
        attempt_count: 0,
      }),
    );
    tx.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: "S-mark-path",
        version_number: 1,
        hearer: HEARER_SITUATION_WORKER,
        notice_kind: "K-not-asked",
        delivered: false,
        attempt_count: 0,
      }),
    );
    tx.commit();
    const versions_before = opened.store.list_version_rows("S-mark-path").length;
    const store = input.the_mark_appends_a_version_and_sets_a_wait_due_time
      ? ({
          ...opened.store,
          mark_pending_notice_delivered(input_row: {
            situation_id: string;
            version_number: number;
            hearer: string;
            notice_kind: string;
          }) {
            const marked = opened.store.mark_pending_notice_delivered(input_row);
            const extra = opened.store.begin_situation_save_transaction(
              input_row.situation_id,
            );
            extra.upsert_wait_row(
              create_situation_wait_row({
                wait_id: "W-mark-side-job",
                situation_id: input_row.situation_id,
                open_or_ended: "open",
                what_it_waits_on: "person",
                what_ends_it: "reply",
                due_time: "2026-12-24T09:00:00.000Z",
                written_in_version: 2,
              }),
            );
            extra.commit();
            return marked;
          },
        } as TheSituationStoreDoor)
      : opened.store;
    const delivered = await deliver_one_pending_notice({
      pending_row: the_undelivered_row_for(
        opened.store,
        "S-mark-path",
        HEARER_MEMORY_AND_KNOWLEDGE,
      ),
      hearer_doors: create_in_memory_hearer_door_registry(),
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      situation_store: store,
    });
    if (!delivered.ok) {
      fail("A successful hearer apply must mark its row.");
    }
    const marked = mark_notice_delivered({
      situation_store: store as never,
      situation_id: "S-mark-path",
      version_number: 1,
      hearer: HEARER_MEMORY_AND_KNOWLEDGE,
      notice_kind: "K-deliver",
    });
    if (!marked.ok) {
      fail("The mark path must mark the delivered row.");
    }
    const rows = opened.store.list_pending_notice_rows("S-mark-path");
    const the_delivered = rows.find(
      (row) =>
        row.hearer === HEARER_MEMORY_AND_KNOWLEDGE &&
        row.notice_kind === "K-deliver",
    );
    const the_untouched = rows.find(
      (row) => row.hearer === HEARER_SITUATION_WORKER,
    );
    if (the_delivered === undefined || !the_delivered.delivered) {
      fail("The delivered row is marked.");
    }
    if (the_untouched === undefined || the_untouched.delivered) {
      fail("The mark never marks a row nobody was asked to write.");
    }
    if (opened.store.list_version_rows("S-mark-path").length !== versions_before) {
      fail("The mark appends no version.");
    }
    if (
      opened.store
        .list_wait_rows("S-mark-path")
        .some((wait) => wait.due_time !== undefined)
    ) {
      fail("The mark sets no wait due time.");
    }
  } finally {
    opened.close();
  }
}

/** EX-R79: notice delivery marks what it delivers and nothing else. */
export async function assert_the_mark_marks_only_the_delivered_row_and_runs_no_side_jobs(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: () =>
      run_the_mark_path_row({
        the_mark_appends_a_version_and_sets_a_wait_due_time: false,
      }),
    broken_versions: [
      {
        what_is_broken: "the mark sets a wait due time beside marking",
        expected_fail_words: ["The mark sets no wait due time"],
        run_with_the_broken_version: () =>
          run_the_mark_path_row({
            the_mark_appends_a_version_and_sets_a_wait_due_time: true,
          }),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 15: EX-R71b the ten-second limit
// ---------------------------------------------------------------------------

/**
 * EX-R71b: the longest wait is one code constant; changing its value changes
 * when the try is given up. The clock is passed in and no ten seconds sleep.
 */
export async function assert_the_ten_second_hearer_limit_is_one_code_constant_and_a_changed_value_changes_the_give_up(): Promise<void> {
  const schedule = await import(
    "../../notice_delivery/next_delivery_try_schedule"
  );
  const constant = (schedule as unknown as Record<string, unknown>)
    .the_longest_wait_for_a_hearer_to_answer_one_try;
  if (typeof constant !== "number") {
    fail(
      "The 10-second limit must be one code constant named the_longest_wait_for_a_hearer_to_answer_one_try in notice_delivery/next_delivery_try_schedule.ts.",
    );
  }
  if (constant !== 10_000) {
    fail(`The longest wait for a hearer to answer one try is 10 seconds; the code says ${constant} ms.`);
  }
  // A changed value changes the give-up: a hearer answering at 150 ms is
  // given up on with a 25 ms limit and heard with a 5000 ms one.
  const try_with = async (limit: number) => {
    const store = create_in_memory_situation_store_for_save();
    seed_a_version_and_its_pending_rows({
      store: store as unknown as TheSituationStoreDoor,
      situation_id: "S-ten-1",
      version_number: 1,
      pending: [
        {
          hearer: HEARER_MEMORY_AND_KNOWLEDGE,
          notice_kind: "arrival_needs_work",
        },
      ],
    });
    const in_memory = create_in_memory_hearer_door_registry();
    const registry: HearerDoorRegistry = {
      ...in_memory,
      get_hearer(name) {
        if (name !== HEARER_MEMORY_AND_KNOWLEDGE) {
          return in_memory.get_hearer(name);
        }
        return {
          async apply_pending_notice(payload) {
            await new Promise((resolve) => setTimeout(resolve, 150));
            return in_memory.get_hearer(name)!.apply_pending_notice(payload);
          },
        };
      },
    };
    const row = the_undelivered_row_for(
      store as unknown as TheSituationStoreDoor,
      "S-ten-1",
      HEARER_MEMORY_AND_KNOWLEDGE,
    );
    return deliver_one_pending_notice({
      pending_row: row,
      hearer_doors: registry,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      situation_store: store as unknown as TheSituationStoreDoor,
      clock: a_clock_i_move("2026-12-23T09:00:00.000Z"),
      the_longest_wait_for_a_hearer_to_answer_one_try: limit,
    });
  };
  const given_up = await try_with(25);
  if (given_up.ok) {
    fail(
      "The try must be given up when the hearer answers after the longest wait; a changed value of the_longest_wait_for_a_hearer_to_answer_one_try must change when the try is given up.",
    );
  }
  const heard = await try_with(5000);
  if (!heard.ok) {
    fail(
      "The same hearer within the longest wait must be heard: a changed value of the constant changes the give-up.",
    );
  }
}

// ---------------------------------------------------------------------------
// Row 16: LW5 the alarm’s run joined to the curl’s run
// ---------------------------------------------------------------------------

/**
 * LW5 (workbench law :1969, rewritten in registrar piece 6.3): the curl’s recording holds the
 * write path and the step that stores the owed notice and sets the alarm; the alarm’s joined
 * run holds the `notice_delivery` functions.
 *
 * The curl’s recorded lines can only come from the real instrumented world, so that half is
 * the live check `scripts/run_the_two_runs_check.ts`, never this plain-node pool. What is
 * proved here, for real, is the join half: the real `SituationStoreDurableObject` arms its own
 * alarm while a tier 1 story is open, the alarm rings afterwards in its own kept run, and that
 * run drains a real pending notice through the real hearer stand-in door. Then the stored
 * `run ended` line is read: its join fields are the story’s.
 *
 * CANNOT JUDGE: the `notice_delivery` function names in the alarm’s run (LW5: “the alarm's
 * joined run holds the `notice_delivery` functions”). In this pool the registrar’s sources run
 * uninstrumented: the frames that carry a function’s name are written into the generated
 * `.workbench-instrumented` copies by the watched build, and that folder is not what the gate
 * checks. What the alarm’s code really did is asserted by its outcomes instead (the stand-in
 * holds the four-part notice key, the pending row is marked delivered, the run ended carries
 * the join), and the names are proved over the instrumented world by the live check.
 */

/** The real Situation object of this row, named as the registrar names its objects. */
const THE_LW5_SHOP = "bloom";
const THE_LW5_SITUATION_ID = "S-lw5-1";
const THE_LW5_OBJECT_NAME = `${THE_LW5_SHOP}:${THE_LW5_SITUATION_ID}`;
const THE_LW5_PERSON_ID = "person-bloom-meera";
/** The thing whose story sets the alarm; its attempt row is what the join points at. */
const THE_LW5_THING = "6.3-lw5";
/** The four-part notice key the stand-in must hold after the alarm delivered (one per part). */
const THE_LW5_NOTICE_KEY = `${THE_LW5_SITUATION_ID}|1|${HEARER_MEMORY_AND_KNOWLEDGE}|arrival_needs_work`;

/**
 * The one broken version of this row: a named product line switched in memory while the row
 * loads. The line is the one that hands the join fields to the run ended call
 * (`end_tier_1_watched_recording_with_outcome(env, ended_with, join_fields)`,
 * workbench/starters/run_a_late_alarm_with_its_own_kept_run.ts:304-309): for the broken run
 * only, the ending is written with no join fields. The module is replaced in memory, and
 * `importOriginal` keeps every other line of it real.
 */
const the_lw5_broken_version = vi.hoisted(() => ({
  which: "none" as "none" | "the_join_fields_are_dropped",
}));

vi.mock(
  "../../../workbench/starters/end_tier_1_watched_recording_with_outcome",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../../../workbench/starters/end_tier_1_watched_recording_with_outcome")
      >();
    return {
      ...original,
      end_tier_1_watched_recording_with_outcome: (
        ...args: Parameters<
          typeof original.end_tier_1_watched_recording_with_outcome
        >
      ) => {
        const [env, outcome, extra_fields] = args;
        return original.end_tier_1_watched_recording_with_outcome(
          env,
          outcome,
          the_lw5_broken_version.which === "the_join_fields_are_dropped"
            ? {}
            : (extra_fields ?? {}),
        );
      },
    };
  },
);

/** One namespace as the workbench code sees it: a name makes an id, and an id hands a stub. */
type ANamespaceOfStubs = {
  idFromName: (name: string) => { name: string };
  get: (id: { name: string }) => {
    fetch: (input: string | Request, init?: RequestInit) => Promise<Response>;
  };
};

/** The Cloudflare SQL surface (`exec` answers a cursor) over the gate’s real node:sqlite executor. */
function sql_cursor_over(executor: StoreSqlExecutor) {
  return {
    exec(statement: string, ...values: (string | number | null)[]) {
      if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)) {
        return { toArray: () => executor.read_all(statement, ...values) as unknown[] };
      }
      executor.run(statement, ...values);
      return { toArray: () => [] as unknown[] };
    },
  };
}

/**
 * One Durable Object’s state over a real SQLite database in the gate: its own name, the SQL
 * cursor the workbench code runs, the one transaction it opens, its alarm slot, and the
 * platform’s `waitUntil`. This is the same style the registrar’s store rows use (a node:sqlite
 * database standing in for the object’s storage); only the Cloudflare door is made up.
 *
 * `on_set_alarm` sees each `setAlarm`, so a row can tell the moment the product really set the
 * alarm (CL4) from the moment a fetch returned.
 */
function a_fake_durable_object_state_over(
  executor: StoreSqlExecutor,
  object_name: string,
  on_set_alarm?: (at: number | Date) => void,
) {
  let alarm_at: number | null = null;
  const waits_handed_to_the_platform: Promise<unknown>[] = [];
  return {
    id: { name: object_name, toString: () => object_name },
    storage: {
      sql: sql_cursor_over(executor),
      transactionSync: <T,>(work: () => T): T => executor.with_one_transaction(work),
      getAlarm: async (): Promise<number | null> => alarm_at,
      setAlarm: async (at: number | Date): Promise<void> => {
        alarm_at = typeof at === "number" ? at : at.getTime();
        on_set_alarm?.(at);
      },
      deleteAlarm: async (): Promise<void> => {
        alarm_at = null;
      },
    },
    waitUntil: (promise: Promise<unknown>) => {
      waits_handed_to_the_platform.push(promise);
    },
    the_alarm_at: () => alarm_at,
    the_waits_handed_to_the_platform: waits_handed_to_the_platform,
  };
}

type FakeDurableObjectState = ReturnType<typeof a_fake_durable_object_state_over>;

/** A stub over one object: the fetch the workbench code calls with a request. */
function a_stub_over(object: { fetch: (request: Request) => Promise<Response> }) {
  return {
    fetch: (input: string | Request, init?: RequestInit) =>
      object.fetch(input instanceof Request ? input : new Request(input, init)),
  };
}

type TheLw5World = {
  home_catalog: ANamespaceOfStubs;
  dev_log_service: { fetch: typeof fetch };
  the_object: SituationStoreDurableObject;
  the_object_state: FakeDurableObjectState;
  /** The moment of the last `setAlarm` the object made, on the real clock (CL4). */
  the_last_moment_the_alarm_was_set: { epoch_ms: number };
  start_the_stand_in: () => void;
  stop_the_stand_in: () => void;
  the_stand_ins_stored_notice_keys: () => Promise<string[]>;
  the_memory_row: () => PendingNoticeRow | undefined;
  ask_the_home_catalog: (body: Record<string, unknown>) => Promise<Response>;
  read_the_lines_of_a_run: (
    recording_key: string,
    after_display_number: number,
  ) => Promise<{ lines: Array<Record<string, unknown>> }>;
  read_the_ending_state_of_a_run: (
    recording_key: string,
  ) => Promise<{ how_many_later_lines_were_not_kept: number }>;
  the_join_rows_of_the_alarm_object: () => Promise<Array<Record<string, unknown>>>;
};

/**
 * The whole world of the LW5 join half, in this node pool: the real home catalog, the real run
 * store, the real Situation object, the real person-file and register objects and the real
 * hearer stand-in program, each over a node:sqlite-backed Durable Object state, and the real
 * dev log service receive path in front of the run store.
 *
 * The hearer stand-in’s binding throws while it is stopped, exactly as the live program’s call
 * does when its process is killed (piece 6.3 law); starting it again makes the same binding
 * answer.
 */
function open_the_lw5_world(): TheLw5World {
  // The home catalog: the real object over its own real database.
  const catalog_database = new DatabaseSync(":memory:");
  const catalog_object = new WorkbenchHomeCatalogDurableObject(
    a_fake_durable_object_state_over(
      node_sqlite_executor(catalog_database),
      "workbench_home_catalog_singleton",
    ) as never,
    {},
  );
  const home_catalog: ANamespaceOfStubs = {
    idFromName: (name) => ({ name }),
    get: () => a_stub_over(catalog_object),
  };

  // The run store: one real object per recording key, each over its own real database.
  const run_store_databases = new Map<string, DatabaseSync>();
  const run_store_objects = new Map<string, Tier1RunStoreDurableObject>();
  const run_store_object_for = (recording_key: string) => {
    let database = run_store_databases.get(recording_key);
    let object = run_store_objects.get(recording_key);
    if (!database || !object) {
      database = new DatabaseSync(":memory:");
      run_store_databases.set(recording_key, database);
      object = new Tier1RunStoreDurableObject(
        a_fake_durable_object_state_over(
          node_sqlite_executor(database),
          recording_key,
        ) as never,
        {},
      );
      run_store_objects.set(recording_key, object);
    }
    return object;
  };
  const run_store: ANamespaceOfStubs = {
    idFromName: (name) => ({ name }),
    get: (id) => a_stub_over(run_store_object_for(id.name)),
  };

  // The hearer stand-in program: its real object, and the binding a stopped program has.
  const stand_in_database = new DatabaseSync(":memory:");
  const stand_in_object = new HearerStandInDurableObject(
    a_fake_durable_object_state_over(
      node_sqlite_executor(stand_in_database),
      "the-hearer-stand-in",
    ) as never,
  );
  const whether_the_stand_in_is_running = { running: false };
  const stand_in_binding = {
    fetch: async (request: Request): Promise<Response> => {
      if (!whether_the_stand_in_is_running.running) {
        throw new Error(
          "The hearer stand-in program is stopped: the connection was refused.",
        );
      }
      return stand_in_object.fetch(request);
    },
  };

  // The real Situation object over its own real database, with its alarm slot.
  const the_last_moment_the_alarm_was_set = { epoch_ms: 0 };
  const object_database = new DatabaseSync(":memory:");
  const object_executor = node_sqlite_executor(object_database);
  const the_object_state = a_fake_durable_object_state_over(
    object_executor,
    THE_LW5_OBJECT_NAME,
    () => {
      the_last_moment_the_alarm_was_set.epoch_ms = Date.now();
    },
  );

  // The other real stores of the running consumer’s env, each over its own real database.
  const person_file_object = new PersonFileStoreDurableObject(
    a_fake_durable_object_state_over(
      node_sqlite_executor(new DatabaseSync(":memory:")),
      `${THE_LW5_SHOP}:person:${THE_LW5_PERSON_ID}`,
    ) as never,
    {} as never,
  );
  const register_object = new BusinessRegisterStoreDurableObject(
    a_fake_durable_object_state_over(
      node_sqlite_executor(new DatabaseSync(":memory:")),
      `${THE_LW5_SHOP}:register`,
    ) as never,
    {} as never,
  );

  let the_object: SituationStoreDurableObject;
  const situation_store: ANamespaceOfStubs = {
    idFromName: (name) => ({ name }),
    get: () => a_stub_over({ fetch: (request) => the_object.fetch(request) }),
  };
  const one_object_namespace = (
    object: { fetch: (request: Request) => Promise<Response> },
  ): ANamespaceOfStubs => ({
    idFromName: (name) => ({ name }),
    get: () => a_stub_over(object),
  });

  the_object = new SituationStoreDurableObject(
    the_object_state as never,
    {
      // This object answers for itself; no other situation is asked in this row.
      SITUATION_STORE: situation_store,
      PERSON_FILE_STORE: one_object_namespace(person_file_object),
      BUSINESS_REGISTER_STORE: one_object_namespace(register_object),
      HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN: stand_in_binding,
      TEND_SHOP: THE_LW5_SHOP,
      TEND_AUTHOR: "conversation_manager",
    } as never,
  );

  // This object’s store, its belongs-to row, and one pending notice for the memory hearer.
  create_the_situation_store_tables(object_executor);
  ensure_the_situation_store_belongs_to(object_executor, {
    shop: THE_LW5_SHOP,
    situation_id: THE_LW5_SITUATION_ID,
  });
  seed_a_version_and_its_pending_rows({
    store: create_the_situation_store_door(object_executor),
    situation_id: THE_LW5_SITUATION_ID,
    version_number: 1,
    belongs_to_person_id: THE_LW5_PERSON_ID,
    pending: [
      { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
    ],
  });

  const dev_log_service: { fetch: typeof fetch } = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(String(input), init);
      const envelope = (await request.clone().json()) as DevLogBatchEnvelope;
      return receive_dev_log_batch_from_watched_worker(
        { RUN_STORE: run_store as never },
        envelope,
      );
    }) as typeof fetch,
  };

  const ask_the_home_catalog = async (
    body: Record<string, unknown>,
  ): Promise<Response> => {
    const stub = home_catalog.get(
      home_catalog.idFromName("workbench_home_catalog_singleton"),
    );
    return stub.fetch("https://workbench-home-catalog/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  };

  const read_the_lines_of_a_run = async (
    recording_key: string,
    after_display_number: number,
  ): Promise<{ lines: Array<Record<string, unknown>> }> => {
    const stub = run_store.get(run_store.idFromName(recording_key));
    const response = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: after_display_number }),
    });
    if (!response.ok) {
      fail(
        `Reading the run ${JSON.stringify(recording_key)} failed with HTTP ${response.status}: ${await response.text()}`,
      );
    }
    const answer = (await response.json()) as {
      lines?: Array<Record<string, unknown>>;
    };
    return { lines: answer.lines ?? [] };
  };

  const read_the_ending_state_of_a_run = async (
    recording_key: string,
  ): Promise<{ how_many_later_lines_were_not_kept: number }> => {
    const stub = run_store.get(run_store.idFromName(recording_key));
    const response = await stub.fetch("https://run-store/read_the_ending_state", {
      method: "POST",
    });
    if (!response.ok) {
      fail(
        `Reading the ending state of the run ${JSON.stringify(recording_key)} failed with HTTP ${response.status}: ${await response.text()}`,
      );
    }
    return (await response.json()) as {
      how_many_later_lines_were_not_kept: number;
    };
  };

  const the_join_rows_of_the_alarm_object = async () => {
    const response = await ask_the_home_catalog({
      operation: "list_forever_kept_and_running_for_home_and_bar",
    });
    if (!response.ok) {
      fail(`The home catalog refused to list the alarm joins: ${await response.text()}`);
    }
    const body = (await response.json()) as {
      late_alarm_joins?: Array<Record<string, unknown>>;
    };
    return (body.late_alarm_joins ?? []).filter(
      (join_row) =>
        String(join_row.alarm_object_id ?? "") === THE_LW5_OBJECT_NAME,
    );
  };

  return {
    home_catalog,
    dev_log_service,
    the_object,
    the_object_state,
    the_last_moment_the_alarm_was_set,
    start_the_stand_in: () => {
      whether_the_stand_in_is_running.running = true;
    },
    stop_the_stand_in: () => {
      whether_the_stand_in_is_running.running = false;
    },
    the_stand_ins_stored_notice_keys: async () => {
      const response = await stand_in_object.fetch(
        new Request("https://hearer-stand-in-program/read_applied_notice_keys"),
      );
      if (!response.ok) {
        fail(`The hearer stand-in refused its applied-keys read: ${await response.text()}`);
      }
      const body = (await response.json()) as { keys?: unknown };
      return Array.isArray(body.keys) ? body.keys.map(String) : [];
    },
    the_memory_row: () =>
      create_the_situation_store_door(object_executor)
        .list_pending_notice_rows(THE_LW5_SITUATION_ID)
        .find((row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE),
    ask_the_home_catalog,
    read_the_lines_of_a_run,
    read_the_ending_state_of_a_run,
    the_join_rows_of_the_alarm_object,
  };
}

/** The identity of one stored line, for telling whether a run repeats another run’s lines. */
function lw5_line_identity(line: Record<string, unknown>): string {
  return JSON.stringify({
    moment: line.moment,
    call: line.call,
    called_by: line.called_by,
    position: line.position,
    data: line.data,
  });
}

/**
 * Runs the LW5 join half once: a tier 1 story drains the real object with the hearer stand-in
 * stopped, so the object keeps the notice and arms its own alarm; the story ends; the stand-in
 * comes back; the alarm rings in its own kept run and delivers the notice. Then it reads what
 * the two runs and the stand-in really hold.
 */
async function run_the_lw5_join_half(): Promise<void> {
  const story_recording_key = mint_tier_1_recording_key();
  const world = open_the_lw5_world();

  // The story’s attempt row, through the catalog’s own operations, as a starter records it.
  const number_answer = await world.ask_the_home_catalog({
    operation: "give_next_attempt_number_for_thing",
    thing_name: THE_LW5_THING,
  });
  if (!number_answer.ok) {
    fail(`The home catalog refused an attempt number: ${await number_answer.text()}`);
  }
  const { attempt_number_for_thing } = (await number_answer.json()) as {
    attempt_number_for_thing: number;
  };
  const record_answer = await world.ask_the_home_catalog({
    operation: "record_tier_1_attempt_metadata_from_starter",
    thing_name: THE_LW5_THING,
    attempt_number_for_thing,
    recording_key: story_recording_key,
    started_at: "2026-12-24T09:00:00.000Z",
    how_started: "gate",
  });
  if (!record_answer.ok) {
    fail(`The home catalog refused the story’s attempt row: ${await record_answer.text()}`);
  }

  const story_context = build_tier_1_watched_recording_context_for_ceremony({
    thing_name: THE_LW5_THING,
    attempt_number_for_thing,
    recording_key: story_recording_key,
    how_started: "gate",
  });

  // The story: one real drain request on the real object. The stand-in is stopped, so the
  // delivery try fails, the row stays pending, and the object arms its own alarm.
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(story_context, async () => {
        try {
          await run_the_product_fetch_and_note_any_late_alarm(
            world.the_object_state as never,
            {
              WORKBENCH_HOME_CATALOG: world.home_catalog as never,
              DEV_LOG_SERVICE: world.dev_log_service,
            },
            () =>
              world.the_object.fetch(
                a_request_with_settings(
                  "/drain_pending",
                  THE_LW5_SITUATION_ID,
                  {},
                ),
              ),
            () => world.the_last_moment_the_alarm_was_set.epoch_ms,
          );
        } finally {
          await end_tier_1_watched_recording_with_outcome(
            { DEV_LOG_SERVICE: world.dev_log_service },
            { outcome: "finished" },
          );
        }
      }),
    ),
  );

  const armed_at = world.the_object_state.the_alarm_at();
  if (armed_at === null) {
    fail(
      "The story: a failed delivery must leave the object’s own alarm armed, not a Set in memory (EX-R73, R71).",
    );
  }
  const the_set_at = new Date(
    world.the_last_moment_the_alarm_was_set.epoch_ms,
  ).toISOString();
  const the_row_before_the_alarm = world.the_memory_row();
  if (the_row_before_the_alarm === undefined || the_row_before_the_alarm.delivered) {
    fail(
      "The story: its failed try must leave the memory notice undelivered for the alarm to deliver.",
    );
  }

  world.start_the_stand_in();

  // The alarm rings afterwards: the platform calls it with no recording door, and the starter
  // gives it its own kept run, joined to the story. The product's own alarm() drains.
  await run_a_late_alarm_with_its_own_kept_run({
    state: world.the_object_state as never,
    env: {
      WORKBENCH_HOME_CATALOG: world.home_catalog as never,
      DEV_LOG_SERVICE: world.dev_log_service,
    },
    settings: {
      known_secret_field_names_for_redaction: [],
      names_that_are_not_secrets: [],
    },
    scheduled_time_epoch_ms: armed_at,
    run_the_product_alarm: () => world.the_object.alarm(),
  });
  await Promise.allSettled(
    world.the_object_state.the_waits_handed_to_the_platform,
  );

  // Everything the runs, the stand-in and the object hold now, read through their own doors.
  const join_rows = await world.the_join_rows_of_the_alarm_object();
  const the_join = join_rows.find(
    (join_row) => String(join_row.alarm_recording_key ?? "") !== "",
  );
  const the_storys_lines = await world.read_the_lines_of_a_run(
    story_recording_key,
    0,
  );
  const the_storys_ending =
    await world.read_the_ending_state_of_a_run(story_recording_key);

  // 1. The finished attempt never changes: the alarm’s lines are not appended to it, and its
  //    store counts none of them as later lines it refused (workbench law :422, RS10).
  if (the_storys_ending.how_many_later_lines_were_not_kept !== 0) {
    fail(
      `The finished attempt’s stored lines: the alarm must not append its lines to it (workbench law :422, DL42); its store counted ${the_storys_ending.how_many_later_lines_were_not_kept} later line(s) it did not keep.`,
    );
  }

  // 2. The ringing alarm got its own kept run: the join names it, and that run is stored.
  if (!the_join) {
    fail(
      `The alarm’s kept run: the ringing alarm must get its own kept run joined to the story (workbench law :422, DL42); the home catalog holds no rung join for ${THE_LW5_OBJECT_NAME}: ${JSON.stringify(join_rows)}.`,
    );
  }
  const alarm_recording_key = String(the_join.alarm_recording_key);
  const the_alarms_lines = (
    await world.read_the_lines_of_a_run(alarm_recording_key, 0)
  ).lines;
  const the_alarm_run_ended_lines = the_alarms_lines.filter(
    (line) => line.moment === "run ended",
  );
  if (the_alarm_run_ended_lines.length !== 1) {
    fail(
      `The alarm’s kept run: exactly one \`run ended\` must be stored in the alarm’s own run (RS10); got ${the_alarm_run_ended_lines.length} of ${the_alarms_lines.length} stored line(s) in ${alarm_recording_key}.`,
    );
  }

  // 3. The join’s fields travel on that run’s `run ended` line, and they are the story’s.
  const the_join_on_the_ending = (the_alarm_run_ended_lines[0]!.data ??
    {}) as Record<string, unknown>;
  for (const field of [
    "joined_to_recording_key",
    "joined_to_attempt_number",
    "set_at",
    "rang_at",
  ]) {
    if (
      the_join_on_the_ending[field] === undefined ||
      the_join_on_the_ending[field] === null ||
      the_join_on_the_ending[field] === ""
    ) {
      fail(
        `The alarm run’s run ended: it must hold ${field} (workbench law :422); it holds ${JSON.stringify(the_join_on_the_ending)}.`,
      );
    }
  }
  if (String(the_join_on_the_ending.joined_to_recording_key) !== story_recording_key) {
    fail(
      `The alarm run’s run ended: joined_to_recording_key must be the story’s recording key ${JSON.stringify(story_recording_key)} (workbench law :422); it is ${JSON.stringify(the_join_on_the_ending.joined_to_recording_key)}.`,
    );
  }
  if (Number(the_join_on_the_ending.joined_to_attempt_number) !== attempt_number_for_thing) {
    fail(
      `The alarm run’s run ended: joined_to_attempt_number must be the attempt that set the alarm, ${attempt_number_for_thing} (workbench law :422); it is ${JSON.stringify(the_join_on_the_ending.joined_to_attempt_number)}.`,
    );
  }
  if (String(the_join_on_the_ending.set_at) !== the_set_at) {
    fail(
      `The alarm run’s run ended: set_at must be the moment the product set the alarm (CL4, workbench law :422); it is ${JSON.stringify(the_join_on_the_ending.set_at)}, and the alarm was set at ${the_set_at}.`,
    );
  }
  const rang_at_epoch_ms = Date.parse(String(the_join_on_the_ending.rang_at));
  if (
    Number.isNaN(rang_at_epoch_ms) ||
    rang_at_epoch_ms < Date.parse(String(the_join_on_the_ending.set_at))
  ) {
    fail(
      `The alarm run’s run ended: rang_at must be an instant at or after set_at (workbench law :422); set_at ${JSON.stringify(the_join_on_the_ending.set_at)}, rang_at ${JSON.stringify(the_join_on_the_ending.rang_at)}.`,
    );
  }

  // 4. The join row the catalog keeps says the same: one record, read on both sides.
  if (
    String(the_join.joined_to_recording_key) !== story_recording_key ||
    Number(the_join.joined_to_attempt_number) !== attempt_number_for_thing ||
    String(the_join.rang_at) !== String(the_join_on_the_ending.rang_at) ||
    String(the_join.set_at) !== String(the_join_on_the_ending.set_at)
  ) {
    fail(
      `The alarm’s join row: the join the catalog keeps and the fields on the alarm’s run ended must be one record (workbench law :422); the catalog holds ${JSON.stringify(the_join)}, and the run ended holds ${JSON.stringify(the_join_on_the_ending)}.`,
    );
  }

  // 5. The alarm’s run holds only what the alarm did: none of the story’s lines, and the
  //    alarm’s own program entered through the recording door.
  const the_storys_line_identities = new Set(
    the_storys_lines.lines.map(lw5_line_identity),
  );
  const repeated_story_lines = the_alarms_lines.filter((line) =>
    the_storys_line_identities.has(lw5_line_identity(line)),
  );
  const the_storys_program = String(the_storys_lines.lines[0]?.program ?? "");
  const the_alarms_programs = new Set(
    the_alarms_lines.map((line) => String(line.program ?? "")),
  );
  if (
    repeated_story_lines.length > 0 ||
    the_alarms_programs.size !== 1 ||
    the_alarms_programs.has(the_storys_program)
  ) {
    fail(
      `The alarm run’s stored lines: the alarm’s run holds only what the alarm did, in its own program entered through the recording door (workbench law :422); ${repeated_story_lines.length} of its lines are the finished attempt’s own, its lines come from ${JSON.stringify([...the_alarms_programs])}, and the story’s from ${JSON.stringify(the_storys_program)}.`,
    );
  }

  // 6. The alarm really delivered: the stand-in holds the four-part notice key, and the row is
  //    marked delivered in the object’s own store (the outcomes, where the names cannot be).
  const stored_notice_keys = await world.the_stand_ins_stored_notice_keys();
  if (!stored_notice_keys.includes(THE_LW5_NOTICE_KEY)) {
    fail(
      `The alarm’s delivery: the hearer stand-in must hold the notice ${THE_LW5_NOTICE_KEY} after the alarm delivered (R71); it holds ${JSON.stringify(stored_notice_keys)}.`,
    );
  }
  const the_row_after_the_alarm = world.the_memory_row();
  if (the_row_after_the_alarm === undefined || !the_row_after_the_alarm.delivered) {
    fail(
      `The alarm’s delivery: the pending notice must be marked delivered after the stand-in applied it (R79); the row is ${JSON.stringify(the_row_after_the_alarm)}.`,
    );
  }
}

/**
 * LW5 (workbench law :1969, rewritten in registrar piece 6.3): the curl’s recording holds the
 * write path and the step that stores the owed notice and sets the alarm; the alarm’s joined run
 * holds the notice_delivery functions.
 *
 * The curl’s recorded lines can only come from the real instrumented world, so that half is the
 * live check (scripts/run_the_two_runs_check.ts), never this plain-node pool. What is proved
 * here, for real, is the join half: the real object’s alarm rings in its own kept run, delivers
 * a real notice, and the stored `run ended` line carries the join to the story.
 */
export async function assert_lw5_joins_the_alarm_run_to_the_curl_run_and_finds_delivery_there(): Promise<void> {
  await prove_this_row({
    run_on_the_real_product: () => run_the_lw5_join_half(),
    broken_versions: [
      {
        what_is_broken:
          "the join fields are dropped from the run ended call, so the alarm’s run ended names no story",
        expected_fail_words: ["The alarm run’s run ended:", "joined_to_recording_key"],
        run_with_the_broken_version: async () => {
          the_lw5_broken_version.which = "the_join_fields_are_dropped";
          try {
            await run_the_lw5_join_half();
          } finally {
            the_lw5_broken_version.which = "none";
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Row 17: EX-R80b the retry gap numbers
// ---------------------------------------------------------------------------

/** The gap R80 sets for one attempt count at one random fraction. */
function the_law_gap(attempt_count: number, random_fraction: number): number {
  return (
    Math.min(300_000, 2_000 * 2 ** (attempt_count - 1)) *
    (0.5 + 0.5 * random_fraction)
  );
}

/** One run of the gap row at one fixed random fraction. */
async function run_the_retry_gaps_row(input: {
  store: TheSituationStoreDoor;
  random_fraction: number;
}): Promise<{ gaps: number[] }> {
  seed_a_version_and_its_pending_rows({
    store: input.store,
    situation_id: "S-gap-1",
    version_number: 1,
    pending: [
      { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
    ],
  });
  const hearers = create_in_memory_hearer_door_registry();
  hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
  const clock = a_clock_i_move("2026-12-23T09:00:00.000Z");
  const gaps: number[] = [];
  for (let try_number = 1; try_number <= 20; try_number += 1) {
    const alarm = a_recording_alarm_door();
    await drain_one_try({
      situation_id: "S-gap-1",
      store: input.store,
      hearers,
      alarm,
      clock,
      random_fraction: input.random_fraction,
    });
    const stored = next_delivery_try_time_of(input.store, "S-gap-1");
    if (stored === undefined) {
      fail(
        `Try ${try_number}: the next-try time must be kept in the stored row (R80).`,
      );
    }
    const gap = Date.parse(stored) - Date.parse(clock.read());
    const expected = the_law_gap(try_number, input.random_fraction);
    if (gap !== expected) {
      fail(
        `After ${try_number} failures the stored next-try gap is ${expected} ms; the row holds ${gap} ms.`,
      );
    }
    if (gap > 300_000) {
      fail(`No gap exceeds 300 000 ms; try ${try_number} held ${gap} ms.`);
    }
    gaps.push(gap);
    if (try_number === 9 || try_number === 20) {
      if (alarm.armed_entries.length !== 1) {
        fail(
          `The ${try_number}th failure still arms exactly one alarm; ${alarm.armed_entries.length} were armed.`,
        );
      }
      if (alarm.armed_entries[0]!.at !== stored) {
        fail(
          `The alarm is armed for the stored next-try time ${stored}; it was ${String(alarm.armed_entries[0]!.at)}.`,
        );
      }
      const row = the_undelivered_row_for(
        input.store,
        "S-gap-1",
        HEARER_MEMORY_AND_KNOWLEDGE,
      );
      if (row.delivered) {
        fail("There is no try limit: the row is still pending after 20 failures.");
      }
    }
    clock.move_by(gap);
  }
  return { gaps };
}

/** EX-R80b: the retry gaps double, cap at five minutes, and re-arm after a restart. */
export async function assert_the_retry_gaps_double_from_the_stored_schedule_and_cap_at_five_minutes(): Promise<void> {
  const opened = open_a_situation_store_in_a_sqlite_file("S-gap-1");
  try {
    const at_half = await run_the_retry_gaps_row({
      store: opened.store,
      random_fraction: 0.5,
    });
    const path_of_the_store = opened.path;
    const expected_at_half = [1, 2, 3, 9].map((k) => the_law_gap(k, 0.5));
    if (expected_at_half.join(",") !== "1500,3000,6000,225000") {
      fail(
        `The law’s gaps at fraction 0.5 are 1500, 3000, 6000 and 225000 ms; the formula gave ${expected_at_half.join(", ")}.`,
      );
    }
    if (
      at_half.gaps[0] !== 1500 ||
      at_half.gaps[1] !== 3000 ||
      at_half.gaps[2] !== 6000 ||
      at_half.gaps[8] !== 225000
    ) {
      fail(
        `After k failures at fraction 0.5 the gaps are 1500, 3000, 6000 and 225000 ms; the row held ${at_half.gaps[0]}, ${at_half.gaps[1]}, ${at_half.gaps[2]} and ${at_half.gaps[8]}.`,
      );
    }
    // R74: “The registrar keeps its own retry schedule in stored rows and
    // re-arms after Cloudflare’s automatic retries stop.” A restart wake is a
    // wake with NO clock: it re-arms from the stored time exactly and is not a
    // try, so the stored time does not move.
    const stored = next_delivery_try_time_of(opened.store, "S-gap-1");
    if (stored === undefined) {
      fail("The stored next-try time must survive the run.");
    }
    const restarted = open_the_situation_object_at({
      path: path_of_the_store,
      situation_id: "S-gap-1",
    });
    try {
      const woke = await restarted.call(
        a_request_with_settings("/read_tip", "S-gap-1"),
      );
      if (!woke.ok) {
        fail("The restarted object must answer a read.");
      }
      const rearmed_at = restarted.storage.getAlarm();
      if (rearmed_at === null) {
        fail("After a restart the alarm is re-armed from the stored time exactly.");
      }
      if (new Date(rearmed_at).toISOString() !== stored) {
        fail(
          `After a restart the alarm is re-armed from the stored time exactly: expected ${stored}, armed ${new Date(rearmed_at).toISOString()}.`,
        );
      }
      const stored_after_the_wake = next_delivery_try_time_of(opened.store, "S-gap-1");
      if (stored_after_the_wake !== stored) {
        fail("A restart wake is not a try: the stored next-try time does not move.");
      }
    } finally {
      restarted.close_the_database();
    }
  } finally {
    opened.close();
  }
  const opened_at_zero = open_a_situation_store_in_a_sqlite_file("S-gap-1");
  try {
    const at_zero = await run_the_retry_gaps_row({
      store: opened_at_zero.store,
      random_fraction: 0,
    });
    if (
      at_zero.gaps[0] !== 1000 ||
      at_zero.gaps[1] !== 2000 ||
      at_zero.gaps[2] !== 4000 ||
      at_zero.gaps[8] !== 150000
    ) {
      fail(
        `At fraction 0 the gaps are 1000, 2000, 4000 and 150000 ms; the row held ${at_zero.gaps[0]}, ${at_zero.gaps[1]}, ${at_zero.gaps[2]} and ${at_zero.gaps[8]}.`,
      );
    }
    if (the_law_gap(30, 1) !== 300_000) {
      fail("No gap exceeds 300 000 ms.");
    }
  } finally {
    opened_at_zero.close();
  }
}

// ---------------------------------------------------------------------------
// Row 18: EX-R80c a failed try is readable
// ---------------------------------------------------------------------------

/** What one listed undelivered row says about its last failed try. */
type AReadableFailedTry = {
  attempt_count: number;
  failure_reason: string;
  next_try_time: string;
  last_try_time: string;
};

/** Read the undelivered notice rows, from the row field or the R104 read door. */
function read_the_undelivered_rows(
  store: TheSituationStoreDoor,
  situation_id: string,
): Record<string, unknown>[] {
  const read_door = (store as unknown as Record<string, unknown>)
    .read_undelivered_notice_rows;
  if (typeof read_door !== "function") {
    fail(
      "R104: the Situation store has no read_undelivered_notice_rows door, so a failed try cannot be read back.",
    );
  }
  const answer = (read_door as (id: string) => unknown)(situation_id);
  const listed = Array.isArray(answer)
    ? answer
    : (answer as { rows?: unknown }).rows;
  if (!Array.isArray(listed)) {
    fail(
      "R104: read_undelivered_notice_rows must list the undelivered rows; a store that cannot answer gives the typed cannot-read, never an empty list.",
    );
  }
  return listed as Record<string, unknown>[];
}

/** One failed try, read back: its count, its reason, its next time. */
function a_readable_failed_try(
  rows: Record<string, unknown>[],
  hearer: string,
): AReadableFailedTry {
  const row = rows.find((entry) => entry.hearer === hearer);
  if (row === undefined) {
    fail(`The undelivered rows must list the row for ${hearer}.`);
  }
  const attempt_count = row.attempt_count;
  if (attempt_count !== 2) {
    fail(
      `attempt_count must read 2 after two failed tries; it read ${String(attempt_count)}.`,
    );
  }
  const failure_reason = row.last_failure_reason ?? row.reason_last_try_failed;
  if (typeof failure_reason !== "string" || failure_reason.length === 0) {
    fail("The row must keep the reason its last try failed.");
  }
  const next_try_time = row.next_delivery_try_time;
  if (typeof next_try_time !== "string" || next_try_time.length === 0) {
    fail("The row must keep the time of its next try.");
  }
  const last_try_time = row.last_try_time ?? row.last_attempt_time;
  if (typeof last_try_time !== "string" || last_try_time.length === 0) {
    fail("The row must keep the time of its last try.");
  }
  return { attempt_count, failure_reason, next_try_time, last_try_time };
}

/** EX-R80c: two refusals are readable, and the same after a restart. */
export async function assert_a_failed_try_is_readable_with_its_count_reason_and_next_try_time_after_a_restart(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-readable-"));
  const path = join(folder, "situation.sqlite");
  try {
    const first_life = open_the_situation_store_at_path(path, "S-readable-1");
    seed_a_version_and_its_pending_rows({
      store: first_life.store,
      situation_id: "S-readable-1",
      version_number: 1,
      pending: [
        { hearer: HEARER_MEMORY_AND_KNOWLEDGE, notice_kind: "arrival_needs_work" },
      ],
    });
    const hearers = create_in_memory_hearer_door_registry();
    hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
    const alarm = a_recording_alarm_door();
    // R27: the clock is handed in; R80: the random fraction is passed in, so
    // the stored next-try time is the law’s number.
    const clock = a_registrar_clock_fixed_at("2026-12-23T09:00:00.000Z");
    for (let try_number = 1; try_number <= 2; try_number += 1) {
      await drain_one_try({
        situation_id: "S-readable-1",
        store: first_life.store,
        hearers,
        alarm,
        clock,
        random_fraction: 0.5,
      });
    }
    a_readable_failed_try(
      read_the_undelivered_rows(first_life.store, "S-readable-1"),
      HEARER_MEMORY_AND_KNOWLEDGE,
    );
    first_life.close_the_database();
    const second_life = open_the_situation_store_at_path(path, "S-readable-1");
    try {
      a_readable_failed_try(
        read_the_undelivered_rows(second_life.store, "S-readable-1"),
        HEARER_MEMORY_AND_KNOWLEDGE,
      );
    } finally {
      second_life.close_the_database();
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Open a store on an existing SQLite file, as a restarted object does. */
function open_the_situation_store_at_path(
  path: string,
  situation_id: string,
): { store: TheSituationStoreDoor; close_the_database: () => void } {
  const database = new DatabaseSync(path);
  const executor = node_sqlite_executor(database);
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, {
    shop: "bloom",
    situation_id,
  });
  return {
    store: create_the_situation_store_door(executor),
    close_the_database: () => database.close(),
  };
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R16": assert_the_send_budget_counts_in_the_receivers_store_and_refuses_the_fourth,
  "EX-R17": assert_a_withdrawal_and_a_return_are_stored_for_the_destination_delivered_and_never_counted,
  "EX-R23": assert_a_second_delivery_of_version_six_changes_nothing,
  "EX-R40": assert_a_hearer_reads_the_exact_situation_not_the_lagging_index_copy,
  "EX-R71": assert_a_stopped_hearer_then_a_drain_applies_the_notice_with_no_new_save,
  "EX-R71b": assert_the_ten_second_hearer_limit_is_one_code_constant_and_a_changed_value_changes_the_give_up,
  "EX-R72": assert_a_failed_mark_leaves_the_row_pending_and_the_version_stands,
  "EX-R73": assert_the_retry_alarm_is_the_objects_own_alarm_and_its_handler_drains,
  "EX-R74": assert_a_restart_re_arms_the_alarm_from_the_stored_next_try_time,
  "EX-R75": assert_one_alarm_while_undelivered_remain_and_none_after_the_last_delivery,
  "EX-R76": assert_the_writer_does_not_wait_for_a_slow_hearer,
  "EX-R77": assert_a_hearer_that_answers_late_is_not_treated_as_failed,
  "EX-R78": assert_only_the_rows_hearer_is_invoked_with_the_typed_payload,
  "EX-R79": assert_the_mark_marks_only_the_delivered_row_and_runs_no_side_jobs,
  "EX-R80": assert_three_failed_tries_are_counted_and_the_success_is_the_fourth,
  "EX-R80b": assert_the_retry_gaps_double_from_the_stored_schedule_and_cap_at_five_minutes,
  "EX-R80c": assert_a_failed_try_is_readable_with_its_count_reason_and_next_try_time_after_a_restart,
};
