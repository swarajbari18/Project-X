import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { the_register_writers_a_test_save_passes } from "./the_register_writers_a_test_save_passes";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

import { accept_situation_write } from "../../accept_situation_write";
import {
  SituationDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";
import {
  create_address_entry_store_object,
  create_business_register_store_object,
  create_person_file_store_object,
  create_situation_store_object,
  is_a_created_store_object_name,
} from "../../shapes/create_store_objects";
import type { StoreReadOutcome, StoreSqlExecutor } from "../../shapes/store_sql_executor";
import { create_pending_notice_row } from "../../shapes/pending_notice_row";
import { create_situation_wait_row } from "../../shapes/situation_wait_row";
import {
  create_situation_write_request,
  create_situation_write_request_as_old_code,
} from "../../shapes/situation_write_request";
import { create_situation_version_row } from "../../shapes/version_row_contract";
import {
  CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
} from "../../shapes/write_shape_versions";
import {
  bind_an_address_to_a_person,
  check_the_address_entry_store_tables_on_wake,
  create_the_address_entry_store_tables,
  ensure_the_address_entry_store_belongs_to,
  look_up_the_person_for_an_address,
} from "../../address_entry_store/address_entry_store_sqlite";
import {
  check_the_business_register_store_tables_on_wake,
  create_the_business_register_store_tables,
  ensure_the_business_register_store_belongs_to,
  read_the_created_rows,
  read_the_situations_under_a_number,
  write_a_created_row_into_the_register,
  write_a_number_row_for_this_situation,
} from "../../business_register_store/business_register_store_sqlite";
import {
  check_the_person_file_store_tables_on_wake,
  create_the_person_file_store_tables,
  ensure_the_person_file_store_belongs_to,
  read_the_version_held_for_a_situation,
  write_one_situation_version_into_the_person_file,
} from "../../person_file_store/person_file_store_sqlite";
import {
  check_the_situation_store_tables_on_wake,
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
} from "../../situation_store/situation_store_sqlite";
import {
  create_in_memory_person_file_door,
  create_person_file_door_calling_a_durable_object,
  type PersonFileDoor,
} from "../../save_path_freshness/person_file_door";
import {
  create_in_memory_hearer_door_registry,
  type HearerApplyResult,
  type HearerDoor,
  type HearerDoorRegistry,
} from "../../notice_delivery/hearer_door";
import { create_in_memory_business_register_door } from "../../save_path_freshness/business_register_door";
import { create_in_memory_delivery_retry_alarm_door } from "../../notice_delivery/delivery_retry_alarm_door";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import { deliver_one_pending_notice } from "../../notice_delivery/deliver_one_pending_notice";
import { run_deliver_pending_notices } from "../../notice_delivery/run_deliver_pending_notices";
import { write_version_into_person_file } from "../../save_path_freshness/write_version_into_person_file";
import {
  read_the_private_door_settings,
  read_the_private_door_settings_from_the_request_header,
  set_the_private_door_settings_header_on,
  THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
  type ThePrivateDoorSettingsOutcome,
} from "../../the_private_doors_settings";
import {
  handle_registrar_watched_request,
  type RegistrarWatchedWorkerEnv,
} from "../../registrar_watched_worker_entry";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";
import type { FaultRun, RowWithItsFault } from "./fault_run_runner";
import { create_situation_write_request as create_the_shape_at_HEAD } from "./old_code_write_shape_at_HEAD.situation_write_request";
import { handle_registrar_watched_request_at_HEAD } from "./old_code_entry_at_HEAD.registrar_watched_worker_entry";

/**
 * The rows piece 6.1 owns, each with the faults that prove it.
 *
 * A row is a check that must pass on the real product. Its fault run is the
 * same check with the product switched into one fault through a dependency
 * (an executor double, a door that answers before it applies, the product’s
 * own old in-memory store, or the old object class still exported): the row
 * must then FAIL. A row that stays green under its fault checks nothing.
 * When the law names more than one broken version for a row, the row holds
 * one fault run for each of them.
 */
export type Piece61FaultRun = FaultRun;

export type Piece61RowWithItsFault = RowWithItsFault;

function fail(message: string): never {
  throw new Error(message);
}

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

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
      return rows[0] as never;
    },
    with_one_transaction(work) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        database.exec("COMMIT");
        return result;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

/**
 * The fault the down-store rows must catch: a store that swallows its own
 * read failure and answers an empty answer. An empty answer is a lie.
 */
function a_store_that_answers_empty_when_it_cannot_read(
  database: DatabaseSync,
): StoreSqlExecutor {
  const real = node_sqlite_executor(database);
  return {
    ...real,
    read_all(statement, ...values) {
      try {
        return real.read_all(statement, ...values);
      } catch {
        return [];
      }
    },
    read_one(statement, ...values) {
      try {
        return real.read_one(statement, ...values);
      } catch {
        return undefined;
      }
    },
  };
}

/**
 * The fault the wake row must catch: a store that answers its schema from a
 * cache taken once, so after a table is replaced it still describes the old
 * good columns.
 */
function a_store_that_keeps_answering_from_a_cached_schema(
  database: DatabaseSync,
): StoreSqlExecutor {
  const real = node_sqlite_executor(database);
  const cached_table_info = new Map<string, { name: string }[]>();
  return {
    ...real,
    read_all(statement, ...values) {
      const asked = /^PRAGMA table_info\((\w+)\)$/.exec(statement);
      if (asked !== null) {
        const table = asked[1]!;
        const cached = cached_table_info.get(table);
        if (cached !== undefined) {
          return cached as never;
        }
        const fresh = real.read_all<{ name: string }>(statement, ...values);
        cached_table_info.set(table, fresh);
        return fresh as never;
      }
      return real.read_all(statement, ...values);
    },
  };
}

function a_version(input: {
  situation_id: string;
  version_number: number;
  idempotency_key: string;
  belongs_to_person_id?: string;
  team?: string;
  where_the_work_stands?: string;
  numbers_first_recorded?: {
    number_kind: "order" | "incident";
    number: string;
    source: "business_system" | "person_confirmed" | "typed_only";
  }[];
  payload?: Record<string, unknown>;
}) {
  return create_situation_version_row({
    situation_id: input.situation_id,
    version_number: input.version_number,
    built_on_version: input.version_number - 1,
    shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    idempotency_key: input.idempotency_key,
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: input.belongs_to_person_id ?? "",
    caused_by: { kind: "person", person_id: "person-meera" },
    numbers_first_recorded: input.numbers_first_recorded ?? [],
    why: "new_arrival",
    when: `t${input.version_number}`,
    where_the_work_stands: input.where_the_work_stands ?? "running",
    partners: {},
    payload: input.payload ?? {},
    ...(input.team !== undefined ? { team: input.team } : {}),
  });
}

// ---------------------------------------------------------------------------
// Fake Durable Object plumbing for the object-route rows
// ---------------------------------------------------------------------------

function durable_object_storage_over(executor: StoreSqlExecutor): never {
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

function durable_object_state_named(
  object_name: string,
  executor: StoreSqlExecutor,
): never {
  return {
    id: { name: object_name },
    storage: durable_object_storage_over(executor),
  } as never;
}

/** The person-file neighbour, answering success for the save path’s owed writes. */
function a_person_file_namespace_stub(): never {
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

/** The register neighbour, answering success for the save path’s owed writes. */
function a_business_register_namespace_stub(): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: () => ({
      fetch: async (request: Request) => {
        const url = new URL(request.url);
        if (request.method === "GET" && url.pathname === "/read_stop_switches") {
          return Response.json({
            ok: true,
            stop_saving: false,
            pause_notice_delivery: false,
            uses: [],
          });
        }
        if (url.pathname === "/list_situation_under_number") {
          return Response.json({ already_listed: false });
        }
        if (url.pathname === "/read_situations_under_number") {
          return Response.json({ situation_ids: [] });
        }
        return new Response("route not found", { status: 404 });
      },
    }),
  } as never;
}

type StandInStoreNamespace = {
  namespace: DurableObjectNamespace;
  names_asked: string[];
  requests_forwarded: Request[];
};

/**
 * A stand-in for one Durable Object namespace. It records every object name
 * the entry asks for and every request the entry forwards, and answers a JSON
 * ok as an object does after serving its route.
 */
function a_stand_in_store_namespace_that_records(): StandInStoreNamespace {
  const names_asked: string[] = [];
  const requests_forwarded: Request[] = [];
  const namespace = {
    idFromName(name: string) {
      names_asked.push(name);
      return { name } as never;
    },
    get(_id: unknown) {
      return {
        fetch: async (request: Request) => {
          requests_forwarded.push(request.clone());
          return Response.json({ ok: true });
        },
      } as never;
    },
  } as unknown as DurableObjectNamespace;
  return { namespace, names_asked, requests_forwarded };
}

/**
 * The real env of the test pool: the four store bindings and the two settings
 * vars. The situation store is the stand-in the row records through; the
 * person file and the register are the pool’s own stubs. A row that proves the
 * missing-settings refusal passes its settings empty.
 */
function the_entry_env_of_the_test_pool(input: {
  situation_store: DurableObjectNamespace;
  settings?: { TEND_SHOP?: string; TEND_AUTHOR?: string };
}): RegistrarWatchedWorkerEnv {
  return {
    SITUATION_STORE: input.situation_store,
    PERSON_FILE_STORE: a_person_file_namespace_stub(),
    ADDRESS_ENTRY_STORE: a_stand_in_store_namespace_that_records().namespace,
    BUSINESS_REGISTER_STORE: a_business_register_namespace_stub(),
    DEV_LOG_SERVICE: { fetch: async () => new Response("ok") },
    ...(input.settings ?? {
      TEND_SHOP: "bloom",
      TEND_AUTHOR: "conversation_manager",
    }),
  };
}

/**
 * The entry the settings-header row runs its entry half against: the real
 * entry, or the old code at HEAD for the fault. Both are handed the same
 * situation store stand-in and answer the request they forwarded.
 */
type TheEntryTheRowRuns = (
  request: Request,
  situation_store: DurableObjectNamespace,
) => Promise<Response>;

const the_real_entry: TheEntryTheRowRuns = (request, situation_store) =>
  handle_registrar_watched_request(
    request,
    the_entry_env_of_the_test_pool({ situation_store }),
  );

const the_entry_at_HEAD: TheEntryTheRowRuns = (request, situation_store) =>
  handle_registrar_watched_request_at_HEAD(request, {
    SITUATION: situation_store,
  });

function request_with_settings(input: {
  settings: { shop: string; author: string } | null;
  situation_id: string;
  path?: string;
  method?: string;
  body?: unknown;
}): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (input.settings !== null) {
    headers.set(
      THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
      JSON.stringify({
        TEND_SHOP: input.settings.shop,
        TEND_AUTHOR: input.settings.author,
      }),
    );
  }
  const path = input.path ?? "/read_tip";
  const url = `https://registrar${path}?situation_id=${encodeURIComponent(
    input.situation_id,
  )}`;
  if (input.method === "POST") {
    return new Request(url, {
      method: "POST",
      headers,
      body: JSON.stringify(input.body ?? {}),
    });
  }
  return new Request(url, { method: "GET", headers });
}

function read_refusal(response: Response): Promise<{ ok?: boolean; reason_kind?: string; rule_id?: string }> {
  return response.json() as Promise<{
    ok?: boolean;
    reason_kind?: string;
    rule_id?: string;
  }>;
}

type SituationObjectRoute = (request: Request) => Promise<Response>;

type TheObjectUnderTest = {
  call: SituationObjectRoute;
  read_situation_version_count: () => number;
  read_belongs_to_shop: () => string | undefined;
  close: () => void;
};

function open_the_real_situation_object(object_name: string): TheObjectUnderTest {
  return open_the_real_situation_object_with_the_settings_reader(
    object_name,
    read_the_private_door_settings_from_the_request_header,
  );
}

/**
 * The real object, with the settings reader it is given. The reader is the
 * object’s dependency: the real header reader in production, a faulted reader
 * in the fault run below.
 */
function open_the_real_situation_object_with_the_settings_reader(
  object_name: string,
  read_the_settings: (request: Request) => ThePrivateDoorSettingsOutcome,
): TheObjectUnderTest {
  const folder = mkdtempSync(join(tmpdir(), "registrar-object-"));
  const database = new DatabaseSync(join(folder, "object.sqlite"));
  const executor = node_sqlite_executor(database);
  const object = new SituationStoreDurableObject(
    durable_object_state_named(object_name, executor),
    {
      PERSON_FILE_STORE: a_person_file_namespace_stub(),
      BUSINESS_REGISTER_STORE: a_business_register_namespace_stub(),
    } as never,
    read_the_settings,
  );
  return {
    call: (request) => object.fetch(request),
    read_situation_version_count: () => {
      try {
        return (
          executor.read_one<{ count: number }>(
            "SELECT COUNT(*) AS count FROM version_rows",
          )?.count ?? 0
        );
      } catch {
        return 0;
      }
    },
    read_belongs_to_shop: () => {
      try {
        return executor.read_one<{ shop: string }>(
          "SELECT shop FROM belongs_to WHERE one_row = 1",
        )?.shop;
      } catch {
        return undefined;
      }
    },
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/**
 * The old single-class object, still exported at the bottom of
 * situation_durable_object.ts: it takes the id from the address, ignores the
 * private door settings and has no object-name check. It reaches its stores
 * through its state and env, so it is opened over a real temp SQLite state and
 * the test pool’s env, named as the object the row opens.
 */
function open_the_old_situation_object(object_name: string): TheObjectUnderTest {
  const folder = mkdtempSync(join(tmpdir(), "registrar-old-object-"));
  const database = new DatabaseSync(join(folder, "object.sqlite"));
  const executor = node_sqlite_executor(database);
  const object = new SituationDurableObject(
    durable_object_state_named(object_name, executor),
    the_entry_env_of_the_test_pool({
      situation_store: a_stand_in_store_namespace_that_records().namespace,
    }),
  );
  return {
    call: (request) => object.fetch(request),
    read_situation_version_count: () => {
      try {
        return (
          executor.read_one<{ count: number }>(
            "SELECT COUNT(*) AS count FROM version_rows",
          )?.count ?? 0
        );
      } catch {
        return 0;
      }
    },
    read_belongs_to_shop: () => {
      try {
        return executor.read_one<{ shop: string }>(
          "SELECT shop FROM belongs_to WHERE one_row = 1",
        )?.shop;
      } catch {
        return undefined;
      }
    },
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

// ---------------------------------------------------------------------------
// EX-R1 / EX-R84b: the saved state survives a restart
// ---------------------------------------------------------------------------

/** The part of a Situation store door the restart rows use. */
type SituationStoreForTheRestartRow = {
  read_tip_snapshot_for_situation: ReturnType<
    typeof create_the_situation_store_door
  >["read_tip_snapshot_for_situation"];
  begin_situation_save_transaction: ReturnType<
    typeof create_the_situation_store_door
  >["begin_situation_save_transaction"];
  list_open_wait_rows: ReturnType<
    typeof create_the_situation_store_door
  >["list_open_wait_rows"];
  read_version_row: ReturnType<
    typeof create_the_situation_store_door
  >["read_version_row"];
};

/**
 * One life of a Situation store object: opened, used, gone. A restart opens a
 * new life over the same storage.
 */
type SituationStoreLife = {
  situation: SituationStoreForTheRestartRow;
  prepare_the_situation_store: () => void;
  read_the_table_names: () => string[];
  close_the_situation_store: () => void;
};

/** The real product: a SQLite-backed object whose rows outlive the process. */
function open_the_real_situation_store_life(
  path: string,
  situation_id: string,
): SituationStoreLife {
  const database = new DatabaseSync(path);
  const executor = node_sqlite_executor(database);
  return {
    situation: create_the_situation_store_door(executor),
    prepare_the_situation_store: () => {
      create_the_situation_store_tables(executor);
      ensure_the_situation_store_belongs_to(executor, {
        shop: "bloom",
        situation_id,
      });
    },
    read_the_table_names: () =>
      executor
        .read_all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table'",
        )
        .map((row) => row.name)
        .filter((name) => !name.startsWith("sqlite_")),
    close_the_situation_store: () => database.close(),
  };
}

/**
 * The product’s old in-memory store door, still exported: a new object after
 * a restart starts empty, which is exactly the fault the restart rows catch.
 */
function open_the_old_in_memory_situation_store_life(): SituationStoreLife {
  return {
    situation: create_in_memory_situation_store_for_save(),
    prepare_the_situation_store: () => {},
    read_the_table_names: () => [],
    close_the_situation_store: () => {},
  };
}

/**
 * The second broken version the law names for the restart rows: the real
 * SQLite store functions run, but the storage under them does not survive a
 * close and reopen. On close the saved file is gone, so the reopened object
 * wakes on empty storage as a new object does, and the newest version reads 0.
 */
function open_a_situation_store_life_whose_storage_forgets_on_reopen(
  path: string,
  situation_id: string,
): SituationStoreLife {
  const database = new DatabaseSync(path);
  const executor = node_sqlite_executor(database);
  // The object’s own wake: on storage it has never used it creates its tables.
  check_the_situation_store_tables_on_wake(executor);
  return {
    situation: create_the_situation_store_door(executor),
    prepare_the_situation_store: () => {
      create_the_situation_store_tables(executor);
      ensure_the_situation_store_belongs_to(executor, {
        shop: "bloom",
        situation_id,
      });
    },
    read_the_table_names: () =>
      executor
        .read_all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table'",
        )
        .map((row) => row.name)
        .filter((name) => !name.startsWith("sqlite_")),
    close_the_situation_store: () => {
      database.close();
      // The fault: the reopened object’s storage did not survive the close.
      rmSync(path, { force: true });
    },
  };
}

async function run_the_four_store_restart_row(
  open_situation_store_life: (path: string) => SituationStoreLife,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-four-stores-"));
  const situation_path = join(folder, "situation-store.sqlite");
  let person_database = new DatabaseSync(join(folder, "person-file-store.sqlite"));
  let address_database = new DatabaseSync(join(folder, "address-entry-store.sqlite"));
  let register_database = new DatabaseSync(join(folder, "business-register-store.sqlite"));
  let life = open_situation_store_life(situation_path);
  try {
    life.prepare_the_situation_store();
    const situation_door = life.situation;
    const first_save = situation_door.begin_situation_save_transaction("S-50");
    first_save.append_version_row(
      a_version({
        situation_id: "S-50",
        version_number: 1,
        idempotency_key: "idem-50-1",
        team: "Bloom support",
      }),
    );
    first_save.upsert_wait_row(
      create_situation_wait_row({
        wait_id: "W-carrier",
        situation_id: "S-50",
        open_or_ended: "open",
        what_it_waits_on: "carrier_answer",
        what_ends_it: "carrier_reply",
        due_time: "2026-12-19T17:00:00.000Z",
        written_in_version: 1,
      }),
    );
    first_save.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: "S-50",
        version_number: 1,
        hearer: "situation_worker",
        notice_kind: "arrival_needs_work",
        delivered: false,
        attempt_count: 0,
      }),
    );
    first_save.commit();

    const second_save = situation_door.begin_situation_save_transaction("S-50");
    second_save.append_version_row(
      a_version({
        situation_id: "S-50",
        version_number: 2,
        idempotency_key: "idem-50-2",
        belongs_to_person_id: "person-meera",
        where_the_work_stands: "waiting",
        payload: { current_understanding: "Meera’s parcel is late." },
      }),
    );
    second_save.commit();

    const person = node_sqlite_executor(person_database);
    create_the_person_file_store_tables(person);
    ensure_the_person_file_store_belongs_to(person, {
      shop: "bloom",
      person_id: "person-meera",
    });
    write_one_situation_version_into_the_person_file(person, {
      person_id: "person-meera",
      situation_id: "S-50",
      version_number: 2,
      kind_of_last_change: "arrival_needs_work",
      status: "waiting",
      last_movement_time: "t2",
      numbers: [],
      waits: ["W-carrier"],
      questions_asked_of_this_person: [],
      current_understanding: "Meera’s parcel is late.",
      closed_or_open: "open",
    });

    const address = node_sqlite_executor(address_database);
    create_the_address_entry_store_tables(address);
    ensure_the_address_entry_store_belongs_to(address, {
      shop: "bloom",
      address: "+919876543210",
    });
    bind_an_address_to_a_person(address, {
      person_id: "person-meera",
      since_when: "t1",
    });

    const register = node_sqlite_executor(register_database);
    create_the_business_register_store_tables(register);
    ensure_the_business_register_store_belongs_to(register, {
      shop: "bloom",
    });
    write_a_created_row_into_the_register(register, {
      created_kind: "situation",
      created_id: "S-50",
      created_time: "t1",
      team: "",
      unassigned_mark: false,
      opened_for_situation_id: "",
      open: true,
    });
    write_a_number_row_for_this_situation(register, {
      number_kind: "order",
      number: "8830",
      situation_id: "S-50",
      source: "business_system",
      raised_by: "person-meera",
      raised_at: "t1",
    });

    // The restart: all four objects are gone; each new one opens the same
    // storage. A real object that wakes on existing storage opens its tables;
    // it does not prepare them as a fresh object. Preparing here would hide a
    // store whose storage forgot everything across the restart.
    life.close_the_situation_store();
    person_database.close();
    address_database.close();
    register_database.close();
    life = open_situation_store_life(situation_path);
    person_database = new DatabaseSync(join(folder, "person-file-store.sqlite"));
    address_database = new DatabaseSync(join(folder, "address-entry-store.sqlite"));
    register_database = new DatabaseSync(join(folder, "business-register-store.sqlite"));
    const reopened = life.situation;
    const tip = reopened.read_tip_snapshot_for_situation("S-50");
    if (!tip.ok) {
      fail("After the restart, the situation’s tip must read back.");
    }
    if (tip.tip.newest_version !== 2) {
      fail(
        `After the restart, the newest version must be 2; got ${tip.tip.newest_version}.`,
      );
    }
    if (tip.tip.belongs_to_person_id !== "person-meera") {
      fail("After the restart, the stored person id must read back.");
    }
    if (tip.tip.where_the_work_stands !== "waiting") {
      fail("After the restart, the situation’s state must read back.");
    }
    const waits = reopened.list_open_wait_rows("S-50");
    if (waits.length !== 1 || waits[0]!.wait_id !== "W-carrier") {
      fail("After the restart, the open wait must read back.");
    }
    if (reopened.read_version_row("S-50", 2) === undefined) {
      fail("After the restart, version 2 must read back on its own.");
    }

    const held = await read_the_version_held_for_a_situation(
      node_sqlite_executor(person_database),
      "S-50",
    );
    if (!held.ok || held.value !== 2) {
      fail("After the restart, the person file must hold the version it took in.");
    }
    const owner = look_up_the_person_for_an_address(
      node_sqlite_executor(address_database),
    );
    if (!owner.ok || owner.value !== "person-meera") {
      fail("After the restart, the address entry must answer its owner.");
    }
    const numbers = read_the_situations_under_a_number(
      node_sqlite_executor(register_database),
      "order",
      "8830",
    );
    if (!numbers.ok || !numbers.value.includes("S-50")) {
      fail("After the restart, the register must list the situation under its number.");
    }
    const created = read_the_created_rows(node_sqlite_executor(register_database));
    if (!created.ok || created.value.length !== 1) {
      fail("After the restart, the register must keep its created row.");
    }

    // No object reads another’s row: each store holds only its own tables.
    const table_names_of = (executor: StoreSqlExecutor): string[] =>
      executor
        .read_all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table'",
        )
        .map((row) => row.name)
        .filter((name) => !name.startsWith("sqlite_"));
    const tables_by_store: Record<string, string[]> = {
      situation: life.read_the_table_names(),
      person: table_names_of(node_sqlite_executor(person_database)),
      address: table_names_of(node_sqlite_executor(address_database)),
      register: table_names_of(node_sqlite_executor(register_database)),
    };
    const first_store_holding = new Map<string, string>();
    for (const [store, tables] of Object.entries(tables_by_store)) {
      for (const table of tables) {
        // Every object has its own one-row belongs_to table; that is the design.
        if (table === "belongs_to") continue;
        const other = first_store_holding.get(table);
        if (other !== undefined) {
          fail(
            `Table ${table} exists in both ${other} and ${store}; the four stores are not separate objects.`,
          );
        }
        first_store_holding.set(table, store);
      }
    }
    const object_source = readFileSync(
      join(COMPONENT_ROOT, "situation_durable_object.ts"),
      "utf8",
    );
    if (object_source.includes("D1Database")) {
      fail("No D1 is used; the four stores are Durable Objects with their own SQLite.");
    }
  } finally {
    try {
      life.close_the_situation_store();
    } catch {
      // already closed
    }
    for (const database of [person_database, address_database, register_database]) {
      try {
        database.close();
      } catch {
        // already closed
      }
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

/** EX-R84b quiet-pause half: with no requests at all, the saved state is still there. */
async function run_the_quiet_pause_row(
  open_situation_store_life: (path: string) => SituationStoreLife,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-quiet-pause-"));
  const path = join(folder, "situation-store.sqlite");
  let life = open_situation_store_life(path);
  try {
    life.prepare_the_situation_store();
    const transaction = life.situation.begin_situation_save_transaction("S-quiet");
    transaction.append_version_row(
      a_version({
        situation_id: "S-quiet",
        version_number: 1,
        idempotency_key: "idem-quiet-1",
        belongs_to_person_id: "person-meera",
      }),
    );
    transaction.commit();
    life.close_the_situation_store();

    // A quiet pause: nothing runs, no request arrives; the object is simply gone.
    life = open_situation_store_life(path);
    // The waking object opens its own tables from its storage; nothing prepares them.
    const tip = life.situation.read_tip_snapshot_for_situation("S-quiet");
    if (!tip.ok || tip.tip.newest_version !== 1) {
      fail("After a quiet pause, the saved situation must still be there.");
    }
  } finally {
    try {
      life.close_the_situation_store();
    } catch {
      // already closed
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function assert_the_four_store_classes_save_and_read_back_after_a_restart(): Promise<void> {
  await run_the_four_store_restart_row((path) =>
    open_the_real_situation_store_life(path, "S-50"),
  );
}

/** EX-R84b: a quiet pause with no requests keeps the saved situation. */
export async function assert_a_quiet_pause_keeps_the_saved_situation(): Promise<void> {
  await run_the_quiet_pause_row((path) =>
    open_the_real_situation_store_life(path, "S-quiet"),
  );
}

// ---------------------------------------------------------------------------
// EX-R7: a register row carries no shop column
// ---------------------------------------------------------------------------

async function run_the_register_row_has_no_shop_column(
  executor_for: (database: DatabaseSync) => StoreSqlExecutor,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-register-row-"));
  const database = new DatabaseSync(join(folder, "register.sqlite"));
  try {
    const executor = executor_for(database);
    create_the_business_register_store_tables(executor);
    ensure_the_business_register_store_belongs_to(executor, { shop: "bloom" });
    write_a_number_row_for_this_situation(executor, {
      number_kind: "order",
      number: "8830",
      situation_id: "S-50",
      source: "business_system",
      raised_by: "person-meera",
      raised_at: "t1",
    });
    const number_columns = executor
      .read_all<{ name: string }>("PRAGMA table_info(number_rows)")
      .map((column) => column.name);
    if (number_columns.includes("shop") || number_columns.includes("business_id")) {
      fail("A register number row must carry no shop column; the object is the business.");
    }
    const belongs_columns = executor
      .read_all<{ name: string }>("PRAGMA table_info(belongs_to)")
      .map((column) => column.name);
    if (!belongs_columns.includes("shop")) {
      fail("The one-row belongs-to table must hold the shop.");
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The old shape: every row carried the shop. */
function a_register_store_that_puts_a_shop_column_on_every_row(
  database: DatabaseSync,
): StoreSqlExecutor {
  const real = node_sqlite_executor(database);
  return {
    ...real,
    run(statement, ...values) {
      real.run(statement, ...values);
      if (statement.includes("CREATE TABLE IF NOT EXISTS number_rows")) {
        const columns = real
          .read_all<{ name: string }>("PRAGMA table_info(number_rows)")
          .map((column) => column.name);
        if (!columns.includes("shop")) {
          real.run("ALTER TABLE number_rows ADD COLUMN shop TEXT NOT NULL DEFAULT ''");
        }
      }
    },
  };
}

export async function assert_a_register_row_has_no_shop_column(): Promise<void> {
  await run_the_register_row_has_no_shop_column(node_sqlite_executor);
}

// ---------------------------------------------------------------------------
// EX-R28: a woken object checks its own tables first
// ---------------------------------------------------------------------------

type WakeCheckStore = {
  store_name: string;
  create_tables: (executor: StoreSqlExecutor) => void;
  seed_belongs_to: (executor: StoreSqlExecutor) => void;
  check_on_wake: (executor: StoreSqlExecutor) => StoreReadOutcome<true>;
  table_to_break: string;
};

const THE_FOUR_WAKE_CHECKS: WakeCheckStore[] = [
  {
    store_name: "Situation store",
    create_tables: create_the_situation_store_tables,
    seed_belongs_to: (executor) =>
      ensure_the_situation_store_belongs_to(executor, {
        shop: "bloom",
        situation_id: "S-wake",
      }),
    check_on_wake: check_the_situation_store_tables_on_wake,
    table_to_break: "version_rows",
  },
  {
    store_name: "Person file store",
    create_tables: create_the_person_file_store_tables,
    seed_belongs_to: (executor) =>
      ensure_the_person_file_store_belongs_to(executor, {
        shop: "bloom",
        person_id: "person-meera",
      }),
    check_on_wake: check_the_person_file_store_tables_on_wake,
    table_to_break: "per_situation",
  },
  {
    store_name: "Address entry store",
    create_tables: create_the_address_entry_store_tables,
    seed_belongs_to: (executor) =>
      ensure_the_address_entry_store_belongs_to(executor, {
        shop: "bloom",
        address: "+919876543210",
      }),
    check_on_wake: check_the_address_entry_store_tables_on_wake,
    table_to_break: "address_owner",
  },
  {
    store_name: "Business register store",
    create_tables: create_the_business_register_store_tables,
    seed_belongs_to: (executor) =>
      ensure_the_business_register_store_belongs_to(executor, { shop: "bloom" }),
    check_on_wake: check_the_business_register_store_tables_on_wake,
    table_to_break: "number_rows",
  },
];

async function run_the_wake_check_row(
  executor_for: (database: DatabaseSync) => StoreSqlExecutor,
): Promise<void> {
  await run_the_four_wake_checks(executor_for);
}

async function run_the_four_wake_checks(
  executor_for: (database: DatabaseSync) => StoreSqlExecutor,
): Promise<void> {
  for (const store of THE_FOUR_WAKE_CHECKS) {
    const folder = mkdtempSync(join(tmpdir(), "registrar-wake-"));
    const database = new DatabaseSync(join(folder, "store.sqlite"));
    try {
      const executor = executor_for(database);
      store.create_tables(executor);
      store.seed_belongs_to(executor);
      const good = store.check_on_wake(executor);
      if (!good.ok) {
        fail(
          `An object with its saved tables must wake cleanly (${store.store_name}); got ${String(good.detail)}.`,
        );
      }
      const broken_table = store.table_to_break;
      executor.run(`DROP TABLE ${broken_table}`);
      executor.run(`CREATE TABLE ${broken_table} (something_else TEXT)`);
      const broken = store.check_on_wake(executor);
      if (broken.ok || broken.reason !== "cannot_read") {
        fail(
          `A request needing an unreadable table must get a typed failure (${store.store_name}).`,
        );
      }
      if (!broken.detail.includes(broken_table)) {
        fail(
          `The typed failure must name the table that cannot answer (${store.store_name}); got ${String(broken.detail)}.`,
        );
      }
      // An empty answer is not an answer: the broken table holds no rows, so a
      // product that answered [] would be lying.
      const wrong_answer = executor.read_all(`SELECT * FROM ${broken_table}`);
      if (wrong_answer.length !== 0) {
        fail("Fixture check: the broken table holds no rows, so an empty answer is a lie.");
      }
    } finally {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    }
  }
}

export async function assert_a_woken_object_checks_its_tables_first(): Promise<void> {
  await run_the_wake_check_row(node_sqlite_executor);
}

// ---------------------------------------------------------------------------
// EX-R29 / EX-R63: the person file keeps the highest version it has seen
// ---------------------------------------------------------------------------

type PersonFileCopyUnderTest = {
  write_one_situation_version: (input: {
    person_id: string;
    situation_id: string;
    version_number: number;
    kind_of_last_change: string;
    status: string;
    last_movement_time: string;
    current_understanding: string;
  }) => Promise<{ ok: boolean; already_held?: boolean }>;
  read_the_version_held: (situation_id: string) => Promise<number | undefined>;
  read_the_current_understanding: (
    situation_id: string,
  ) => Promise<string | undefined>;
};

function the_real_person_file_copy(
  executor: StoreSqlExecutor,
): PersonFileCopyUnderTest {
  return {
    write_one_situation_version: async (input) =>
      write_one_situation_version_into_the_person_file(executor, {
        ...input,
        numbers: [],
        waits: [],
        questions_asked_of_this_person: [],
        closed_or_open: "open",
      }),
    read_the_version_held: async (situation_id) => {
      const read = await read_the_version_held_for_a_situation(
        executor,
        situation_id,
      );
      if (!read.ok) {
        fail(`The person file could not read its held version: ${read.detail}`);
      }
      return read.value;
    },
    read_the_current_understanding: async (situation_id) =>
      executor.read_one<{ current_understanding: string }>(
        "SELECT current_understanding FROM per_situation WHERE situation_id = ?",
        situation_id,
      )?.current_understanding,
  };
}

/**
 * The fault the law names for the late-version rows: a copy that takes the
 * last version to arrive. The real person-file write runs; its read of the
 * held version is the dependency that is faulted, answering “nothing held”,
 * so a late version 6 overwrites version 7.
 */
function a_person_file_copy_that_takes_the_last_version_to_arrive(
  database: DatabaseSync,
): PersonFileCopyUnderTest {
  const real = node_sqlite_executor(database);
  const blind: StoreSqlExecutor = {
    ...real,
    read_one(statement, ...values) {
      if (statement.includes("SELECT version_held FROM per_situation")) {
        // It answers “nothing held yet”, so the late version is written over.
        return { version_held: 0 } as never;
      }
      return real.read_one(statement, ...values);
    },
  };
  return the_real_person_file_copy(blind);
}

/**
 * EX-R63 through the real save-path door: the person file holds 7 for s-50,
 * a write of 6 arrives late, and the file must still hold 7.
 */
async function run_the_late_version_through_the_save_path(
  open_person_file: () => PersonFileDoor,
): Promise<void> {
  const person_file = open_person_file();
  const seven = await write_version_into_person_file({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 7,
    current_understanding: "The parcel is late.",
    person_file,
  });
  if (!seven.ok) {
    fail("The first person-file write must land.");
  }
  const six = await write_version_into_person_file({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 6,
    current_understanding: "An older understanding.",
    person_file,
  });
  if (!six.ok) {
    fail("A late older write must be harmless, not an error.");
  }
  const held = await person_file.version_held_for_situation("person-meera", "S-50");
  if (held !== 7) {
    fail(`A late version 6 must never lower the held version 7; got ${String(held)}.`);
  }
}

/**
 * The fault the law names at person_file_door.ts:66: the in-memory door’s
 * held map stores the last number written, so a late version 6 replaces 7.
 * The product’s own in-memory door is the product here; only its held map is
 * faulted.
 */
function a_person_file_door_that_stores_the_last_number_written(): PersonFileDoor {
  const held = new Map<string, Map<string, number>>();
  function person_map(person_id: string): Map<string, number> {
    let map = held.get(person_id);
    if (map === undefined) {
      map = new Map();
      held.set(person_id, map);
    }
    return map;
  }
  return {
    async write_taken_in_situation_version(input) {
      person_map(input.person_id).set(input.situation_id, input.version_number);
      return { ok: true, already_held: false };
    },
    async version_held_for_situation(person_id, situation_id) {
      return held.get(person_id)?.get(situation_id);
    },
  };
}

async function run_the_person_file_keeps_the_highest_version_row(
  open_copy: () => PersonFileCopyUnderTest,
): Promise<void> {
  const copy = open_copy();
  const seven = await copy.write_one_situation_version({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 7,
    kind_of_last_change: "arrival_needs_work",
    status: "running",
    last_movement_time: "t7",
    current_understanding: "The parcel is late.",
  });
  if (!seven.ok) {
    fail("The first person-file write must land.");
  }
  const six = await copy.write_one_situation_version({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 6,
    kind_of_last_change: "arrival_needs_work",
    status: "running",
    last_movement_time: "t6",
    current_understanding: "An older understanding.",
  });
  if (!six.ok) {
    fail("A late older write must be harmless, not an error.");
  }
  const held = await copy.read_the_version_held("S-50");
  if (held !== 7) {
    fail(`A late version 6 must never lower the held version 7; got ${String(held)}.`);
  }
  const understanding = await copy.read_the_current_understanding("S-50");
  if (understanding !== "The parcel is late.") {
    fail("The late older version must not overwrite the newer understanding.");
  }
  const same = await copy.write_one_situation_version({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 7,
    kind_of_last_change: "arrival_needs_work",
    status: "running",
    last_movement_time: "t7",
    current_understanding: "The parcel is late.",
  });
  if (!same.ok || !same.already_held) {
    fail("A second write of the same version must be a harmless no-op.");
  }
}

/** EX-R29: the person file keeps the highest version it has seen when an older one arrives late. */
export async function assert_the_person_file_keeps_the_highest_version(): Promise<void> {
  await run_the_person_file_keeps_the_highest_version_row(() => {
    const database = new DatabaseSync(":memory:");
    create_the_person_file_store_tables(node_sqlite_executor(database));
    return the_real_person_file_copy(node_sqlite_executor(database));
  });
}

// ---------------------------------------------------------------------------
// EX-R30: only the named create doors make store object names
// ---------------------------------------------------------------------------

/**
 * The four create doors, as one set the object is given. The create-door set
 * is a dependency of the row: a test can take one class’s door away, which is
 * the broken version the law names for the create-doors row (“the address
 * entry class does not exist”), without any switch in product code.
 */
type TheFourCreateDoors = {
  create_situation_store_object: typeof create_situation_store_object;
  create_person_file_store_object: typeof create_person_file_store_object;
  create_address_entry_store_object: typeof create_address_entry_store_object;
  create_business_register_store_object: typeof create_business_register_store_object;
};

const THE_FOUR_CREATE_DOORS: TheFourCreateDoors = {
  create_situation_store_object,
  create_person_file_store_object,
  create_address_entry_store_object,
  create_business_register_store_object,
};

/** The broken version: the address entry class does not exist. */
const create_doors_without_the_address_entry_door: Partial<TheFourCreateDoors> = {
  create_situation_store_object,
  create_person_file_store_object,
  create_business_register_store_object,
};

async function run_the_create_doors_row(
  call_the_object_route: SituationObjectRoute,
  create_doors: Partial<TheFourCreateDoors>,
): Promise<void> {
  const create_situation = create_doors.create_situation_store_object;
  const create_person = create_doors.create_person_file_store_object;
  const create_address = create_doors.create_address_entry_store_object;
  const create_register = create_doors.create_business_register_store_object;
  for (const [class_name, create] of [
    ["Situation", create_situation],
    ["Person file", create_person],
    ["Address entry", create_address],
    ["Business register", create_register],
  ] as const) {
    if (create === undefined) {
      fail(
        `The ${class_name} class does not exist in the create-door set the object was given, so no ${class_name} object can be created through its named create door.`,
      );
    }
  }
  if (
    create_situation === undefined ||
    create_person === undefined ||
    create_address === undefined ||
    create_register === undefined
  ) {
    fail("A create door is missing; every data-holding class has one.");
  }
  const situation = create_situation({
    shop: "bloom",
    situation_id: "S-50",
  });
  const person = create_person({
    shop: "bloom",
    person_id: "person-meera",
  });
  const address = create_address({
    shop: "bloom",
    address: "+919876543210",
  });
  const register = create_register({ shop: "bloom" });
  if (!situation.ok || situation.value.object_name !== "bloom:S-50") {
    fail("The situation create door must make bloom:S-50.");
  }
  if (!person.ok || person.value.object_name !== "bloom:person:person-meera") {
    fail("The person-file create door must make bloom:person:person-meera.");
  }
  if (!address.ok || address.value.object_name !== "bloom:address:+919876543210") {
    fail("The address-entry create door must make bloom:address:<address>.");
  }
  if (!register.ok || register.value.object_name !== "bloom:register") {
    fail("The register create door must make bloom:register.");
  }
  const raw_name = create_situation({
    shop: "bloom",
    situation_id: "bloom:S-50",
  });
  if (raw_name.ok || raw_name.reason_kind !== "id_shape_wrong" ||
    raw_name.rule_id !== "R30"
  ) {
    fail("A raw name carrying its own shop must refuse id_shape_wrong.");
  }
  const no_shop = create_person({
    shop: "",
    person_id: "person-meera",
  });
  if (no_shop.ok || no_shop.reason_kind !== "id_shape_wrong" ||
    no_shop.rule_id !== "R30"
  ) {
    fail("A create door with no shop must refuse id_shape_wrong; there is no default shop.");
  }
  if (is_a_created_store_object_name("bloom:S-50", "situation_store")) {
    fail("A raw string is not a value the create door made.");
  }
  // The object route serves only a bare id; a name that carries its own shop
  // is refused there too.
  const answered = await call_the_object_route(
    request_with_settings({
      settings: { shop: "bloom", author: "conversation_manager" },
      situation_id: "bloom:S-99",
    }),
  );
  const body = await read_refusal(answered);
  if (
    answered.status === 200 ||
    body.ok !== false ||
    (body.reason_kind !== "id_shape_wrong" &&
      body.reason_kind !== "object_name_is_not_this_shops")
  ) {
    fail("The object route must refuse a situation id that carries its own shop.");
  }
}

export async function assert_each_store_class_is_created_through_its_named_door(): Promise<void> {
  const object = open_the_real_situation_object("bloom:S-50");
  try {
    await run_the_create_doors_row(object.call, THE_FOUR_CREATE_DOORS);
  } finally {
    object.close();
  }
}

// ---------------------------------------------------------------------------
// EX-R6: shops kept apart by object name and the one-row belongs-to table
// ---------------------------------------------------------------------------

async function run_the_shops_kept_apart_row(
  open_object: (object_name: string) => TheObjectUnderTest,
): Promise<void> {
  const bloom = create_situation_store_object({
    shop: "bloom",
    situation_id: "S-50",
  });
  if (!bloom.ok || bloom.value.object_name !== "bloom:S-50") {
    fail("The create door must make bloom:S-50.");
  }
  const bob = create_situation_store_object({
    shop: "bob",
    situation_id: "S-50",
  });
  if (!bob.ok || bob.value.object_name !== "bob:S-50") {
    fail("The same situation id in Bob must be bob:S-50.");
  }

  const bloom_object = open_object("bloom:S-50");
  const bob_object = open_object("bob:S-50");
  try {
    // Bloom’s own settings and object agree, and a write lands there.
    const saved = await bloom_object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "S-50",
        path: "/accept_write",
        method: "POST",
        body: { raw_write: build_fixture_situation_write_body({ situation_id: "S-50" }) },
      }),
    );
    if (saved.status !== 200) {
      fail(`Bloom’s settings and Bloom’s object must agree; got HTTP ${saved.status}.`);
    }
    const saved_version_count = bloom_object.read_situation_version_count();

    // Bob’s object refuses Bloom’s settings.
    const refused = await bob_object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "S-50",
      }),
    );
    const refused_body = await read_refusal(refused);
    if (
      refused_body.ok !== false ||
      refused_body.reason_kind !== "object_name_is_not_this_shops" ||
      refused_body.rule_id !== "R35"
    ) {
      fail(
        "Bob’s object must refuse Bloom’s settings with object_name_is_not_this_shops and rule R35.",
      );
    }

    // Bloom’s data reads unchanged after the refused cross-shop request.
    if (saved_version_count !== 1) {
      fail("Bloom’s write must land in Bloom’s own object.");
    }
    if (bloom_object.read_situation_version_count() !== saved_version_count) {
      fail("Bloom’s data must read unchanged after Bob’s refused request.");
    }
    if (bloom_object.read_belongs_to_shop() !== "bloom") {
      fail("Bloom’s belongs-to row must still name Bloom.");
    }
    if (bob_object.read_belongs_to_shop() !== undefined) {
      fail("Bob’s object must not have written a belongs-to row for Bloom’s request.");
    }

    // A message id that carries its own shop is refused.
    const forged_full_name = await bloom_object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "bloom:S-99",
      }),
    );
    const forged_body = await read_refusal(forged_full_name);
    if (forged_body.ok !== false || forged_body.reason_kind !== "id_shape_wrong") {
      fail("A message id that carries its own shop must refuse id_shape_wrong.");
    }

    // A forged shop field in the body refuses.
    const forged_shop_in_body = create_situation_write_request({
      ...build_fixture_situation_write_body(),
      shop_id: "bob",
    });
    if (forged_shop_in_body.ok || forged_shop_in_body.reason_kind !== "shape_wrong") {
      fail("A forged shop field in the body must refuse shape_wrong.");
    }
  } finally {
    bloom_object.close();
    bob_object.close();
  }
}

export async function assert_bloom_and_bob_stay_apart_and_a_forged_shop_refuses(): Promise<void> {
  await run_the_shops_kept_apart_row(open_the_real_situation_object);
}

// ---------------------------------------------------------------------------
// EX-R35: the object name is checked against the message id
// ---------------------------------------------------------------------------

async function run_the_object_name_mismatch_row(
  open_object: (object_name: string) => TheObjectUnderTest,
): Promise<void> {
  const object = open_object("bloom:S-42");
  try {
    const another = await object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "S-99",
      }),
    );
    const another_body = await read_refusal(another);
    if (
      another_body.ok !== false ||
      (another_body.reason_kind !== "object_name_is_not_this_shops" &&
        another_body.reason_kind !== "id_shape_wrong")
    ) {
      fail("A message naming another situation must refuse.");
    }
    const bobs_id = await object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "bob:S-42",
      }),
    );
    const bobs_body = await read_refusal(bobs_id);
    if (bobs_body.ok !== false || bobs_body.reason_kind !== "id_shape_wrong") {
      fail("A message id naming Bob’s object must refuse id_shape_wrong.");
    }
    if (object.read_situation_version_count() !== 0) {
      fail("A refused name must save nothing.");
    }
    if (object.read_belongs_to_shop() !== undefined) {
      fail("A refused name must write no belongs-to row.");
    }
  } finally {
    object.close();
  }
}

export async function assert_the_object_name_mismatch_refuses_and_saves_nothing(): Promise<void> {
  await run_the_object_name_mismatch_row(open_the_real_situation_object);
}

// ---------------------------------------------------------------------------
// EX-R6b / EX-R103: the settings header
// ---------------------------------------------------------------------------

/**
 * The entry half: the caller’s Bob header reaches the entry, and the entry
 * must write Bloom’s settings itself and address bloom:<id>. The header is
 * checked before the name: the object’s own check is what the header is for.
 */
async function run_the_entry_half(forward: TheEntryTheRowRuns): Promise<void> {
  const entry_store = a_stand_in_store_namespace_that_records();
  const forwarded_answer = await forward(
    new Request("https://situation-registrar/situation/accept_write", {
      method: "POST",
      headers: new Headers({
        "content-type": "application/json",
        [THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME]: JSON.stringify({
          TEND_SHOP: "bob",
          TEND_AUTHOR: "conversation_manager",
        }),
      }),
      body: JSON.stringify({
        raw_write: build_fixture_situation_write_body({ situation_id: "S-50" }),
      }),
    }),
    entry_store.namespace,
  );
  if (!forwarded_answer.ok) {
    fail("The entry must forward the write to the situation store.");
  }
  if (entry_store.requests_forwarded.length !== 1) {
    fail("The entry must forward exactly one request to the situation store.");
  }
  const forwarded = entry_store.requests_forwarded[0]!;
  const forwarded_settings =
    read_the_private_door_settings_from_the_request_header(forwarded);
  if (
    !forwarded_settings.ok ||
    forwarded_settings.settings.shop !== "bloom" ||
    forwarded_settings.settings.author !== "conversation_manager"
  ) {
    fail(
      "The forwarded request must carry Bloom’s settings from env.TEND_SHOP/TEND_AUTHOR.",
    );
  }
  if (
    (forwarded.headers.get(THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME) ?? "").includes(
      "bob",
    )
  ) {
    fail("The caller’s Bob header must never survive the entry.");
  }
  if (
    entry_store.names_asked.length !== 1 ||
    entry_store.names_asked[0] !== "bloom:S-50"
  ) {
    fail(
      `The entry must ask SITUATION_STORE for bloom:S-50; it asked ${entry_store.names_asked.join(", ") || "nothing"}.`,
    );
  }
}

async function run_the_settings_header_row(
  open_object: (object_name: string) => TheObjectUnderTest,
  forward: TheEntryTheRowRuns = the_real_entry,
): Promise<void> {
  // The entry always writes the header itself, overwriting the caller’s.
  const incoming = new Headers({
    [THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME]: JSON.stringify({
      TEND_SHOP: "bob",
      TEND_AUTHOR: "conversation_manager",
    }),
  });
  set_the_private_door_settings_header_on(incoming, {
    shop: "bloom",
    author: "conversation_manager",
  });
  const on_the_header = incoming.get(THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME);
  if (on_the_header === null || !on_the_header.includes("bloom")) {
    fail("The entry must overwrite the caller’s header with Bloom’s settings.");
  }
  if (on_the_header.includes("bob")) {
    fail("The caller’s Bob header must never survive the entry.");
  }

  // Exactly one source: props win; vars are never mixed in for a missing name.
  const from_props = read_the_private_door_settings({
    props: { TEND_SHOP: "bloom", TEND_AUTHOR: "conversation_manager" },
    vars: { TEND_SHOP: "bob", TEND_AUTHOR: "situation_worker" },
  });
  if (!from_props.ok || from_props.settings.shop !== "bloom") {
    fail("When props are supplied, the settings come from props only.");
  }
  const mixed = read_the_private_door_settings({
    props: { TEND_SHOP: "bloom" },
    vars: { TEND_AUTHOR: "conversation_manager" },
  });
  if (mixed.ok || mixed.reason_kind !== "private_door_settings_missing") {
    fail("A name missing from the chosen source must refuse; never mix props and vars.");
  }

  await run_the_entry_half(forward);

  // The object half: a caller’s Bob header reaching Bloom’s object refuses and
  // saves nothing; Bloom’s own header saves in Bloom’s object only.
  const bloom_object = open_object("bloom:S-50");
  const bob_object = open_object("bob:S-50");
  try {
    const with_bobs_header = await bloom_object.call(
      request_with_settings({
        settings: { shop: "bob", author: "conversation_manager" },
        situation_id: "S-50",
      }),
    );
    const refused_body = await read_refusal(with_bobs_header);
    if (
      refused_body.ok !== false ||
      refused_body.reason_kind !== "object_name_is_not_this_shops"
    ) {
      fail("Bloom’s object must refuse a header naming Bob.");
    }
    if (bloom_object.read_situation_version_count() !== 0) {
      fail("The refused request must save nothing in Bloom’s object.");
    }
    if (bloom_object.read_belongs_to_shop() !== undefined) {
      fail("The refused request must write no belongs-to row.");
    }

    const saved = await bloom_object.call(
      request_with_settings({
        settings: { shop: "bloom", author: "conversation_manager" },
        situation_id: "S-50",
        path: "/accept_write",
        method: "POST",
        body: { raw_write: build_fixture_situation_write_body({ situation_id: "S-50" }) },
      }),
    );
    if (saved.status !== 200) {
      fail(`Bloom’s own header must save; got HTTP ${saved.status}.`);
    }
    if (bloom_object.read_situation_version_count() !== 1) {
      fail("The write must be saved in bloom:<id>.");
    }
    if (bloom_object.read_belongs_to_shop() !== "bloom") {
      fail("The bloom object’s belongs-to row must name bloom.");
    }
    if (bob_object.read_situation_version_count() !== 0) {
      fail("Nothing may be saved in Bob’s object.");
    }
  } finally {
    bloom_object.close();
    bob_object.close();
  }
}

/**
 * The fault the no-settings row must catch: a settings reader that falls back
 * to a default shop when the header is missing, so a request that carries no
 * settings is served as Bloom instead of being refused.
 */
function a_settings_reader_that_falls_back_to_a_default_shop(
  request: Request,
): ThePrivateDoorSettingsOutcome {
  const read = read_the_private_door_settings_from_the_request_header(request);
  if (!read.ok && read.reason_kind === "private_door_settings_missing") {
    return {
      ok: true,
      settings: { shop: "bloom", author: "conversation_manager" },
    };
  }
  return read;
}

/**
 * The fault the settings-header row must catch at the object: a reader that
 * answers the object’s own name’s shop whatever header arrived, so the
 * caller’s Bob header is served as Bloom instead of being refused.
 */
function a_settings_reader_that_answers_the_objects_own_shop(
  object_name: string,
): (request: Request) => ThePrivateDoorSettingsOutcome {
  const own_shop = object_name.slice(0, object_name.indexOf(":"));
  return (request) => {
    const header = read_the_private_door_settings_from_the_request_header(request);
    if (!header.ok) {
      return header;
    }
    return {
      ok: true,
      settings: { shop: own_shop, author: header.settings.author },
    };
  };
}

async function run_the_no_settings_row(
  open_object: (object_name: string) => TheObjectUnderTest,
): Promise<void> {
  // The entry half: with no settings in vars and no props, the real entry
  // refuses before it reaches any store object.
  const entry_store = a_stand_in_store_namespace_that_records();
  const answered_by_the_entry = await handle_registrar_watched_request(
    new Request("https://situation-registrar/situation/read_tip?situation_id=S-50"),
    the_entry_env_of_the_test_pool({
      situation_store: entry_store.namespace,
      settings: {},
    }),
  );
  const entry_body = await read_refusal(answered_by_the_entry);
  if (
    answered_by_the_entry.status !== 400 ||
    entry_body.ok !== false ||
    entry_body.reason_kind !== "private_door_settings_missing" ||
    entry_body.rule_id !== "R103"
  ) {
    fail(
      "No settings in vars or props must refuse private_door_settings_missing with rule id R103.",
    );
  }
  if (
    entry_store.names_asked.length !== 0 ||
    entry_store.requests_forwarded.length !== 0
  ) {
    fail("A request with no settings must never reach the situation store.");
  }

  const object = open_object("bloom:S-50");
  try {
    const answered = await object.call(
      request_with_settings({
        settings: null,
        situation_id: "S-50",
      }),
    );
    const body = await read_refusal(answered);
    if (
      body.ok !== false ||
      body.reason_kind !== "private_door_settings_missing" ||
      body.rule_id !== "R103"
    ) {
      fail("No settings header must refuse private_door_settings_missing with rule id R103.");
    }
    if (object.read_situation_version_count() !== 0) {
      fail("A request with no settings must save nothing.");
    }
    if (object.read_belongs_to_shop() !== undefined) {
      fail("A request with no settings must write no belongs-to row.");
    }
  } finally {
    object.close();
  }
}

export async function assert_the_settings_header_is_written_by_the_entry_and_required_by_the_object(): Promise<void> {
  await run_the_settings_header_row(open_the_real_situation_object);
}

export async function assert_the_object_refuses_a_request_with_no_settings_header(): Promise<void> {
  await run_the_no_settings_row(open_the_real_situation_object);
}

// ---------------------------------------------------------------------------
// EX-R37 / EX-R38: read doors answer after a restart; down is typed; never half
// ---------------------------------------------------------------------------

async function run_the_read_doors_row(input: {
  executor_for_a_down_store: (database: DatabaseSync) => StoreSqlExecutor;
}): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-read-doors-"));
  const situation_path = join(folder, "situation.sqlite");
  const register_path = join(folder, "register.sqlite");
  const person_path = join(folder, "person.sqlite");
  const address_path = join(folder, "address.sqlite");
  let situation_database = new DatabaseSync(situation_path);
  const register_database = new DatabaseSync(register_path);
  const person_database = new DatabaseSync(person_path);
  const address_database = new DatabaseSync(address_path);
  try {
    let situation = node_sqlite_executor(situation_database);
    create_the_situation_store_tables(situation);
    ensure_the_situation_store_belongs_to(situation, {
      shop: "bloom",
      situation_id: "S-50",
    });
    let door = create_the_situation_store_door(situation);
    let transaction = door.begin_situation_save_transaction("S-50");
    transaction.append_version_row(
      a_version({
        situation_id: "S-50",
        version_number: 1,
        idempotency_key: "idem-read-1",
        belongs_to_person_id: "person-meera",
        numbers_first_recorded: [
          { number_kind: "order", number: "8830", source: "business_system" },
        ],
      }),
    );
    transaction.upsert_wait_row(
      create_situation_wait_row({
        wait_id: "W-read",
        situation_id: "S-50",
        open_or_ended: "open",
        what_it_waits_on: "carrier_answer",
        what_ends_it: "carrier_reply",
        written_in_version: 1,
      }),
    );
    transaction.commit();

    situation_database.close();
    situation_database = new DatabaseSync(situation_path);
    situation = node_sqlite_executor(situation_database);
    door = create_the_situation_store_door(situation);
    const tip = door.read_tip_snapshot_for_situation("S-50");
    const history = door.list_version_rows("S-50");
    const waits = door.list_open_wait_rows("S-50");
    const current = door.read_current_understanding("S-50");
    const person_id = door.read_belongs_to_person_id("S-50");
    if (!tip.ok || tip.tip.newest_version !== 1) {
      fail("After a restart the tip read door must answer.");
    }
    if (history.length !== 1) {
      fail("After a restart the full-history read door must answer.");
    }
    if (waits.length !== 1) {
      fail("After a restart the open-waits read door must answer.");
    }
    if (person_id !== "person-meera") {
      fail("After a restart the person read door must answer the stored person.");
    }
    if (typeof current !== "string") {
      fail("After a restart the current-understanding read door must answer.");
    }

    // The register, down: a typed cannot-read, never an empty list.
    register_database.close();
    const down_read = read_the_situations_under_a_number(
      input.executor_for_a_down_store(register_database),
      "order",
      "8830",
    );
    if (down_read.ok || down_read.reason !== "cannot_read") {
      fail("A down register store must answer a typed cannot-read, never an empty list.");
    }

    // The person file, down: a typed cannot-read, never undefined.
    person_database.close();
    const down_person = await read_the_version_held_for_a_situation(
      input.executor_for_a_down_store(person_database),
      "S-50",
    );
    if (down_person.ok || down_person.reason !== "cannot_read") {
      fail("A down person-file store must answer a typed cannot-read, never undefined.");
    }

    // The address entry, down: a typed cannot-read, never “no person”.
    address_database.close();
    const down_address = look_up_the_person_for_an_address(
      input.executor_for_a_down_store(address_database),
    );
    if (down_address.ok || down_address.reason !== "cannot_read") {
      fail("A down address entry must answer a typed cannot-read, never “no person”.");
    }

    // The register’s created-row read door, down: typed cannot-read.
    const down_created = read_the_created_rows(
      input.executor_for_a_down_store(register_database),
    );
    if (down_created.ok || down_created.reason !== "cannot_read") {
      fail("A down register must answer a typed cannot-read for created rows.");
    }

    // The real person-file Durable Object door, its store down: a typed
    // cannot-read, never undefined (R37).
    const person_file_door = create_person_file_door_calling_a_durable_object({
      person_file_object_for: () => ({
        fetch: async () =>
          new Response("the person file store is down", { status: 503 }),
      }),
    });
    const door_answer = await person_file_door.version_held_for_situation(
      "person-meera",
      "S-50",
    );
    if (door_answer === undefined) {
      fail("The person-file door must never answer undefined when its store is down.");
    }
    if (typeof door_answer === "object" && door_answer !== null) {
      if (door_answer.ok !== false || door_answer.reason !== "cannot_read") {
        fail("The person-file door must answer a typed cannot-read when its store is down.");
      }
    } else if (typeof door_answer !== "number") {
      fail("The person-file door must answer a version or a typed cannot-read.");
    }
    const unreachable_door = create_person_file_door_calling_a_durable_object({
      person_file_object_for: () => ({
        fetch: async () => {
          throw new Error("connection refused");
        },
      }),
    });
    const unreachable_answer = await unreachable_door.version_held_for_situation(
      "person-meera",
      "S-50",
    );
    if (
      unreachable_answer === undefined ||
      typeof unreachable_answer !== "object" ||
      unreachable_answer === null ||
      unreachable_answer.ok !== false ||
      unreachable_answer.reason !== "cannot_read"
    ) {
      fail("An unreachable person-file store must answer the typed cannot-read, never undefined.");
    }

    // The tip route, its store down: a 503 typed cannot-read, not a tip of 0.
    const broken_database = new DatabaseSync(join(folder, "broken.sqlite"));
    try {
      const broken_executor = node_sqlite_executor(broken_database);
      create_the_situation_store_tables(broken_executor);
      ensure_the_situation_store_belongs_to(broken_executor, {
        shop: "bloom",
        situation_id: "S-50",
      });
      broken_executor.run("DROP TABLE version_rows");
      broken_executor.run("CREATE TABLE version_rows (something_else TEXT)");
      const object = new SituationStoreDurableObject(
        durable_object_state_named("bloom:S-50", broken_executor),
        {} as never,
      );
      const answered = await object.fetch(
        request_with_settings({
          settings: { shop: "bloom", author: "conversation_manager" },
          situation_id: "S-50",
        }),
      );
      const body = (await answered.json()) as { ok?: boolean; reason?: string };
      if (answered.status !== 503 || body.ok !== false || body.reason !== "cannot_read") {
        fail("A down tip route must answer 503 with a typed cannot-read, not a tip of 0.");
      }
    } finally {
      broken_database.close();
    }
  } finally {
    for (const database of [
      situation_database,
      register_database,
      person_database,
      address_database,
    ]) {
      try {
        database.close();
      } catch {
        // already closed
      }
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function assert_read_doors_answer_after_restart_and_never_half(): Promise<void> {
  await run_the_read_doors_row({ executor_for_a_down_store: node_sqlite_executor });
}

/**
 * The executor the half-save row runs the real store door over. After every
 * statement it fires the row’s read (through a second connection, as a second
 * request would read), and `keep_the_transaction` decides whether the save’s
 * work runs inside one SQLite transaction. With the transaction a reader never
 * sees the half-save; without it every statement lands at once and it does.
 */
function an_executor_that_observes_after_each_statement(
  database: DatabaseSync,
  observe: () => void,
  keep_the_transaction: boolean,
): StoreSqlExecutor {
  const real = node_sqlite_executor(database);
  return {
    run(statement, ...values) {
      real.run(statement, ...values);
      observe();
    },
    read_all: (statement, ...values) => real.read_all(statement, ...values),
    read_one: (statement, ...values) => real.read_one(statement, ...values),
    with_one_transaction: (work) =>
      keep_the_transaction ? real.with_one_transaction(work) : work(),
  };
}

async function run_the_half_save_row(
  keep_the_transaction: boolean,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-half-save-"));
  const path = join(folder, "situation.sqlite");
  const database = new DatabaseSync(path);
  // A second connection stands for a second request reading the same object.
  const reader = new DatabaseSync(path);
  const read_during_the_save: (string | undefined)[] = [];
  const reader_door = create_the_situation_store_door(
    node_sqlite_executor(reader),
  );
  try {
    const setup = node_sqlite_executor(database);
    create_the_situation_store_tables(setup);
    ensure_the_situation_store_belongs_to(setup, {
      shop: "bloom",
      situation_id: "S-50",
    });
    const executor = an_executor_that_observes_after_each_statement(
      database,
      () => {
        try {
          read_during_the_save.push(
            reader_door.read_version_row("S-50", 1)?.idempotency_key,
          );
        } catch {
          // A reader that cannot read at all sees nothing; that is not the half-save.
          read_during_the_save.push(undefined);
        }
      },
      keep_the_transaction,
    );
    const door = create_the_situation_store_door(executor);
    const transaction = door.begin_situation_save_transaction("S-50");
    transaction.append_version_row(
      a_version({
        situation_id: "S-50",
        version_number: 1,
        idempotency_key: "idem-half-1",
      }),
    );
    transaction.commit();
    if (read_during_the_save.some((key) => key !== undefined)) {
      fail("A read during a save must not see the half-saved version.");
    }
    if (reader_door.read_version_row("S-50", 1) === undefined) {
      fail("After commit the read must see version 1.");
    }
  } finally {
    reader.close();
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function assert_a_read_during_a_save_is_never_half(): Promise<void> {
  await run_the_half_save_row(true);
}

// ---------------------------------------------------------------------------
// EX-R39: the address entry’s answers, and a down lookup is not “unknown”
// ---------------------------------------------------------------------------

async function run_the_address_entry_row(
  executor_for_a_down_store: (database: DatabaseSync) => StoreSqlExecutor,
): Promise<void> {
  await run_the_address_entry_answers(executor_for_a_down_store);
}

async function run_the_address_entry_answers(
  executor_for_a_down_store: (database: DatabaseSync) => StoreSqlExecutor,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-address-"));
  const path = join(folder, "address.sqlite");
  let database = new DatabaseSync(path);
  try {
    let executor = node_sqlite_executor(database);
    create_the_address_entry_store_tables(executor);
    ensure_the_address_entry_store_belongs_to(executor, {
      shop: "bloom",
      address: "+919876543210",
    });
    const unknown = look_up_the_person_for_an_address(executor);
    if (!unknown.ok || unknown.value !== null) {
      fail("An unknown address must answer no person.");
    }
    const first = bind_an_address_to_a_person(executor, {
      person_id: "person-meera",
      since_when: "t1",
    });
    if (!first.ok || first.person_id !== "person-meera" || first.already_bound) {
      fail("The first bind must make Meera the owner once.");
    }
    const second = bind_an_address_to_a_person(executor, {
      person_id: "person-kabir",
      since_when: "t2",
    });
    if (!second.ok || second.person_id !== "person-meera" || !second.already_bound) {
      fail("A second bind must answer Meera, the first owner, not a second person.");
    }

    database.close();
    database = new DatabaseSync(path);
    executor = node_sqlite_executor(database);
    const after_restart = look_up_the_person_for_an_address(executor);
    if (!after_restart.ok || after_restart.value !== "person-meera") {
      fail("After a restart the address entry must still answer Meera.");
    }
    database.close();
    const down = look_up_the_person_for_an_address(
      executor_for_a_down_store(database),
    );
    if (down.ok || down.reason !== "cannot_read") {
      fail("A down lookup must answer a typed cannot-read, never unknown.");
    }
    database = new DatabaseSync(path);
  } finally {
    try {
      database.close();
    } catch {
      // already closed
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function assert_address_entry_answers_no_person_then_the_first_owner(): Promise<void> {
  await run_the_address_entry_row(node_sqlite_executor);
}

export async function assert_a_down_address_lookup_is_never_unknown(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-address-down-"));
  const database = new DatabaseSync(join(folder, "address.sqlite"));
  try {
    create_the_address_entry_store_tables(node_sqlite_executor(database));
    await run_the_address_entry_answers(() =>
      a_store_that_answers_empty_when_it_cannot_read(database),
    );
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// EX-R81 / EX-R82: the write body is shape 3 (previous 2)
// ---------------------------------------------------------------------------

type CreateWriteRequest = (raw: unknown) =>
  | { ok: true; write: Record<string, unknown> }
  | { ok: false; reason_kind?: string; rule_id?: string };

async function run_the_write_request_shape_row(
  create: CreateWriteRequest,
): Promise<void> {
  const moving = create(
    build_fixture_situation_write_body({
      where_the_work_stands_after: "waiting",
    }),
  );
  if (!moving.ok) {
    fail("A write with the required fields must be accepted.");
  }
  if (moving.write.where_the_work_stands_after !== "waiting") {
    fail("(a) A write that moves state must carry where_the_work_stands_after.");
  }
  const still = create(build_fixture_situation_write_body());
  if (!still.ok) {
    fail("(b) A write that does not move state may omit where_the_work_stands_after.");
  }
  if ("where_the_work_stands_after" in still.write) {
    fail("(b) An omitted where_the_work_stands_after must stay omitted.");
  }
  const missing_caused_by = create(
    (() => {
      const body = build_fixture_situation_write_body();
      delete body.caused_by;
      return body;
    })(),
  );
  if (missing_caused_by.ok || missing_caused_by.reason_kind !== "shape_wrong") {
    fail("A write with no caused_by must refuse shape_wrong.");
  }
  const causer = create({
    ...build_fixture_situation_write_body(),
    causer_person_id: "person-meera",
  });
  if (causer.ok || causer.reason_kind !== "shape_wrong") {
    fail("(c) causer_person_id must refuse shape_wrong.");
  }
  const shop_in_body = create({
    ...build_fixture_situation_write_body(),
    shop_id: "bob",
  });
  if (shop_in_body.ok || shop_in_body.reason_kind !== "shape_wrong") {
    fail("A shop id in the body must refuse shape_wrong.");
  }
}

/**
 * A write body of HEAD’s shape that carries causer_person_id. It is valid for
 * the old code in every other field, so a door that refuses it can only be
 * refusing the causer, and a door that accepts it is the broken version the
 * law names (“a body with causer_person_id accepted”).
 */
function a_body_of_the_old_shape_carrying_a_causer(
  shape_version: number,
): Record<string, unknown> {
  return {
    shape_version,
    situation_id: "S-meera-1",
    built_on_version: 0,
    idempotency_key: "idem-old-shape",
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    causer_person_id: "person-meera",
    numbers_first_recorded: [],
    why: "new_arrival",
    partners: {},
    payload: { arrival_reference: "arr-1" },
  };
}

/**
 * The causer half of the shape rows: a body carrying causer_person_id must
 * refuse shape_wrong. The previous shape runs first, because that is the old
 * code’s own shape: there its acceptance of the causer is the fault, while at
 * shape 3 it would refuse for the newer version instead.
 */
async function run_the_causer_body_must_refuse_row(
  create: CreateWriteRequest,
): Promise<void> {
  for (const shape_version of [
    PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
    CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  ]) {
    const with_causer = create(a_body_of_the_old_shape_carrying_a_causer(shape_version));
    if (with_causer.ok) {
      fail(
        `(c) A body with causer_person_id must refuse shape_wrong at shape ${shape_version}; it was accepted.`,
      );
    }
    if (with_causer.reason_kind !== "shape_wrong") {
      fail(
        `(c) A body with causer_person_id must refuse shape_wrong at shape ${shape_version}; got ${String(with_causer.reason_kind)}.`,
      );
    }
  }
}

export async function assert_the_write_request_carries_its_required_fields(): Promise<void> {
  await run_the_write_request_shape_row(
    create_situation_write_request as CreateWriteRequest,
  );
}

async function run_the_shape_versions_row(
  create: CreateWriteRequest,
  create_as_old_code: CreateWriteRequest,
): Promise<void> {
  for (const shape_version of [
    CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
  ]) {
    const created = create(
      build_fixture_situation_write_body({
        shape_version,
        team: "Bloom support",
      }),
    );
    if (!created.ok) {
      fail(`Shape ${shape_version} must be accepted by new code.`);
    }
    if (created.write.shape_version !== shape_version) {
      fail("The created write must record the shape version it was sent with.");
    }
    if (created.write.team !== "Bloom support") {
      fail("The shape module must accept the team field on a first version.");
    }
    const with_causer = create({
      ...build_fixture_situation_write_body({ shape_version }),
      causer_person_id: "person-meera",
    });
    if (with_causer.ok || with_causer.reason_kind !== "shape_wrong") {
      fail(`Shape ${shape_version} with causer_person_id must refuse shape_wrong.`);
    }
  }
  if (
    CURRENT_SITUATION_WRITE_SHAPE_VERSION !== 3 ||
    PREVIOUS_SITUATION_WRITE_SHAPE_VERSION !== 2
  ) {
    fail("The current shape must be 3 and the previous 2.");
  }
  const old_code_with_three = create_as_old_code(
    build_fixture_situation_write_body({ shape_version: 3 }),
  );
  if (
    old_code_with_three.ok ||
    (old_code_with_three.reason_kind !== "unknown_shape_version" &&
      old_code_with_three.reason_kind !== "shape_wrong")
  ) {
    fail("Old code must refuse shape 3 with unknown_shape_version or shape_wrong.");
  }
}

export async function assert_write_shape_three_and_two_accepted_and_causer_refused(): Promise<void> {
  await run_the_shape_versions_row(
    create_situation_write_request as CreateWriteRequest,
    create_situation_write_request_as_old_code as CreateWriteRequest,
  );
}

/** EX-R81: a save through the real store records the shape number and the person. */
export async function assert_a_saved_version_records_the_shape_number_and_the_person(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-shape-save-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  try {
    const executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, {
      shop: "bloom",
      situation_id: "S-shape",
    });
    const door = create_the_situation_store_door(executor);
    const saved = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-shape",
        shape_version: PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
        idempotency_key: "idem-shape-2",
      }),
      {
        ...the_register_writers_a_test_save_passes(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
        tip_store: door,
        situation_store: door,
      },
    );
    if (!saved.ok || !("version_number" in saved)) {
      fail("A shape-2 write on the real store must save.");
    }
    const row = door.read_version_row("S-shape", saved.version_number);
    if (row === undefined) {
      fail("The saved version must be readable.");
    }
    if (row.shape_version !== PREVIOUS_SITUATION_WRITE_SHAPE_VERSION) {
      fail("The version row must record the shape number the writer sent.");
    }
    if (row.belongs_to_person_id !== "person-meera") {
      fail("The version row must store the person the write named.");
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// EX-R97: a store door and a hearer door that answer late are awaited
// ---------------------------------------------------------------------------

type DelayedHearer = {
  door: HearerDoor;
  apply_now: () => void;
  applied: () => boolean;
};

function a_hearer_door_that_answers_only_when_applied(): DelayedHearer {
  const registry = create_in_memory_hearer_door_registry();
  const inner = registry.get_hearer("memory_and_knowledge")!;
  let release: (() => void) | undefined;
  let applied = false;
  return {
    door: {
      apply_pending_notice: (payload) =>
        new Promise<HearerApplyResult>((resolve) => {
          release = () => {
            applied = true;
            void inner.apply_pending_notice(payload).then(resolve);
          };
        }),
    },
    apply_now: () => {
      if (!applied) release?.();
    },
    applied: () => applied,
  };
}

/**
 * The fault: the door answers `{ok:true}` before it applies anything, and the
 * apply itself waits until the row releases it. The hearer it stands in front
 * of is the product’s own in-memory hearer, so the effect is real, just late.
 * A caller that trusts the early answer marks the row delivered too soon.
 */
function a_hearer_door_that_answers_before_it_applies(): DelayedHearer {
  const inner = create_in_memory_hearer_door_registry().get_hearer(
    "memory_and_knowledge",
  )!;
  let applied = false;
  let apply_later: (() => void) | undefined;
  return {
    door: {
      apply_pending_notice: (payload) =>
        new Promise<HearerApplyResult>((resolve) => {
          apply_later = () => {
            void inner.apply_pending_notice(payload).then(() => {
              applied = true;
            });
          };
          // The fault: the answer is given now, the apply comes only later.
          resolve({ ok: true, already_applied: false });
        }),
    },
    apply_now: () => {
      apply_later?.();
    },
    applied: () => applied,
  };
}

function a_hearer_registry_with(door: HearerDoor): HearerDoorRegistry {
  return {
    ...create_in_memory_hearer_door_registry(),
    get_hearer: () => door,
  };
}

async function run_the_async_doors_row(
  open_hearer: () => DelayedHearer,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const transaction = store.begin_situation_save_transaction("S-50");
  transaction.append_version_row(
    a_version({
      situation_id: "S-50",
      version_number: 1,
      idempotency_key: "idem-async-1",
      belongs_to_person_id: "person-meera",
    }),
  );
  transaction.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id: "S-50",
      version_number: 1,
      hearer: "memory_and_knowledge",
      notice_kind: "arrival_needs_work",
      delivered: false,
      attempt_count: 0,
    }),
  );
  transaction.commit();

  const hearer = open_hearer();
  const drain_answer = run_deliver_pending_notices({
    situation_id: "S-50",
    situation_store: store,
    hearer_doors: a_hearer_registry_with(hearer.door),
    delivery_retry_alarm: create_in_memory_delivery_retry_alarm_door(),
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  let drain_settled = false;
  const settled_drain_answer = drain_answer.then((result) => {
    drain_settled = true;
    return result;
  });
  const early = await Promise.race([
    settled_drain_answer,
    Promise.resolve("still pending" as const),
  ]);
  if (early !== "still pending") {
    fail("The drain must not finish before the hearer door settles.");
  }
  await new Promise((resolve) => setImmediate(resolve));
  if (drain_settled && !hearer.applied()) {
    fail("The drain finished and marked the row while the hearer had not applied.");
  }
  hearer.apply_now();
  await drain_answer;
  const pending = store.list_undelivered_pending_notice_rows("S-50");
  if (pending.length !== 0) {
    fail("The delivered hearer row must be marked delivered.");
  }

  // deliver_one awaits the hearer door the same way.
  const store_two = create_in_memory_situation_store_for_save();
  const hearer_two = open_hearer();
  const one_answer = deliver_one_pending_notice({
    pending_row: create_pending_notice_row({
      situation_id: "S-51",
      version_number: 1,
      hearer: "memory_and_knowledge",
      notice_kind: "arrival_needs_work",
      delivered: false,
      attempt_count: 0,
    }),
    hearer_doors: a_hearer_registry_with(hearer_two.door),
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: store_two,
  });
  let one_settled = false;
  const settled_one_answer = one_answer.then((result) => {
    one_settled = true;
    return result;
  });
  const one_early = await Promise.race([
    settled_one_answer,
    Promise.resolve("still pending" as const),
  ]);
  if (one_early !== "still pending") {
    fail("deliver_one_pending_notice must not finish before the hearer door settles.");
  }
  await new Promise((resolve) => setImmediate(resolve));
  if (one_settled && !hearer_two.applied()) {
    fail("deliver_one_pending_notice finished while the hearer had not applied.");
  }
  hearer_two.apply_now();
  const one_result = await one_answer;
  if (!one_result.ok) {
    fail("A late hearer answer must not be treated as failed.");
  }
}

function a_person_file_door_that_answers_only_when_released(): {
  door: PersonFileDoor;
  release: () => void;
  applied: () => boolean;
} {
  const inner = create_in_memory_person_file_door();
  let release: (() => void) | undefined;
  let applied = false;
  let first_write = true;
  return {
    door: {
      ...inner,
      write_taken_in_situation_version: (input) => {
        if (!first_write) {
          return inner.write_taken_in_situation_version(input);
        }
        first_write = false;
        return new Promise((resolve) => {
          release = () => {
            applied = true;
            void inner.write_taken_in_situation_version(input).then(resolve);
          };
        });
      },
    },
    release: () => release?.(),
    applied: () => applied,
  };
}

async function run_the_delayed_store_row(
  open_person_file: () => { door: PersonFileDoor; release: () => void; applied: () => boolean },
): Promise<void> {
  const person_file = open_person_file();
  const answer = write_version_into_person_file({
    person_id: "person-meera",
    situation_id: "S-50",
    version_number: 1,
    person_file: person_file.door,
  });
  const early = await Promise.race([
    answer,
    Promise.resolve("still pending" as const),
  ]);
  if (early !== "still pending") {
    fail("The caller must not continue before the store door settles.");
  }
  person_file.release();
  const result = await answer;
  if (!result.ok) {
    fail("A late store answer must not be treated as failed.");
  }
  if (!person_file.applied()) {
    fail("The store write must have landed before the answer.");
  }
}

async function run_the_accept_waits_for_freshness_row(
  open_person_file: () => {
    door: PersonFileDoor;
    release: () => void;
    applied: () => boolean;
  },
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = open_person_file();
  const answer = accept_situation_write(
    build_fixture_situation_write_body({ idempotency_key: "idem-accept-delayed" }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file: person_file.door,
      register: create_in_memory_business_register_door(),
      hearer_doors: create_in_memory_hearer_door_registry(),
      delivery_retry_alarm: create_in_memory_delivery_retry_alarm_door(),
    },
  );
  const early = await Promise.race([
    answer,
    Promise.resolve("still pending" as const),
  ]);
  if (early !== "still pending") {
    fail("accept_situation_write must not answer before the person-file door settles.");
  }
  person_file.release();
  const result = await answer;
  if (!result.ok) {
    fail("A late person-file answer must not be treated as failed.");
  }
  if (!person_file.applied()) {
    fail("The person-file write must have landed before the answer.");
  }
}

/** EX-R97: a store door and a hearer door that answer late are awaited, not treated as failed. */
export async function assert_late_store_and_hearer_doors_are_awaited(): Promise<void> {
  await run_the_async_doors_row(a_hearer_door_that_answers_only_when_applied);
  await run_the_delayed_store_row(a_person_file_door_that_answers_only_when_released);
  await run_the_accept_waits_for_freshness_row(
    a_person_file_door_that_answers_only_when_released,
  );
}

// ---------------------------------------------------------------------------
// F6 / R96: the new SQLite store door carries no test switch or probe
// ---------------------------------------------------------------------------

export async function assert_the_new_sqlite_store_door_carries_no_test_switch_or_probe(): Promise<void> {
  const database = new DatabaseSync(":memory:");
  try {
    const executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, {
      shop: "bloom",
      situation_id: "S-no-probe",
    });
    const door = create_the_situation_store_door(executor);
    for (const name of [
      "record_notice_deliver_attempt",
      "notice_deliver_count",
    ]) {
      if (name in door) {
        fail(`The new SQLite store door must carry no test probe; it has ${name}.`);
      }
    }
    const transaction = door.begin_situation_save_transaction("S-no-probe");
    for (const name of [
      "abandon_without_commit",
      "read_staged_version_numbers",
      "read_staged_pending_count",
    ]) {
      if (name in transaction) {
        fail(`The new SQLite save transaction must carry no test probe; it has ${name}.`);
      }
    }
    transaction.rollback();
  } finally {
    database.close();
  }
}

// ---------------------------------------------------------------------------
// EX-R101: wrangler.toml declares the four data classes with SQLite
// ---------------------------------------------------------------------------

const THE_FOUR_DATA_CLASS_NAMES = [
  "SituationStoreDurableObject",
  "PersonFileStoreDurableObject",
  "AddressEntryStoreDurableObject",
  "BusinessRegisterStoreDurableObject",
] as const;

function read_wrangler_class_declarations(toml_text: string): {
  new_sqlite_classes: string[][];
  new_classes: string[][];
} {
  const new_sqlite_classes: string[][] = [];
  const new_classes: string[][] = [];
  for (const line of toml_text.split("\n")) {
    const trimmed = line.trim();
    const sqlite = /^new_sqlite_classes\s*=\s*\[(.*)\]/.exec(trimmed);
    if (sqlite !== null) {
      new_sqlite_classes.push(
        sqlite[1]!
          .split(",")
          .map((part) => part.trim().replace(/^"|"$/g, ""))
          .filter((part) => part.length > 0),
      );
      continue;
    }
    const plain = /^new_classes\s*=\s*\[(.*)\]/.exec(trimmed);
    if (plain !== null) {
      new_classes.push(
        plain[1]!
          .split(",")
          .map((part) => part.trim().replace(/^"|"$/g, ""))
          .filter((part) => part.length > 0),
      );
    }
  }
  return { new_sqlite_classes, new_classes };
}

export function check_the_wrangler_declarations(
  toml_text: string,
): { ok: true } | { ok: false; detail: string } {
  const declarations = read_wrangler_class_declarations(toml_text);
  const sqlite = declarations.new_sqlite_classes.flat();
  const plain = declarations.new_classes.flat();
  const one_migration_holds_all_four = declarations.new_sqlite_classes.some(
    (list) => THE_FOUR_DATA_CLASS_NAMES.every((name) => list.includes(name)),
  );
  for (const name of THE_FOUR_DATA_CLASS_NAMES) {
    if (!sqlite.includes(name) || !one_migration_holds_all_four) {
      return {
        ok: false,
        detail: `The data class ${name} is missing from new_sqlite_classes in one migration.`,
      };
    }
    if (plain.includes(name)) {
      return {
        ok: false,
        detail: `The data class ${name} is declared under new_classes; a data class is never deployed without SQLite.`,
      };
    }
  }
  if (plain.length > 0) {
    return {
      ok: false,
      detail: `The old class entry must leave the file; new_classes still holds ${plain.join(", ")}.`,
    };
  }
  return { ok: true };
}

async function run_the_wrangler_declarations_row(
  read_toml: () => string,
): Promise<void> {
  const checked = check_the_wrangler_declarations(read_toml());
  if (!checked.ok) {
    fail(checked.detail);
  }
}

const THE_PHASE_TWO_MIGRATION_BLOCK = `[[durable_objects.bindings]]
name = "SITUATION_STORE"
class_name = "SituationStoreDurableObject"

[[durable_objects.bindings]]
name = "PERSON_FILE_STORE"
class_name = "PersonFileStoreDurableObject"

[[durable_objects.bindings]]
name = "ADDRESS_ENTRY_STORE"
class_name = "AddressEntryStoreDurableObject"

[[durable_objects.bindings]]
name = "BUSINESS_REGISTER_STORE"
class_name = "BusinessRegisterStoreDurableObject"

[[migrations]]
tag = "v2-four-sqlite-stores"
new_sqlite_classes = [ "SituationStoreDurableObject", "PersonFileStoreDurableObject", "AddressEntryStoreDurableObject", "BusinessRegisterStoreDurableObject" ]`;

const THE_OLD_MIGRATION_BLOCK = `[[durable_objects.bindings]]
name = "SITUATION"
class_name = "SituationDurableObject"

[[migrations]]
tag = "v1-situation-durable-object"
new_classes = ["SituationDurableObject"]`;

function read_the_real_wrangler_declarations(): string {
  return readFileSync(join(COMPONENT_ROOT, "wrangler.toml"), "utf8");
}

/**
 * The fault the law names: the file as it was before phase 2, with the old
 * class entry under new_classes and no data class under new_sqlite_classes.
 */
function the_old_wrangler_declarations_as_the_fault(): string {
  const real = read_the_real_wrangler_declarations();
  if (!real.includes(THE_PHASE_TWO_MIGRATION_BLOCK)) {
    fail(
      "The real wrangler.toml no longer holds the four-store migration block; the old-class fault is built from it and must be updated with the file.",
    );
  }
  return real.replace(THE_PHASE_TWO_MIGRATION_BLOCK, THE_OLD_MIGRATION_BLOCK);
}

/** EX-R101: the real wrangler.toml declares the four data classes with SQLite. */
export async function assert_the_wrangler_declarations_declare_the_four_data_classes(): Promise<void> {
  await run_the_wrangler_declarations_row(read_the_real_wrangler_declarations);
}

// ---------------------------------------------------------------------------
// The registry: every 6.1 row with the fault that proves it
// ---------------------------------------------------------------------------

export const PIECE_61_ROWS_WITH_THEIR_FAULTS: RowWithItsFault[] = [
  {
    row_id: "EX-R1",
    row_story:
      "each of the four store classes saves a row that reads back only from its own object after a restart",
    run_on_the_real_product: () =>
      run_the_four_store_restart_row((path) =>
        open_the_real_situation_store_life(path, "S-50"),
      ),
    fault_runs: [
      {
        fault_story:
          "the product’s old in-memory Situation store door: a new object after the restart starts empty",
        expected_fail_words: [
          "After the restart, the newest version must be 2",
        ],
        run_with_the_fault_injected: () =>
          run_the_four_store_restart_row(() =>
            open_the_old_in_memory_situation_store_life(),
          ),
      },
      {
        fault_story:
          "the real SQLite store functions over an executor whose storage does not survive a close and reopen: after the restart the newest version is 0",
        expected_fail_words: [
          "After the restart, the newest version must be 2",
        ],
        run_with_the_fault_injected: () =>
          run_the_four_store_restart_row((path) =>
            open_a_situation_store_life_whose_storage_forgets_on_reopen(
              path,
              "S-50",
            ),
          ),
      },
    ],
  },
  {
    row_id: "EX-R84b",
    row_story: "a quiet pause with no requests keeps the saved situation",
    run_on_the_real_product: async () => {
      // The full Then (two versions, a wait, the stored person) read back after
      // the restart, then the quiet pause with no requests.
      await run_the_four_store_restart_row((path) =>
        open_the_real_situation_store_life(path, "S-50"),
      );
      await run_the_quiet_pause_row((path) =>
        open_the_real_situation_store_life(path, "S-quiet"),
      );
    },
    fault_runs: [
      {
        fault_story:
          "the product’s old in-memory Situation store door: a new object after the pause starts empty",
        expected_fail_words: [
          "After the restart, the newest version must be 2",
        ],
        run_with_the_fault_injected: async () => {
          await run_the_four_store_restart_row(() =>
            open_the_old_in_memory_situation_store_life(),
          );
          await run_the_quiet_pause_row(() =>
            open_the_old_in_memory_situation_store_life(),
          );
        },
      },
      {
        fault_story:
          "the real SQLite store functions over an executor whose storage does not survive a close and reopen: after the restart the newest version is 0",
        expected_fail_words: [
          "After the restart, the newest version must be 2",
        ],
        run_with_the_fault_injected: async () => {
          await run_the_four_store_restart_row((path) =>
            open_a_situation_store_life_whose_storage_forgets_on_reopen(
              path,
              "S-50",
            ),
          );
          await run_the_quiet_pause_row((path) =>
            open_a_situation_store_life_whose_storage_forgets_on_reopen(
              path,
              "S-quiet",
            ),
          );
        },
      },
    ],
  },
  {
    row_id: "EX-R7",
    row_story: "a register number row carries no shop column",
    run_on_the_real_product: () =>
      run_the_register_row_has_no_shop_column(node_sqlite_executor),
    fault_runs: [
      {
        fault_story: "the old store shape: a shop column on every register row",
        expected_fail_words: [
          "A register number row must carry no shop column",
        ],
        run_with_the_fault_injected: () =>
          run_the_register_row_has_no_shop_column(
            a_register_store_that_puts_a_shop_column_on_every_row,
          ),
      },
    ],
  },
  {
    row_id: "EX-R28",
    row_story:
      "a woken object checks its own tables first; an unreadable table is a typed failure",
    run_on_the_real_product: () => run_the_wake_check_row(node_sqlite_executor),
    fault_runs: [
      {
        fault_story:
          "a store that keeps answering its schema from a cache taken once, after the table was replaced",
        expected_fail_words: [
          "A request needing an unreadable table must get a typed failure",
        ],
        run_with_the_fault_injected: () =>
          run_the_wake_check_row(a_store_that_keeps_answering_from_a_cached_schema),
      },
    ],
  },
  {
    row_id: "EX-R29",
    row_story:
      "the person file keeps the highest version when an older one arrives late",
    run_on_the_real_product: () =>
      run_the_person_file_keeps_the_highest_version_row(() => {
        const database = new DatabaseSync(":memory:");
        create_the_person_file_store_tables(node_sqlite_executor(database));
        return the_real_person_file_copy(node_sqlite_executor(database));
      }),
    fault_runs: [
      {
        fault_story:
          "a copy that takes the last version to arrive: the real write runs, its read of the held version answers “nothing held”",
        expected_fail_words: [
          "A late version 6 must never lower the held version 7",
        ],
        run_with_the_fault_injected: () =>
          run_the_person_file_keeps_the_highest_version_row(() => {
            const database = new DatabaseSync(":memory:");
            create_the_person_file_store_tables(node_sqlite_executor(database));
            return a_person_file_copy_that_takes_the_last_version_to_arrive(
              database,
            );
          }),
      },
    ],
  },
  {
    row_id: "EX-R63",
    row_story:
      "Meera’s file holds 7 for s-50; version 6 arrives late and the file still holds 7",
    run_on_the_real_product: () =>
      run_the_late_version_through_the_save_path(
        create_in_memory_person_file_door,
      ),
    fault_runs: [
      {
        fault_story:
          "the in-memory person-file door’s held map stores the last number written (the broken version the law names at person_file_door.ts:66), so the late version 6 replaces 7",
        expected_fail_words: [
          "A late version 6 must never lower the held version 7",
        ],
        run_with_the_fault_injected: () =>
          run_the_late_version_through_the_save_path(
            a_person_file_door_that_stores_the_last_number_written,
          ),
      },
    ],
  },
  {
    row_id: "EX-R30",
    row_story: "each store class is created only through its named create door",
    run_on_the_real_product: () => {
      const object = open_the_real_situation_object("bloom:S-50");
      try {
        return run_the_create_doors_row(object.call, THE_FOUR_CREATE_DOORS);
      } finally {
        object.close();
      }
    },
    fault_runs: [
      {
        fault_story:
          "the create-door set given to the object lacks the address entry door, so the address entry class cannot be created",
        expected_fail_words: [
          "The Address entry class does not exist",
        ],
        run_with_the_fault_injected: () => {
          const object = open_the_real_situation_object("bloom:S-50");
          try {
            return run_the_create_doors_row(
              object.call,
              create_doors_without_the_address_entry_door,
            );
          } finally {
            object.close();
          }
        },
      },
    ],
  },
  {
    row_id: "EX-R6",
    row_story:
      "the shop comes only from the settings; a forged shop refuses; Bob’s object refuses Bloom’s settings; Bloom’s data reads unchanged",
    run_on_the_real_product: () =>
      run_the_shops_kept_apart_row(open_the_real_situation_object),
    fault_runs: [
      {
        fault_story:
          "the old SituationDurableObject still exported: it takes the id from the address and ignores the settings",
        expected_fail_words: [
          "Bob’s object must refuse Bloom’s settings with object_name_is_not_this_shops and rule R35",
        ],
        run_with_the_fault_injected: () =>
          run_the_shops_kept_apart_row(open_the_old_situation_object),
      },
    ],
  },
  {
    row_id: "EX-R35",
    row_story:
      "a message naming another situation or another shop refuses; nothing is saved or read",
    run_on_the_real_product: () =>
      run_the_object_name_mismatch_row(open_the_real_situation_object),
    fault_runs: [
      {
        fault_story:
          "the old SituationDurableObject still exported: it serves any id from the address",
        expected_fail_words: [
          "A message naming another situation must refuse",
        ],
        run_with_the_fault_injected: () =>
          run_the_object_name_mismatch_row(open_the_old_situation_object),
      },
    ],
  },
  {
    row_id: "EX-R6b",
    row_story:
      "the entry writes the settings header itself; the object refuses a header naming Bob and saves in bloom:<id> only",
    run_on_the_real_product: () =>
      run_the_settings_header_row(open_the_real_situation_object),
    fault_runs: [
      {
        fault_story:
          "the watched entry at HEAD: it addresses the bare situation id with no shop and forwards the write with no private door settings",
        expected_fail_words: [
          "The forwarded request must carry Bloom’s settings",
        ],
        run_with_the_fault_injected: () =>
          run_the_settings_header_row(
            open_the_real_situation_object,
            the_entry_at_HEAD,
          ),
      },
      {
        fault_story:
          "the object answers its own name’s shop instead of the settings header, so the caller’s Bob header is served as Bloom",
        expected_fail_words: [
          "Bloom’s object must refuse a header naming Bob",
        ],
        run_with_the_fault_injected: () =>
          run_the_settings_header_row((object_name) =>
            open_the_real_situation_object_with_the_settings_reader(
              object_name,
              a_settings_reader_that_answers_the_objects_own_shop(object_name),
            ),
          ),
      },
    ],
  },
  {
    row_id: "EX-R103",
    row_story:
      "a request with no settings header refuses private_door_settings_missing with R103 and saves nothing",
    run_on_the_real_product: () =>
      run_the_no_settings_row(open_the_real_situation_object),
    fault_runs: [
      {
        fault_story:
          "a settings reader that falls back to a default shop when the header is missing",
        expected_fail_words: [
          "No settings header must refuse private_door_settings_missing with rule id R103",
        ],
        run_with_the_fault_injected: () =>
          run_the_no_settings_row((object_name) =>
            open_the_real_situation_object_with_the_settings_reader(
              object_name,
              a_settings_reader_that_falls_back_to_a_default_shop,
            ),
          ),
      },
    ],
  },
  {
    row_id: "EX-R37",
    row_story:
      "each read door answers after a restart; a down store is a typed cannot-read, never an empty list",
    run_on_the_real_product: () =>
      run_the_read_doors_row({ executor_for_a_down_store: node_sqlite_executor }),
    fault_runs: [
      {
        fault_story: "a store that swallows its read failure and answers an empty list",
        expected_fail_words: [
          "A down register store must answer a typed cannot-read, never an empty list",
        ],
        run_with_the_fault_injected: () =>
          run_the_read_doors_row({
            executor_for_a_down_store:
              a_store_that_answers_empty_when_it_cannot_read,
          }),
      },
    ],
  },
  {
    row_id: "EX-R38",
    row_story: "a read during a save shows the state before or after, never half",
    run_on_the_real_product: () => run_the_half_save_row(true),
    fault_runs: [
      {
        fault_story:
          "the real save path over an executor whose with_one_transaction runs the work without a transaction, so each statement lands at once and a read during the save sees the half-save",
        expected_fail_words: [
          "A read during a save must not see the half-saved version",
        ],
        run_with_the_fault_injected: () => run_the_half_save_row(false),
      },
    ],
  },
  {
    row_id: "EX-R39",
    row_story:
      "the address entry answers no person, then the first owner; a down lookup is not unknown",
    run_on_the_real_product: () => run_the_address_entry_row(node_sqlite_executor),
    fault_runs: [
      {
        fault_story: "a store that swallows its read failure and answers “no person”",
        expected_fail_words: [
          "A down lookup must answer a typed cannot-read, never unknown",
        ],
        run_with_the_fault_injected: () =>
          run_the_address_entry_row(a_store_that_answers_empty_when_it_cannot_read),
      },
    ],
  },
  {
    row_id: "EX-R81",
    row_story:
      "the write carries its required fields; state moves and no-shop rules hold",
    run_on_the_real_product: () =>
      run_the_write_request_shape_row(
        create_situation_write_request as CreateWriteRequest,
      ),
    fault_runs: [
      {
        fault_story:
          "the old shape-2 code path (create_situation_write_request_as_old_code), which refuses shape 3",
        expected_fail_words: [
          "A write with the required fields must be accepted",
        ],
        run_with_the_fault_injected: () =>
          run_the_write_request_shape_row(
            create_situation_write_request_as_old_code as CreateWriteRequest,
          ),
      },
      {
        fault_story:
          "HEAD’s shape module content: a body with causer_person_id is accepted",
        expected_fail_words: [
          "(c) A body with causer_person_id must refuse shape_wrong at shape",
        ],
        run_with_the_fault_injected: () =>
          run_the_causer_body_must_refuse_row(
            create_the_shape_at_HEAD as CreateWriteRequest,
          ),
      },
    ],
  },
  {
    row_id: "EX-R82",
    row_story:
      "shape 3 and 2 are accepted with their fields, causer refuses, old code refuses 3",
    run_on_the_real_product: async () => {
      await run_the_shape_versions_row(
        create_situation_write_request as CreateWriteRequest,
        create_situation_write_request_as_old_code as CreateWriteRequest,
      );
      await run_the_causer_body_must_refuse_row(
        create_situation_write_request as CreateWriteRequest,
      );
    },
    fault_runs: [
      {
        fault_story:
          "the old shape-2 code path used as the create door, which refuses shape 3",
        expected_fail_words: [
          "Shape 3 must be accepted by new code",
        ],
        run_with_the_fault_injected: () =>
          run_the_shape_versions_row(
            create_situation_write_request_as_old_code as CreateWriteRequest,
            create_situation_write_request_as_old_code as CreateWriteRequest,
          ),
      },
      {
        fault_story:
          "HEAD’s shape module content: a body with causer_person_id is accepted",
        expected_fail_words: [
          "(c) A body with causer_person_id must refuse shape_wrong at shape",
        ],
        run_with_the_fault_injected: () =>
          run_the_causer_body_must_refuse_row(
            create_the_shape_at_HEAD as CreateWriteRequest,
          ),
      },
    ],
  },
  {
    row_id: "EX-R97",
    row_story:
      "a store door and a hearer door that answer late are awaited, not treated as failed",
    run_on_the_real_product: () =>
      run_the_async_doors_row(a_hearer_door_that_answers_only_when_applied),
    fault_runs: [
      {
        fault_story:
          "a hearer door that answers {ok:true} before it applies anything",
        expected_fail_words: [
          "The drain finished and marked the row while the hearer had not applied",
        ],
        run_with_the_fault_injected: () =>
          run_the_async_doors_row(a_hearer_door_that_answers_before_it_applies),
      },
    ],
  },
  {
    row_id: "EX-R101",
    row_story:
      "the real wrangler.toml declares the four data classes under new_sqlite_classes and none under new_classes",
    run_on_the_real_product: () =>
      run_the_wrangler_declarations_row(read_the_real_wrangler_declarations),
    fault_runs: [
      {
        fault_story:
          "the old wrangler.toml before phase 2: the four data classes are not declared under new_sqlite_classes and the old class sits under new_classes",
        expected_fail_words: [
          "missing from new_sqlite_classes in one migration",
        ],
        run_with_the_fault_injected: () =>
          run_the_wrangler_declarations_row(
            the_old_wrangler_declarations_as_the_fault,
          ),
      },
    ],
  },
];

/**
 * Run every row on the real product (must pass), then under each of its
 * faults (must fail). Each fault run’s FAIL output and each row’s PASS are
 * printed. A row with no fault run is listed as deferred, never as proved.
 */
export async function prove_every_piece_61_row_catches_its_fault(): Promise<void> {
  for (const row of PIECE_61_ROWS_WITH_THEIR_FAULTS) {
    await row.run_on_the_real_product();
    if (row.fault_runs.length === 0) {
      console.log(
        `Row ${row.row_id} runs on the real product; its fault run is deferred: the entry forwarding the caller’s header, phase 2.\nRow ${row.row_id} PASSED on the real product.`,
      );
      continue;
    }
    for (const fault of row.fault_runs) {
      let caught: unknown;
      try {
        await fault.run_with_the_fault_injected();
      } catch (error) {
        caught = error;
      }
      if (caught === undefined) {
        fail(
          `Row ${row.row_id} did not catch its fault (${fault.fault_story}); the row stayed green, so it checks nothing.`,
        );
      }
      const message = caught instanceof Error ? caught.message : String(caught);
      console.log(
        `Row ${row.row_id} under its fault (${fault.fault_story}) FAILED as required:\n  ${message}\nRow ${row.row_id} PASSED on the real product.`,
      );
    }
  }
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R1": assert_the_four_store_classes_save_and_read_back_after_a_restart,
  "EX-R6": assert_bloom_and_bob_stay_apart_and_a_forged_shop_refuses,
  "EX-R6b": assert_the_settings_header_is_written_by_the_entry_and_required_by_the_object,
  "EX-R7": assert_a_register_row_has_no_shop_column,
  "EX-R28": assert_a_woken_object_checks_its_tables_first,
  "EX-R29": assert_the_person_file_keeps_the_highest_version,
  "EX-R30": assert_each_store_class_is_created_through_its_named_door,
  "EX-R35": assert_the_object_name_mismatch_refuses_and_saves_nothing,
  "EX-R37": assert_read_doors_answer_after_restart_and_never_half,
  "EX-R38": assert_a_read_during_a_save_is_never_half,
  "EX-R39": assert_address_entry_answers_no_person_then_the_first_owner,
  "EX-R63": assert_the_person_file_keeps_the_highest_version,
  "EX-R81": assert_the_write_request_carries_its_required_fields,
  "EX-R82": assert_write_shape_three_and_two_accepted_and_causer_refused,
  "EX-R84b": assert_a_quiet_pause_keeps_the_saved_situation,
  "EX-R97": assert_late_store_and_hearer_doors_are_awaited,
  "EX-R101": assert_the_wrangler_declarations_declare_the_four_data_classes,
  "EX-R103": assert_the_object_refuses_a_request_with_no_settings_header,
};
