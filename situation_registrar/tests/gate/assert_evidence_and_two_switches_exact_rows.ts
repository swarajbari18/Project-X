import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

import {
  accept_situation_write,
  type AcceptSituationWriteOptions,
} from "../../accept_situation_write";
import {
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";
import {
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
  type TheSituationStoreDoor,
} from "../../situation_store/situation_store_sqlite";
import {
  create_the_business_register_store_tables,
  ensure_the_business_register_store_belongs_to,
} from "../../business_register_store/business_register_store_sqlite";
import {
  create_the_person_file_store_tables,
  ensure_the_person_file_store_belongs_to,
} from "../../person_file_store/person_file_store_sqlite";
import {
  create_in_memory_business_register_door,
  create_in_memory_person_file_door,
  type BusinessRegisterDoor,
} from "../../save_path_freshness/run_save_path_freshness";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_sqlite";
import {
  create_in_memory_delivery_retry_alarm_door,
  create_in_memory_hearer_door_registry,
  run_deliver_pending_notices,
} from "../../notice_delivery/run_deliver_pending_notices";
import {
  CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  create_pending_notice_row,
  create_situation_version_row,
  type StoreSqlExecutor,
} from "../../shapes/shapes_door";
import {
  create_product_review_recorder,
  stage_from_configuration,
  type ProductReviewRecorder,
} from "../../review_evidence/product_review_recorder";
import {
  STOP_SWITCH_NAMES,
  STOP_SWITCH_SETTINGS_HEADER_NAME,
  read_stop_switches,
} from "../../stop_switches/the_two_stop_switches";
import { THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME } from "../../the_private_doors_settings";
import { HEARER_MEMORY_AND_KNOWLEDGE } from "../../situation_save/run_situation_save";
import {
  assert_the_law_tables_match_the_code,
  product_modules_for_import_check,
  read_the_law_structure_tables,
  run_the_structure_and_import_check,
  the_code_law_table_names,
} from "../../scripts/run_registrar_structure_and_manifest_checks";
import { create_refused_write_result_at_HEAD } from "./old_code_refusal_at_HEAD";
import { create_the_review_recorder_from_configuration_at_HEAD } from "./old_code_review_stage_at_HEAD";
import { run_the_register_throw_stop_switch_route_at_HEAD } from "./old_code_stop_switch_route_at_HEAD";
import { run_the_structure_and_import_check_without_the_internal_import_refusal } from "./old_code_structure_check_at_HEAD";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";
import {
  the_register_writers_a_test_save_passes,
  the_register_writers_of,
} from "./the_register_writers_a_test_save_passes";
import { prove_every_row_catches_its_fault } from "./fault_run_runner";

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

/**
 * Run one piece 6.4 row on the real product and under each of its broken
 * versions. The row must pass on the real product and every broken version
 * must fail with words from the row's own check.
 */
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

// ---------------------------------------------------------------------------
// Shared SQLite and Durable Object test plumbing
// ---------------------------------------------------------------------------

/** The gate's stand-in for a Durable Object's own SQLite: a real database file. */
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

type AlarmSlot = {
  at_ms: number | null;
  set_count: number;
  delete_count: number;
};

type OpenedStore = {
  path: string;
  database: DatabaseSync;
  executor: StoreSqlExecutor;
  alarm: AlarmSlot;
  storage: unknown;
};

function storage_over(executor: StoreSqlExecutor, alarm: AlarmSlot): unknown {
  return {
    sql: {
      exec(statement: string, ...values: (string | number | null)[]) {
        if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)) {
          return { toArray: () => executor.read_all(statement, ...values) };
        }
        executor.run(statement, ...values);
        return { toArray: () => [] };
      },
    },
    transactionSync<T>(work: () => T): T {
      return executor.with_one_transaction(work);
    },
    setAlarm(at: number | Date) {
      alarm.at_ms =
        typeof at === "number"
          ? at
          : at instanceof Date
            ? at.getTime()
            : Number(at);
      alarm.set_count += 1;
    },
    getAlarm() {
      return alarm.at_ms;
    },
    deleteAlarm() {
      alarm.at_ms = null;
      alarm.delete_count += 1;
    },
  };
}

function split_shop_and_rest(object_name: string): {
  shop: string;
  rest: string;
} {
  const index = object_name.indexOf(":");
  if (index < 0) return { shop: "", rest: object_name };
  return {
    shop: object_name.slice(0, index),
    rest: object_name.slice(index + 1),
  };
}

type TestWorldOptions = {
  label?: string;
  stage?: string;
  memory_hearer_binding?: {
    fetch: (request: Request) => Promise<Response>;
  };
};

/**
 * A small world of the real four Durable Object classes over real SQLite
 * files, with namespace bindings resolving object names as the deployed
 * bindings do. Objects are rebuilt over the same files on restart.
 */
class RegistrarTestWorld {
  readonly folder: string;
  private readonly stage: string | undefined;
  private readonly memory_hearer_binding:
    | { fetch: (request: Request) => Promise<Response> }
    | undefined;
  private readonly stores = new Map<string, OpenedStore>();
  private readonly situation_objects = new Map<
    string,
    SituationStoreDurableObject
  >();
  private readonly register_objects = new Map<
    string,
    BusinessRegisterStoreDurableObject
  >();
  private readonly person_file_objects = new Map<
    string,
    PersonFileStoreDurableObject
  >();
  private created_row_block: {
    reached_resolve: () => void;
    release_promise: Promise<void>;
  } | null = null;
  fail_next_read_stop_switches = false;

  constructor(options: TestWorldOptions = {}) {
    this.folder = mkdtempSync(
      join(tmpdir(), `registrar-64-${options.label ?? "world"}-`),
    );
    this.stage = options.stage;
    this.memory_hearer_binding = options.memory_hearer_binding;
  }

  close(): void {
    for (const store of this.stores.values()) {
      try {
        store.database.close();
      } catch {
        // already closed
      }
    }
    this.stores.clear();
    this.situation_objects.clear();
    this.register_objects.clear();
    this.person_file_objects.clear();
    rmSync(this.folder, { recursive: true, force: true });
  }

  private situation_entry(shop: string, situation_id: string): OpenedStore {
    const key = `situation|${shop}|${situation_id}`;
    const existing = this.stores.get(key);
    if (existing !== undefined) return existing;
    const path = join(
      this.folder,
      `situation-${encodeURIComponent(shop)}-${encodeURIComponent(situation_id)}.sqlite`,
    );
    const database = new DatabaseSync(path);
    const executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, { shop, situation_id });
    const alarm: AlarmSlot = { at_ms: null, set_count: 0, delete_count: 0 };
    const entry: OpenedStore = {
      path,
      database,
      executor,
      alarm,
      storage: storage_over(executor, alarm),
    };
    this.stores.set(key, entry);
    return entry;
  }

  private register_entry(shop: string): OpenedStore {
    const key = `register|${shop}`;
    const existing = this.stores.get(key);
    if (existing !== undefined) return existing;
    const path = join(
      this.folder,
      `register-${encodeURIComponent(shop)}.sqlite`,
    );
    const database = new DatabaseSync(path);
    const executor = node_sqlite_executor(database);
    create_the_business_register_store_tables(executor);
    ensure_the_business_register_store_belongs_to(executor, { shop });
    const alarm: AlarmSlot = { at_ms: null, set_count: 0, delete_count: 0 };
    const entry: OpenedStore = {
      path,
      database,
      executor,
      alarm,
      storage: storage_over(executor, alarm),
    };
    this.stores.set(key, entry);
    return entry;
  }

  private person_file_entry(shop: string, person_id: string): OpenedStore {
    const key = `person|${shop}|${person_id}`;
    const existing = this.stores.get(key);
    if (existing !== undefined) return existing;
    const path = join(
      this.folder,
      `person-${encodeURIComponent(shop)}-${encodeURIComponent(person_id)}.sqlite`,
    );
    const database = new DatabaseSync(path);
    const executor = node_sqlite_executor(database);
    create_the_person_file_store_tables(executor);
    ensure_the_person_file_store_belongs_to(executor, { shop, person_id });
    const alarm: AlarmSlot = { at_ms: null, set_count: 0, delete_count: 0 };
    const entry: OpenedStore = {
      path,
      database,
      executor,
      alarm,
      storage: storage_over(executor, alarm),
    };
    this.stores.set(key, entry);
    return entry;
  }

  situation_door(shop: string, situation_id: string): TheSituationStoreDoor {
    return create_the_situation_store_door(
      this.situation_entry(shop, situation_id).executor,
    );
  }

  situation_executor(
    shop: string,
    situation_id: string,
  ): StoreSqlExecutor {
    return this.situation_entry(shop, situation_id).executor;
  }

  register_executor(shop: string): StoreSqlExecutor {
    return this.register_entry(shop).executor;
  }

  situation_alarm(shop: string, situation_id: string): AlarmSlot {
    return this.situation_entry(shop, situation_id).alarm;
  }

  private environment_for(shop: string): unknown {
    return {
      SITUATION_STORE: {
        idFromName: (name: string) => ({ name }),
        get: (id: { name: string }) => ({
          fetch: (request: Request) =>
            this.call_situation_by_name(id.name, request),
        }),
      },
      PERSON_FILE_STORE: {
        idFromName: (name: string) => ({ name }),
        get: (id: { name: string }) => ({
          fetch: (request: Request) =>
            this.call_person_file_by_name(id.name, request),
        }),
      },
      ADDRESS_ENTRY_STORE: {
        idFromName: (name: string) => ({ name }),
        get: () => ({
          fetch: async () =>
            new Response("address entry is not used by this row", {
              status: 404,
            }),
        }),
      },
      BUSINESS_REGISTER_STORE: {
        idFromName: (name: string) => ({ name }),
        get: (id: { name: string }) => {
          const split = split_shop_and_rest(id.name);
          return {
            fetch: (request: Request) => this.call_register(split.shop, request),
          };
        },
      },
      ...(this.memory_hearer_binding !== undefined
        ? { HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN: this.memory_hearer_binding }
        : {}),
      DEV_LOG_SERVICE: { fetch: async () => new Response("ok") },
      TEND_SHOP: shop,
      TEND_AUTHOR: "conversation_manager",
      ...(this.stage !== undefined ? { TEND_STAGE: this.stage } : {}),
    };
  }

  get_situation_object(
    shop: string,
    situation_id: string,
  ): SituationStoreDurableObject {
    const key = `${shop}|${situation_id}`;
    const existing = this.situation_objects.get(key);
    if (existing !== undefined) return existing;
    const entry = this.situation_entry(shop, situation_id);
    const object = new SituationStoreDurableObject(
      {
        id: { name: `${shop}:${situation_id}` },
        storage: entry.storage,
      } as never,
      this.environment_for(shop) as never,
    );
    this.situation_objects.set(key, object);
    return object;
  }

  private get_register_object(
    shop: string,
  ): BusinessRegisterStoreDurableObject {
    const existing = this.register_objects.get(shop);
    if (existing !== undefined) return existing;
    const entry = this.register_entry(shop);
    const object = new BusinessRegisterStoreDurableObject(
      {
        id: { name: `${shop}:register` },
        storage: entry.storage,
      } as never,
      this.environment_for(shop) as never,
    );
    this.register_objects.set(shop, object);
    return object;
  }

  private get_person_file_object(
    shop: string,
    person_id: string,
  ): PersonFileStoreDurableObject {
    const key = `${shop}|${person_id}`;
    const existing = this.person_file_objects.get(key);
    if (existing !== undefined) return existing;
    const entry = this.person_file_entry(shop, person_id);
    const object = new PersonFileStoreDurableObject(
      {
        id: { name: `${shop}:person:${person_id}` },
        storage: entry.storage,
      } as never,
      this.environment_for(shop) as never,
    );
    this.person_file_objects.set(key, object);
    return object;
  }

  private call_situation_by_name(
    name: string,
    request: Request,
  ): Promise<Response> {
    const split = split_shop_and_rest(name);
    return this.get_situation_object(split.shop, split.rest).fetch(request);
  }

  private call_person_file_by_name(
    name: string,
    request: Request,
  ): Promise<Response> {
    const split = split_shop_and_rest(name);
    const person_id = split.rest.startsWith("person:")
      ? split.rest.slice("person:".length)
      : "";
    if (person_id.length === 0) {
      return Promise.resolve(
        new Response("bad person-file object name", { status: 404 }),
      );
    }
    return this.get_person_file_object(split.shop, person_id).fetch(request);
  }

  async call_register(shop: string, request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/read_stop_switches" && this.fail_next_read_stop_switches) {
      this.fail_next_read_stop_switches = false;
      return Response.json(
        {
          ok: false,
          reason: "cannot_read",
          detail: "the register store could not read its stop switches",
        },
        { status: 503 },
      );
    }
    if (url.pathname === "/write_created_row" && this.created_row_block !== null) {
      const block = this.created_row_block;
      this.created_row_block = null;
      block.reached_resolve();
      await block.release_promise;
    }
    return this.get_register_object(shop).fetch(request);
  }

  hold_the_next_register_created_row(): {
    reached: Promise<void>;
    release: () => void;
  } {
    let reached_resolve!: () => void;
    let release_resolve!: () => void;
    const reached = new Promise<void>((resolve_reached) => {
      reached_resolve = resolve_reached;
    });
    const release_promise = new Promise<void>((resolve_release) => {
      release_resolve = resolve_release;
    });
    this.created_row_block = { reached_resolve, release_promise };
    return { reached, release: () => release_resolve() };
  }
  restart_situation(shop: string, situation_id: string): void {
    const key = `situation|${shop}|${situation_id}`;
    const entry = this.stores.get(key);
    if (entry !== undefined) {
      entry.database.close();
      this.stores.delete(key);
    }
    this.situation_objects.delete(`${shop}|${situation_id}`);
  }

  async accept_write(
    shop: string,
    situation_id: string,
    raw_write: unknown,
    author = "conversation_manager",
  ): Promise<RouteWriteResult> {
    const response = await this.get_situation_object(shop, situation_id).fetch(
      new Request(
        `https://situation-store/accept_write?situation_id=${encodeURIComponent(situation_id)}`,
        {
          method: "POST",
          headers: situation_headers(shop, author),
          body: JSON.stringify({ raw_write }),
        },
      ),
    );
    if (response.status !== 200) {
      fail(
        `POST /accept_write must answer HTTP 200 with the write envelope; got HTTP ${response.status}: ${await response.text()}.`,
      );
    }
    const body = (await response.json()) as { result?: RouteWriteResult };
    if (body.result === undefined) {
      fail("POST /accept_write must answer a result envelope.");
    }
    return body.result;
  }

  async get_situation_json(
    shop: string,
    situation_id: string,
    path: string,
  ): Promise<{ status: number; body: unknown }> {
    const response = await this.get_situation_object(shop, situation_id).fetch(
      new Request(
        `https://situation-store/${path}?situation_id=${encodeURIComponent(situation_id)}`,
        {
          method: "GET",
          headers: situation_headers(shop, "conversation_manager"),
        },
      ),
    );
    const text = await response.text();
    let body: unknown = undefined;
    try {
      body = text.length > 0 ? JSON.parse(text) : undefined;
    } catch {
      body = text;
    }
    return { status: response.status, body };
  }

  async drain_pending(
    shop: string,
    situation_id: string,
  ): Promise<RouteWriteResult> {
    const response = await this.get_situation_object(shop, situation_id).fetch(
      new Request(
        `https://situation-store/drain_pending?situation_id=${encodeURIComponent(situation_id)}`,
        {
          method: "POST",
          headers: situation_headers(shop, "conversation_manager"),
          body: JSON.stringify({ situation_id }),
        },
      ),
    );
    if (response.status !== 200) {
      fail(
        `POST /drain_pending must answer HTTP 200; got HTTP ${response.status}: ${await response.text()}.`,
      );
    }
    const body = (await response.json()) as { drain?: RouteWriteResult };
    if (body.drain === undefined) {
      fail("POST /drain_pending must answer a drain envelope.");
    }
    return body.drain;
  }

  async ring_alarm(shop: string, situation_id: string): Promise<void> {
    const object = this.get_situation_object(shop, situation_id);
    const handler = (object as unknown as { alarm?: () => Promise<void> })
      .alarm;
    if (typeof handler !== "function") {
      fail(
        "The Situation object must have an alarm() handler so its alarm fires and drains.",
      );
    }
    await handler.call(object);
  }

  async read_product_evidence(
    shop: string,
    situation_id: string,
  ): Promise<EvidenceRow[]> {
    const answer = await this.get_situation_json(
      shop,
      situation_id,
      "/read_product_evidence",
    );
    if (answer.status !== 200) {
      fail(
        `GET /read_product_evidence must answer HTTP 200 after a restart; got HTTP ${answer.status}: ${JSON.stringify(answer.body)}.`,
      );
    }
    if (
      !is_plain_object(answer.body) ||
      answer.body.ok !== true ||
      !Array.isArray(answer.body.rows)
    ) {
      fail(
        `GET /read_product_evidence must answer { ok: true, rows } after a restart; got ${JSON.stringify(answer.body)}.`,
      );
    }
    return answer.body.rows.map(normalize_evidence_row);
  }

  async read_switch_state_route(
    shop: string,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const response = await this.call_register(
      shop,
      new Request("https://register/read_stop_switches", { method: "GET" }),
    );
    return {
      status: response.status,
      body: await a_json_object_body(response),
    };
  }

  async throw_switch_route(
    shop: string,
    settings: TestSwitchSettings,
    input: {
      switch_name: unknown;
      scope: unknown;
      turned_on: unknown;
    },
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const headers = stop_switch_headers(settings);
    const response = await this.call_register(
      shop,
      new Request("https://register/throw_stop_switch", {
        method: "POST",
        headers,
        body: JSON.stringify(input),
      }),
    );
    return {
      status: response.status,
      body: await a_json_object_body(response),
    };
  }
}

async function a_json_object_body(
  response: Response,
): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (text.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return is_plain_object(parsed) ? parsed : { raw: parsed };
  } catch {
    return { raw_text: text };
  }
}

type RouteWriteResult = {
  ok: boolean;
  outcome?: string;
  reason_kind?: string;
  rule_id?: string;
  version_number?: number;
  missing?: string[];
  detail?: string;
  delivered_count?: number;
  still_pending_count?: number;
  retry_alarm_armed?: boolean;
  [key: string]: unknown;
};

function situation_headers(shop: string, author: string): Headers {
  const headers = new Headers({ "content-type": "application/json" });
  headers.set(
    THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
    JSON.stringify({ TEND_SHOP: shop, TEND_AUTHOR: author }),
  );
  return headers;
}

type TestSwitchSettings = {
  shop: string;
  person_id: string;
  role: "owner" | "configurator" | "product_team";
  second_person_id?: string;
};

function configurator_settings(
  overrides: Partial<TestSwitchSettings> = {},
): TestSwitchSettings {
  return {
    shop: "bloom",
    person_id: "person-configurator",
    role: "configurator",
    ...overrides,
  };
}

function stop_switch_headers(settings: TestSwitchSettings): Headers {
  const headers = new Headers({ "content-type": "application/json" });
  headers.set(
    STOP_SWITCH_SETTINGS_HEADER_NAME,
    JSON.stringify({
      TEND_SHOP: settings.shop,
      TEND_PERSON_ID: settings.person_id,
      TEND_ROLE: settings.role,
      ...(settings.second_person_id !== undefined
        ? { TEND_SECOND_PERSON_ID: settings.second_person_id }
        : {}),
    }),
  );
  return headers;
}

type EvidenceRow = {
  sequence_number: number;
  point: Record<string, unknown>;
  recorded_at: string;
};

function normalize_evidence_row(raw: unknown): EvidenceRow {
  if (!is_plain_object(raw)) {
    fail(
      "A Level A row must be an object with sequence_number, point and recorded_at.",
    );
  }
  if (typeof raw.sequence_number !== "number") {
    fail(
      `A Level A row must carry a numeric sequence_number; got ${JSON.stringify(raw)}.`,
    );
  }
  let point: unknown = raw.point;
  if (typeof point === "string") {
    try {
      point = JSON.parse(point);
    } catch {
      fail(
        `A Level A row's point must be a JSON object; got ${String(point)}.`,
      );
    }
  }
  if (!is_plain_object(point) && typeof raw.point_fields_json === "string") {
    try {
      point = JSON.parse(raw.point_fields_json);
    } catch {
      fail(
        "A Level A row's point_fields_json must be readable JSON.",
      );
    }
  }
  if (!is_plain_object(point)) {
    fail(
      `A Level A row must carry its point fields object; got ${JSON.stringify(raw)}.`,
    );
  }
  const recorded_at =
    typeof raw.recorded_at === "string" ? raw.recorded_at : "";
  return {
    sequence_number: raw.sequence_number,
    point,
    recorded_at,
  };
}

function check_evidence_reading(
  rows: EvidenceRow[],
  where: string,
): void {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    if (row.recorded_at.length === 0) {
      fail(
        `Every Level A row read back from ${where} must record recorded_at.`,
      );
    }
    if (
      index > 0 &&
      row.sequence_number <= rows[index - 1]!.sequence_number
    ) {
      fail(
        `Level A rows read back from ${where} must be in append order with strictly increasing sequence_number.`,
      );
    }
  }
}

function open_a_sqlite_situation_store(situation_id: string): {
  store: TheSituationStoreDoor;
  executor: StoreSqlExecutor;
  close: () => void;
} {
  const folder = mkdtempSync(
    join(tmpdir(), `registrar-64-store-${situation_id}-`),
  );
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, {
    shop: "bloom",
    situation_id,
  });
  return {
    store: create_the_situation_store_door(executor),
    executor,
    close: () => {
      try {
        database.close();
      } catch {
        // already closed
      }
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

function a_seed_version_row(input: {
  situation_id: string;
  version_number: number;
  idempotency_key?: string;
}) {
  return create_situation_version_row({
    situation_id: input.situation_id,
    version_number: input.version_number,
    built_on_version: input.version_number - 1,
    shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    idempotency_key:
      input.idempotency_key ??
      `seed-${input.situation_id}-${input.version_number}`,
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: "person-meera",
    caused_by: { kind: "person", person_id: "person-meera" },
    numbers_first_recorded: [],
    why: "seed",
    when: `t${input.version_number}`,
    where_the_work_stands: "running",
    partners: {},
    payload: {},
  });
}

function seed_a_pending_memory_notice(
  store: TheSituationStoreDoor,
  situation_id: string,
): void {
  const tx = store.begin_situation_save_transaction(situation_id);
  tx.append_version_row(
    a_seed_version_row({ situation_id, version_number: 1 }),
  );
  tx.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id,
      version_number: 1,
      hearer: HEARER_MEMORY_AND_KNOWLEDGE,
      notice_kind: "arrival_needs_work",
      delivered: false,
      attempt_count: 0,
    }),
  );
  tx.commit();
}

// ---------------------------------------------------------------------------
// EX-R89: Level A evidence read back after a restart
// ---------------------------------------------------------------------------

function assert_a_refusal_carries_its_rule_id(
  refusal: RouteWriteResult,
): void {
  if (typeof refusal.rule_id !== "string" || refusal.rule_id.length === 0) {
    fail(
      `The refusal must carry its rule_id; got ${JSON.stringify(refusal)}.`,
    );
  }
}

function assert_level_a_has_refusal(
  rows: EvidenceRow[],
  refusal: RouteWriteResult,
): void {
  if (typeof refusal.rule_id !== "string" || refusal.rule_id.length === 0) {
    fail(
      `The refusal must carry its rule_id; Level A must hold the A-refuse with reason_kind ${String(refusal.reason_kind)} and its returned rule id, read back after a restart.`,
    );
  }
  const match = rows.some(
    (row) =>
      row.point.kind === "A-refuse" &&
      row.point.reason_kind === refusal.reason_kind &&
      row.point.rule_id === refusal.rule_id,
  );
  if (!match) {
    fail(
      `Level A must hold the A-refuse with reason_kind ${String(refusal.reason_kind)} and the returned rule_id ${refusal.rule_id}, read back after a restart; rows were ${JSON.stringify(rows)}.`,
    );
  }
}

function assert_level_a_has_notice(rows: EvidenceRow[]): void {
  const match = rows.some(
    (row) =>
      row.point.kind === "A-notice" &&
      (row.point.status === "delivered" ||
        row.point.status === "still_pending") &&
      typeof row.point.hearer === "string" &&
      typeof row.point.notice_kind === "string",
  );
  if (!match) {
    fail(
      `Level A must hold an A-notice delivery status with hearer, notice_kind and status delivered or still_pending, read back after a restart; rows were ${JSON.stringify(rows)}.`,
    );
  }
}

function assert_level_a_has_owed_write(rows: EvidenceRow[]): void {
  const match = rows.find(
    (row) =>
      row.point.kind === "A-owed-write" &&
      (row.point.store === "person_file" ||
        row.point.store === "business_register") &&
      typeof row.point.version_number === "number" &&
      typeof row.point.tries === "number" &&
      row.point.landed === true,
  );
  if (!match) {
    fail(
      `Level A must hold the A-owed-write landing with store, version_number, tries and landed true, read back after a restart; rows were ${JSON.stringify(rows)}.`,
    );
  }
}

function assert_level_a_has_version(
  rows: EvidenceRow[],
  version_number: number,
): void {
  const match = rows.some(
    (row) =>
      row.point.kind === "A-version" &&
      row.point.version_number === version_number,
  );
  if (!match) {
    fail(
      `Level A must hold the A-version ledger entry for version ${version_number}, read back after a restart.`,
    );
  }
}

/**
 * EX-R89: a stale write's refusal, the send-budget refusal, a delivery
 * attempt, the version ledger and an owed write are in Level A, and the same
 * rows read back after a restart. The recorded refusal rule id is compared
 * with the rule id the refusal returned.
 */
export async function assert_level_a_refusal_delivery_and_owed_write_read_back_after_a_restart(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R89",
    row_story:
      "Level A holds the version ledger, refusals with their rule ids, delivery status and owed write landing, read back after a restart",
    run_on_the_real_product: async () => {
      const world = new RegistrarTestWorld({ label: "r89" });
      try {
        const save_one = await world.accept_write(
          "bloom",
          "S-meera-1",
          build_fixture_situation_write_body({
            idempotency_key: "idem-r89-first",
            numbers_first_recorded: [
              {
                number_kind: "order",
                number: "8830",
                source: "business_system",
              },
            ],
          }),
        );
        if (!save_one.ok || save_one.outcome !== "situation_write_save_done") {
          fail(
            `The first save for EX-R89 must land; got ${JSON.stringify(save_one)}.`,
          );
        }

        const stale = await world.accept_write(
          "bloom",
          "S-meera-1",
          build_fixture_situation_write_body({
            idempotency_key: "idem-r89-stale",
          }),
        );
        if (
          stale.ok ||
          stale.outcome !== "refused" ||
          stale.reason_kind !== "built_on_old_version"
        ) {
          fail(
            `The stale write must refuse built_on_old_version; got ${JSON.stringify(stale)}.`,
          );
        }
        assert_a_refusal_carries_its_rule_id(stale);

        const drained = await world.drain_pending("bloom", "S-meera-1");
        if (!drained.ok) {
          fail(
            `The delivery attempt after the save must run; got ${JSON.stringify(drained)}.`,
          );
        }

        // The send budget: three sends from s-50 to s-61 count; the fourth
        // refuses send_budget_spent with its rule id and stores the receipt.
        const s61 = world.situation_door("bloom", "s-61");
        const seed = s61.begin_situation_save_transaction("s-61");
        seed.append_version_row(
          a_seed_version_row({
            situation_id: "s-61",
            version_number: 1,
            idempotency_key: "seed-s-61-1",
          }),
        );
        seed.commit();
        let send_refusal: RouteWriteResult | undefined;
        for (let send_number = 1; send_number <= 4; send_number += 1) {
          const sent = await world.accept_write(
            "bloom",
            "s-61",
            build_fixture_situation_write_body({
              situation_id: "s-61",
              built_on_version: send_number,
              idempotency_key: `idem-r89-send-${send_number}`,
              caused_by: {
                kind: "claim_from_another_situation",
                situation_id: "s-50",
              },
            }),
          );
          if (send_number <= 3) {
            if (!sent.ok) {
              fail(
                `Send ${send_number} from s-50 to s-61 must land; got ${JSON.stringify(sent)}.`,
              );
            }
          } else {
            send_refusal = sent;
          }
        }
        if (
          send_refusal === undefined ||
          send_refusal.ok ||
          send_refusal.outcome !== "refused" ||
          send_refusal.reason_kind !== "send_budget_spent"
        ) {
          fail(
            `The fourth send must refuse send_budget_spent; got ${JSON.stringify(send_refusal)}.`,
          );
        }
        assert_a_refusal_carries_its_rule_id(send_refusal);
        if (send_refusal.rule_id !== "R16") {
          fail(
            `The send_budget_spent refusal must carry rule id R16; got ${String(send_refusal.rule_id)}.`,
          );
        }

        // Restart both situation objects over their saved SQLite files.
        world.restart_situation("bloom", "S-meera-1");
        world.restart_situation("bloom", "s-61");

        const main_rows = await world.read_product_evidence(
          "bloom",
          "S-meera-1",
        );
        check_evidence_reading(main_rows, "S-meera-1");
        assert_level_a_has_version(main_rows, 1);
        assert_level_a_has_refusal(main_rows, stale);
        assert_level_a_has_notice(main_rows);
        assert_level_a_has_owed_write(main_rows);

        const send_rows = await world.read_product_evidence("bloom", "s-61");
        check_evidence_reading(send_rows, "s-61");
        assert_level_a_has_refusal(send_rows, send_refusal);

        const receipt_rows = world
          .situation_executor("bloom", "s-61")
          .read_all<{ outcome: string }>(
            "SELECT outcome FROM send_rows ORDER BY send_number",
          );
        const counted = receipt_rows.filter(
          (row) => row.outcome !== "refused_send_budget_spent",
        );
        const refused = receipt_rows.filter(
          (row) => row.outcome === "refused_send_budget_spent",
        );
        if (counted.length !== 3 || refused.length !== 1) {
          fail(
            `The send row is the receipt and must stay after a restart: expected 3 counted rows and 1 refused_send_budget_spent row, got ${JSON.stringify(receipt_rows)}.`,
          );
        }
      } finally {
        world.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "the old refusal carries no rule id (create_refused_write_result)",
        expected_fail_words: ["The refusal must carry its rule_id"],
        run_with_the_broken_version: async () => {
          const old_refusal = create_refused_write_result_at_HEAD(
            "built_on_old_version",
            "the old refusal carried no rule id",
          );
          assert_a_refusal_carries_its_rule_id(old_refusal);
        },
      },
      {
        what_is_broken:
          "Level A is an in-memory array nobody reads, so nothing is on disk after a restart",
        expected_fail_words: ["Level A must hold the A-refuse"],
        run_with_the_broken_version: async () => {
          const scenario = await run_a_save_and_stale_refusal_with_an_in_memory_review();
          assert_level_a_has_refusal(
            scenario.rows_after_restart,
            scenario.refusal,
          );
        },
      },
      {
        what_is_broken:
          "run_save_path_freshness writes no A-owed-write line",
        expected_fail_words: ["Level A must hold the A-owed-write"],
        run_with_the_broken_version: async () => {
          const scenario = await run_a_save_and_stale_refusal_with_an_in_memory_review();
          assert_level_a_has_owed_write(scenario.rows_after_restart);
        },
      },
    ],
  });
}

/**
 * The old Level A path: a real save and stale refusal whose review recorder
 * writes only to an in-memory array. Closing and reopening the SQLite store
 * reads no Level A rows from disk.
 */
async function run_a_save_and_stale_refusal_with_an_in_memory_review(): Promise<{
  rows_after_restart: EvidenceRow[];
  refusal: RouteWriteResult;
}> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-64-r89-broken-"));
  const path = join(folder, "situation.sqlite");
  let database = new DatabaseSync(path);
  try {
    let executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, {
      shop: "bloom",
      situation_id: "S-meera-1",
    });
    const store = create_the_situation_store_door(executor);
    const register = create_in_memory_business_register_door();
    const person_file = create_in_memory_person_file_door();
    const review = create_product_review_recorder({
      stage: "local",
      level_b_recording: true,
    });
    const options: AcceptSituationWriteOptions = {
      ...the_register_writers_of(register),
      clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      review,
      author_from_settings: "conversation_manager",
    };
    const first = await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: "idem-r89-broken-first",
        numbers_first_recorded: [
          {
            number_kind: "order",
            number: "8830",
            source: "business_system",
          },
        ],
      }),
      options,
    );
    if (!first.ok) {
      fail(
        `The broken-scenario first save must land; got ${JSON.stringify(first)}.`,
      );
    }
    const refusal = await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: "idem-r89-broken-stale",
      }),
      options,
    );
    if (refusal.ok) {
      fail("The broken-scenario stale write must refuse.");
    }
    database.close();
    database = new DatabaseSync(path);
    executor = node_sqlite_executor(database);
    const reopened = create_the_situation_store_door(executor);
    let rows: EvidenceRow[] = [];
    const read_door = (
      reopened as unknown as {
        read_product_evidence_points?: () =>
          | { ok?: boolean; rows?: unknown }
          | Promise<{ ok?: boolean; rows?: unknown }>;
      }
    ).read_product_evidence_points;
    if (typeof read_door === "function") {
      const outcome = await read_door.call(reopened);
      if (
        is_plain_object(outcome) &&
        outcome.ok === true &&
        Array.isArray(outcome.rows)
      ) {
        rows = outcome.rows.map(normalize_evidence_row);
      }
    }
    return {
      rows_after_restart: rows,
      refusal: refusal as RouteWriteResult,
    };
  } finally {
    try {
      database.close();
    } catch {
      // already closed
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// EX-R90 and EX-R90b: Level B stage from configuration
// ---------------------------------------------------------------------------

async function run_a_save_and_refusal_with_review(
  review: ProductReviewRecorder,
): Promise<{
  saved: RouteWriteResult;
  refusal: RouteWriteResult;
}> {
  const store = create_in_memory_situation_store_for_save();
  const options = {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
    tip_store: store,
    situation_store: store,
    review,
    author_from_settings: "conversation_manager" as const,
  } as unknown as AcceptSituationWriteOptions;
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-stage-first",
    }),
    options,
  );
  if (!saved.ok) {
    fail(`The stage row's first save must land; got ${JSON.stringify(saved)}.`);
  }
  const refusal = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-stage-stale",
      built_on_version: 0,
    }),
    options,
  );
  if (refusal.ok || refusal.outcome !== "refused") {
    fail(
      `The stage row's stale write must refuse; got ${JSON.stringify(refusal)}.`,
    );
  }
  return {
    saved: saved as RouteWriteResult,
    refusal: refusal as RouteWriteResult,
  };
}

function assert_level_b_refusal_carries_rule_id(
  points: readonly unknown[],
  refusal: RouteWriteResult,
): void {
  if (typeof refusal.rule_id !== "string" || refusal.rule_id.length === 0) {
    fail(
      `The refusal must carry its rule_id; got ${JSON.stringify(refusal)}.`,
    );
  }
  const lines = points
    .map((point) => point as Record<string, unknown>)
    .filter((point) => point.reason_kind === refusal.reason_kind);
  if (lines.length === 0) {
    fail(
      `Level B must record a refusal line for ${String(refusal.reason_kind)}; got ${JSON.stringify(points)}.`,
    );
  }
  for (const line of lines) {
    if (line.rule_id !== refusal.rule_id) {
      fail(
        `Each Level B refusal line must carry its rule_id ${refusal.rule_id}; the line carried ${String(line.rule_id)}.`,
      );
    }
  }
}

function assert_no_level_b_recorded_for_stage_stripped(
  stage: "beta" | "production",
  points: readonly unknown[],
): void {
  if (points.length !== 0) {
    fail(
      `With stage ${stage}, Level B must record nothing; a fixed local stage is refused (got ${JSON.stringify(points)}).`,
    );
  }
}

function assert_no_level_b_recorded_for_tend_stage(
  label: string,
  points: readonly unknown[],
): void {
  if (points.length !== 0) {
    fail(
      `TEND_STAGE ${label} must not record Level B; a fallback to local is refused (got ${JSON.stringify(points)}).`,
    );
  }
}

function assert_no_fixed_local_stage_in_product_sources(): void {
  for (const module of product_modules_for_import_check(COMPONENT_ROOT)) {
    const code = strip_comments(
      readFileSync(join(COMPONENT_ROOT, module.relative_path), "utf8"),
    );
    if (/stage\s*:\s*["']local["']/.test(code)) {
      fail(
        `The running stage must come from the configuration, never a fixed local stage in product code (${module.relative_path}).`,
      );
    }
  }
  const stage_sources = [
    "situation_durable_object.ts",
    "packaging/wire_situation_doors_for_running_consumer.ts",
  ]
    .filter((relative_path) =>
      existsSync(join(COMPONENT_ROOT, relative_path)),
    )
    .map((relative_path) =>
      strip_comments(
        readFileSync(join(COMPONENT_ROOT, relative_path), "utf8"),
      ),
    )
    .join("\n");
  if (!/stage_from_configuration\s*\(/.test(stage_sources)) {
    fail(
      "The running consumer must read its stage from the configuration with stage_from_configuration, never a fixed local stage.",
    );
  }
}

/**
 * EX-R90: Level B records with the running stage from configuration when
 * builder recording is on, is off in beta and production, and each refusal
 * line carries its rule id.
 */
export async function assert_level_b_records_with_the_running_stage_and_is_stripped_in_beta(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R90",
    row_story:
      "Level B records with the running stage from configuration, is off in beta and production, and each refusal carries its rule id",
    run_on_the_real_product: async () => {
      if (stage_from_configuration({ TEND_STAGE: "local" }) !== "local") {
        fail("stage_from_configuration must read local from the configuration.");
      }
      if (
        stage_from_configuration({ TEND_STAGE: "simulation" }) !== "simulation"
      ) {
        fail(
          "stage_from_configuration must read simulation from the configuration.",
        );
      }
      assert_no_fixed_local_stage_in_product_sources();

      const local_review = create_product_review_recorder({
        stage: stage_from_configuration({ TEND_STAGE: "local" }),
        level_b_recording: true,
      });
      if (local_review.stage !== "local" || !local_review.level_b_is_enabled()) {
        fail(
          "With builder recording on and stage local, Level B must record with the running stage local.",
        );
      }
      const local_run = await run_a_save_and_refusal_with_review(local_review);
      if (local_review.level_b_points().length === 0) {
        fail(
          "With stage local and recording on, Level B must record its lines.",
        );
      }
      assert_level_b_refusal_carries_rule_id(
        local_review.level_b_points(),
        local_run.refusal,
      );

      const simulation_review = create_product_review_recorder({
        stage: stage_from_configuration({ TEND_STAGE: "simulation" }),
        level_b_recording: true,
      });
      if (
        simulation_review.stage !== "simulation" ||
        !simulation_review.level_b_is_enabled()
      ) {
        fail(
          "With stage simulation and recording on, Level B must record with the running stage simulation.",
        );
      }

      for (const stage of ["beta", "production"] as const) {
        const stripped = create_product_review_recorder({
          stage: stage_from_configuration({ TEND_STAGE: stage }),
          level_b_recording: true,
        });
        if (stripped.stage !== stage) {
          fail(
            `stage_from_configuration must read ${stage} from the configuration.`,
          );
        }
        if (stripped.level_b_is_enabled()) {
          fail(
            `With stage ${stage}, Level B must be stripped even when builder recording is asked for.`,
          );
        }
        await run_a_save_and_refusal_with_review(stripped);
        assert_no_level_b_recorded_for_stage_stripped(
          stage,
          stripped.level_b_points(),
        );
      }
    },
    broken_versions: [
      {
        what_is_broken: "the stage is fixed local, so beta records Level B",
        expected_fail_words: [
          "Level B must record nothing",
          "fixed local stage",
        ],
        run_with_the_broken_version: async () => {
          // The old wiring built the real recorder with the old fixed-local
          // stage resolver, whatever TEND_STAGE was; run the real save path
          // over that recorder for beta.
          const fixed_local = create_the_review_recorder_from_configuration_at_HEAD(
            { TEND_STAGE: "beta" },
          );
          await run_a_save_and_refusal_with_review(fixed_local);
          assert_no_level_b_recorded_for_stage_stripped(
            "beta",
            fixed_local.level_b_points(),
          );
        },
      },
    ],
  });
}

/**
 * EX-R90b: TEND_STAGE missing, unknown, beta and local. Level B records in
 * none of the first three and in the last only; a fallback to local is
 * refused.
 */
export async function assert_tend_stage_missing_and_unknown_and_beta_record_no_level_b_and_local_does(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R90b",
    row_story:
      "TEND_STAGE missing, unknown name and beta record no Level B; local records; no fallback to local",
    run_on_the_real_product: async () => {
      const cases: {
        label: string;
        env: { TEND_STAGE?: unknown };
        expected_stage: "local" | "simulation" | "beta" | "production";
        must_record: boolean;
      }[] = [
        {
          label: "missing",
          env: {},
          expected_stage: "production",
          must_record: false,
        },
        {
          label: "unknown",
          env: { TEND_STAGE: "somewhere_else" },
          expected_stage: "production",
          must_record: false,
        },
        {
          label: "beta",
          env: { TEND_STAGE: "beta" },
          expected_stage: "beta",
          must_record: false,
        },
        {
          label: "local",
          env: { TEND_STAGE: "local" },
          expected_stage: "local",
          must_record: true,
        },
      ];
      for (const one of cases) {
        const stage = stage_from_configuration(one.env);
        if (stage !== one.expected_stage) {
          fail(
            `TEND_STAGE ${one.label} must read as ${one.expected_stage}; got ${stage}.`,
          );
        }
        if (!one.must_record && stage === "local") {
          fail(
            `TEND_STAGE ${one.label} must not fall back to local.`,
          );
        }
        const review = create_product_review_recorder({
          stage,
          level_b_recording: true,
        });
        if (review.level_b_is_enabled() !== one.must_record) {
          fail(
            `TEND_STAGE ${one.label} must ${one.must_record ? "enable" : "disable"} Level B; stage was ${stage}.`,
          );
        }
        await run_a_save_and_refusal_with_review(review);
        const points = review.level_b_points();
        if (one.must_record && points.length === 0) {
          fail("TEND_STAGE local must record Level B lines.");
        }
        if (!one.must_record) {
          assert_no_level_b_recorded_for_tend_stage(one.label, points);
        }
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "the fixed stage local lets beta record (fallback to local)",
        expected_fail_words: [
          "TEND_STAGE beta must not record Level B",
          "fallback to local",
        ],
        run_with_the_broken_version: async () => {
          // The old wiring resolves the stage to local whatever the
          // configuration says; run the real save path over that recorder for
          // beta.
          const fixed_local = create_the_review_recorder_from_configuration_at_HEAD(
            { TEND_STAGE: "beta" },
          );
          await run_a_save_and_refusal_with_review(fixed_local);
          assert_no_level_b_recorded_for_tend_stage(
            "beta",
            fixed_local.level_b_points(),
          );
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// EX-R91, EX-R92, EX-R93, EX-R94: the two stop switches
// ---------------------------------------------------------------------------

type ThrowSwitchAnswer = { status: number; body: Record<string, unknown> };

function assert_throw_accepted(
  answer: ThrowSwitchAnswer,
  expected: {
    switch_name: string;
    scope: string;
    turned_on: boolean;
    stop_saving?: boolean;
    pause_notice_delivery?: boolean;
  },
): void {
  if (answer.status !== 200 || answer.body.ok !== true) {
    fail(
      `An allowed stop-switch throw must answer HTTP 200 with ok true; got HTTP ${answer.status}: ${JSON.stringify(answer.body)}.`,
    );
  }
  for (const key of [
    "switch_name",
    "scope",
    "turned_on",
  ] as const) {
    if (answer.body[key] !== expected[key]) {
      fail(
        `An allowed stop-switch throw must answer ${key} ${String(expected[key])}; got ${JSON.stringify(answer.body)}.`,
      );
    }
  }
  if (
    expected.stop_saving !== undefined &&
    answer.body.stop_saving !== expected.stop_saving
  ) {
    fail(
      `The accepted throw must report stop_saving ${String(expected.stop_saving)}; got ${JSON.stringify(answer.body)}.`,
    );
  }
  if (
    expected.pause_notice_delivery !== undefined &&
    answer.body.pause_notice_delivery !== expected.pause_notice_delivery
  ) {
    fail(
      `The accepted throw must report pause_notice_delivery ${String(expected.pause_notice_delivery)}; got ${JSON.stringify(answer.body)}.`,
    );
  }
}

function assert_throw_refused(
  answer: ThrowSwitchAnswer,
  reason_kind: string,
  rule_id: string,
): void {
  if (
    answer.body.ok !== false ||
    answer.body.outcome !== "refused" ||
    answer.body.reason_kind !== reason_kind ||
    answer.body.rule_id !== rule_id
  ) {
    fail(
      `The switch throw must refuse ${reason_kind} with rule ${rule_id}; got HTTP ${answer.status}: ${JSON.stringify(answer.body)}.`,
    );
  }
  if (answer.status !== 400) {
    fail(
      `A refused stop-switch throw must answer HTTP 400; got HTTP ${answer.status}: ${JSON.stringify(answer.body)}.`,
    );
  }
}

type ReadSwitchState = {
  stop_saving: boolean;
  pause_notice_delivery: boolean;
  uses: Record<string, unknown>[];
};

async function read_switch_state(
  world: RegistrarTestWorld,
  shop: string,
): Promise<ReadSwitchState> {
  const answer = await world.read_switch_state_route(shop);
  if (
    answer.status !== 200 ||
    !is_plain_object(answer.body) ||
    answer.body.ok !== true
  ) {
    fail(
      `GET /read_stop_switches must answer HTTP 200 with ok true; got HTTP ${answer.status}: ${JSON.stringify(answer.body)}.`,
    );
  }
  const stop_saving = answer.body.stop_saving === true;
  const pause_notice_delivery = answer.body.pause_notice_delivery === true;
  const uses = Array.isArray(answer.body.uses)
    ? (answer.body.uses as Record<string, unknown>[])
    : [];
  const from_store = read_stop_switches(
    world.register_executor(shop),
  ) as unknown as {
    ok?: boolean;
    stop_saving?: boolean;
    pause_notice_delivery?: boolean;
    uses?: unknown;
  };
  if (from_store.ok !== true) {
    fail(
      "The stop-switch store door read_stop_switches must answer the switch state, not cannot_read.",
    );
  }
  if (
    from_store.stop_saving !== stop_saving ||
    from_store.pause_notice_delivery !== pause_notice_delivery
  ) {
    fail(
      `The stop-switch store door must agree with the register route: route ${JSON.stringify({ stop_saving, pause_notice_delivery })}, door ${JSON.stringify({
        stop_saving: from_store.stop_saving,
        pause_notice_delivery: from_store.pause_notice_delivery,
      })}.`,
    );
  }
  const use_rows =
    Array.isArray(from_store.uses) && from_store.uses.length > 0
      ? (from_store.uses as Record<string, unknown>[])
      : uses;
  return { stop_saving, pause_notice_delivery, uses: use_rows };
}

function assert_use_recorded(
  uses: Record<string, unknown>[],
  expected: {
    switch_name: string;
    scope: string;
    turned_on: boolean;
    person_id: string;
    role: string;
    second_person_id?: string;
  },
): void {
  const matching = uses.filter(
    (use) =>
      use.switch_name === expected.switch_name &&
      use.scope === expected.scope &&
      use.turned_on === expected.turned_on &&
      use.thrown_by_person_id === expected.person_id &&
      use.thrown_by_role === expected.role,
  );
  const use = matching[matching.length - 1];
  if (use === undefined) {
    fail(
      `Each switch throw must be recorded with who, role, switch, scope and turn; expected ${JSON.stringify(expected)} in ${JSON.stringify(uses)}.`,
    );
  }
  if (typeof use.thrown_at !== "string" || use.thrown_at.length === 0) {
    fail(
      `Each switch use must record when it was thrown; got ${JSON.stringify(use)}.`,
    );
  }
  if (expected.second_person_id !== undefined) {
    if (use.second_person_id !== expected.second_person_id) {
      fail(
        `The all-businesses throw use must record its second person ${expected.second_person_id}; got ${JSON.stringify(use)}.`,
      );
    }
  } else if (
    use.second_person_id !== undefined &&
    use.second_person_id !== null &&
    use.second_person_id !== ""
  ) {
    fail(
      `A one-business throw records no second person; got ${JSON.stringify(use)}.`,
    );
  }
}

function assert_a_write_was_refused_stopped(result: RouteWriteResult): void {
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "stopped" ||
    result.rule_id !== "R93"
  ) {
    fail(
      `Stop saving must refuse a new write stopped (R93); got ${JSON.stringify(result)}.`,
    );
  }
}

function assert_a_write_refused_stopped_records_a_refusal_answer(
  result: RouteWriteResult,
): void {
  assert_a_write_was_refused_stopped(result);
}

function a_register_door_without_switches(): BusinessRegisterDoor {
  const legacy = create_in_memory_business_register_door();
  return {
    ...legacy,
    async read_stop_switches() {
      return {
        ok: true as const,
        stop_saving: false,
        pause_notice_delivery: false,
      };
    },
  };
}

async function run_a_save_through_direct_accept_with_a_register(
  register: BusinessRegisterDoor,
): Promise<RouteWriteResult> {
  const opened = open_a_sqlite_situation_store("S-legacy-1");
  try {
    const options: AcceptSituationWriteOptions = {
      ...the_register_writers_of(register),
      clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
      tip_store: opened.store,
      situation_store: opened.store,
      person_file: create_in_memory_person_file_door(),
      register,
      author_from_settings: "conversation_manager",
    };
    return (await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: "idem-legacy-switch-save",
      }),
      options,
    )) as RouteWriteResult;
  } finally {
    opened.close();
  }
}

function a_memory_stand_in_that_fails_and_counts(): {
  binding: { fetch: (request: Request) => Promise<Response> };
  call_count: () => number;
} {
  let calls = 0;
  return {
    binding: {
      async fetch() {
        calls += 1;
        return Response.json({ ok: false, reason: "hearer_apply_failed" });
      },
    },
    call_count: () => calls,
  };
}

/**
 * EX-R91: exactly two stop switches; stop saving refuses writes while reads
 * answer; pause keeps pending rows and arms no new alarm while saves
 * continue; a third switch name and a per-folder switch are refused and
 * there is no third switch door.
 */
export async function assert_there_are_exactly_two_stop_switches_and_no_third(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R91",
    row_story:
      "there are exactly two stop switches; stop saving refuses writes while reads answer; pause keeps rows and arms no alarm while saves continue; no third switch exists",
    run_on_the_real_product: async () => {
      const names = [...STOP_SWITCH_NAMES].sort();
      if (
        names.join("|") !== "pause_notice_delivery|stop_saving"
      ) {
        fail(
          `There must be exactly two stop switches: stop_saving and pause_notice_delivery, any other switch name refuses shape_wrong with R91; got ${JSON.stringify(STOP_SWITCH_NAMES)}.`,
        );
      }
      const world = new RegistrarTestWorld({ label: "r91" });
      try {
        const first = await world.accept_write(
          "bloom",
          "S-switch-1",
          build_fixture_situation_write_body({
            situation_id: "S-switch-1",
            idempotency_key: "idem-r91-first",
          }),
        );
        if (!first.ok || first.outcome !== "situation_write_save_done") {
          fail(`The setup write must save; got ${JSON.stringify(first)}.`);
        }
        const settings = configurator_settings();
        const stopped = await world.throw_switch_route("bloom", settings, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_accepted(stopped as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
          stop_saving: true,
          pause_notice_delivery: false,
        });
        const refused = await world.accept_write(
          "bloom",
          "S-switch-1",
          build_fixture_situation_write_body({
            situation_id: "S-switch-1",
            built_on_version: 1,
            idempotency_key: "idem-r91-stopped",
          }),
        );
        assert_a_write_was_refused_stopped(refused);
        const read_while_stopped = await world.get_situation_json(
          "bloom",
          "S-switch-1",
          "/read_tip",
        );
        if (read_while_stopped.status !== 200) {
          fail(
            `Reads must answer while saving is stopped; GET /read_tip got HTTP ${read_while_stopped.status}: ${JSON.stringify(read_while_stopped.body)}.`,
          );
        }

        const stop_off = await world.throw_switch_route("bloom", settings, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: false,
        });
        assert_throw_accepted(stop_off as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: false,
          stop_saving: false,
          pause_notice_delivery: false,
        });
        const pause_on = await world.throw_switch_route("bloom", settings, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_accepted(pause_on as ThrowSwitchAnswer, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
          stop_saving: false,
          pause_notice_delivery: true,
        });

        const alarm = world.situation_alarm("bloom", "S-switch-1");
        const sets_before_paused_save = alarm.set_count;
        const paused_save = await world.accept_write(
          "bloom",
          "S-switch-1",
          build_fixture_situation_write_body({
            situation_id: "S-switch-1",
            built_on_version: 1,
            idempotency_key: "idem-r91-paused-save",
          }),
        );
        if (!paused_save.ok || paused_save.outcome !== "situation_write_save_done") {
          fail(
            `While delivery is paused, saving must continue; got ${JSON.stringify(paused_save)}.`,
          );
        }
        if (alarm.set_count !== sets_before_paused_save) {
          fail(
            "While delivery is paused, no new alarm may be armed on a save.",
          );
        }
        const pending_before_drain = world
          .situation_door("bloom", "S-switch-1")
          .list_undelivered_pending_notice_rows("S-switch-1");
        if (pending_before_drain.length === 0) {
          fail(
            "While delivery is paused, the pending rows must stay in the store.",
          );
        }
        const drain = await world.drain_pending("bloom", "S-switch-1");
        if (!drain.ok) {
          fail(
            `A paused drain must answer ok without delivering; got ${JSON.stringify(drain)}.`,
          );
        }
        if (drain.delivered_count !== 0 || drain.retry_alarm_armed !== false) {
          fail(
            `While delivery is paused, a drain must deliver nothing and arm no alarm; got ${JSON.stringify(drain)}.`,
          );
        }
        const pending_after_drain = world
          .situation_door("bloom", "S-switch-1")
          .list_undelivered_pending_notice_rows("S-switch-1");
        if (pending_after_drain.length !== pending_before_drain.length) {
          fail(
            "While delivery is paused, the pending rows must stay; a drain changed them.",
          );
        }
        if (alarm.set_count !== sets_before_paused_save) {
          fail(
            "While delivery is paused, a drain must not arm a new alarm.",
          );
        }

        const uses_before_third = (await read_switch_state(world, "bloom")).uses.length;
        const third_name = await world.throw_switch_route("bloom", settings, {
          switch_name: "stop_saving_per_folder",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_refused(third_name as ThrowSwitchAnswer, "shape_wrong", "R91");
        const after_third = await read_switch_state(world, "bloom");
        if (after_third.uses.length !== uses_before_third) {
          fail(
            "Refused switch names and per-folder scopes must record no use and change no switch state.",
          );
        }
        if (after_third.stop_saving !== false || after_third.pause_notice_delivery !== true) {
          fail(
            `A refused third switch must leave the two switches as they were; got ${JSON.stringify(after_third)}.`,
          );
        }
        const third_door = await world.call_register(
          "bloom",
          new Request("https://register/throw_folder_switch", {
            method: "POST",
            headers: stop_switch_headers(settings),
            body: JSON.stringify({}),
          }),
        );
        if (third_door.status !== 404) {
          fail(
            `There is no third switch door; a third route must answer 404, got HTTP ${third_door.status}.`,
          );
        }
      } finally {
        world.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "no switch exists, so a write is not refused stopped",
        expected_fail_words: ["Stop saving must refuse a new write stopped"],
        run_with_the_broken_version: async () => {
          const legacy_register = a_register_door_without_switches();
          const saved = await run_a_save_through_direct_accept_with_a_register(
            legacy_register,
          );
          assert_a_write_refused_stopped_records_a_refusal_answer(saved);
        },
      },
    ],
  });
}

/**
 * EX-R92: the configurator throws stop saving for Bloom; product team throws
 * for all businesses only with a second, different product-team person; a
 * wrong role refuses author_not_allowed; a missing or same second person
 * refuses parts_missing; each use is recorded.
 */
export async function assert_who_may_throw_each_switch_and_each_use_is_recorded(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R92",
    row_story:
      "configurator and owner throw for one business; product team throws for all businesses only with a different second product-team person; each use recorded",
    run_on_the_real_product: async () => {
      const world = new RegistrarTestWorld({ label: "r92" });
      try {
        const configurator = configurator_settings();
        const config_throw = await world.throw_switch_route(
          "bloom",
          configurator,
          {
            switch_name: "stop_saving",
            scope: "one_business",
            turned_on: true,
          },
        );
        assert_throw_accepted(config_throw as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
          stop_saving: true,
          pause_notice_delivery: false,
        });
        const after_config = await read_switch_state(world, "bloom");
        if (after_config.uses.length !== 1) {
          fail(
            `The configurator's throw must append one use row; got ${JSON.stringify(after_config.uses)}.`,
          );
        }
        assert_use_recorded(after_config.uses, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
          person_id: "person-configurator",
          role: "configurator",
        });
        const shop_row = world
          .register_executor("bloom")
          .read_one<{ shop: string }>(
            "SELECT shop FROM belongs_to WHERE one_row = 1",
          );
        if (shop_row?.shop !== "bloom") {
          fail(
            "Each switch use is recorded in the business's register object; this register must belong to bloom.",
          );
        }

        const product_team_alone = configurator_settings({
          person_id: "person-product-1",
          role: "product_team",
        });
        const alone = await world.throw_switch_route(
          "bloom",
          product_team_alone,
          {
            switch_name: "stop_saving",
            scope: "all_businesses",
            turned_on: true,
          },
        );
        assert_throw_refused(alone as ThrowSwitchAnswer, "parts_missing", "R92");

        const same_second = configurator_settings({
          person_id: "person-product-1",
          role: "product_team",
          second_person_id: "person-product-1",
        });
        const same = await world.throw_switch_route("bloom", same_second, {
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
        });
        assert_throw_refused(same as ThrowSwitchAnswer, "parts_missing", "R92");

        const wrong_role = configurator_settings({
          shop: "bloom",
          person_id: "person-owner",
          role: "owner",
        });
        const owner_all = await world.throw_switch_route(
          "bloom",
          wrong_role,
          {
            switch_name: "stop_saving",
            scope: "all_businesses",
            turned_on: true,
          },
        );
        assert_throw_refused(
          owner_all as ThrowSwitchAnswer,
          "author_not_allowed",
          "R92",
        );

        const product_team_with_second = configurator_settings({
          person_id: "person-product-1",
          role: "product_team",
          second_person_id: "person-product-2",
        });
        const all_businesses = await world.throw_switch_route(
          "bloom",
          product_team_with_second,
          {
            switch_name: "stop_saving",
            scope: "all_businesses",
            turned_on: true,
          },
        );
        assert_throw_accepted(all_businesses as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
          stop_saving: true,
          pause_notice_delivery: false,
        });
        const owner_pause = await world.throw_switch_route("bloom", wrong_role, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_accepted(owner_pause as ThrowSwitchAnswer, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
          stop_saving: true,
          pause_notice_delivery: true,
        });

        const state = await read_switch_state(world, "bloom");
        if (state.uses.length !== 3) {
          fail(
            `Only accepted throws append use rows; expected 3 uses, got ${JSON.stringify(state.uses)}.`,
          );
        }
        assert_use_recorded(state.uses, {
          switch_name: "stop_saving",
          scope: "all_businesses",
          turned_on: true,
          person_id: "person-product-1",
          role: "product_team",
          second_person_id: "person-product-2",
        });
        assert_use_recorded(state.uses, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
          person_id: "person-owner",
          role: "owner",
        });
      } finally {
        world.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "no role or second-person check exists (the old register accepts every throw)",
        expected_fail_words: ["must refuse parts_missing with rule R92"],
        run_with_the_broken_version: async () => {
          const world = new RegistrarTestWorld({ label: "r92-broken" });
          try {
            const product_team_alone = configurator_settings({
              person_id: "person-product-1",
              role: "product_team",
            });
            const request = new Request(
              "https://register/throw_stop_switch",
              {
                method: "POST",
                headers: stop_switch_headers(product_team_alone),
                body: JSON.stringify({
                  switch_name: "stop_saving",
                  scope: "all_businesses",
                  turned_on: true,
                }),
              },
            );
            const old_answer =
              await run_the_register_throw_stop_switch_route_at_HEAD(
                world.register_executor("bloom"),
                request,
              );
            assert_throw_refused(
              old_answer as ThrowSwitchAnswer,
              "parts_missing",
              "R92",
            );
          } finally {
            world.close();
          }
        },
      },
    ],
  });
}

/**
 * EX-R93: saving stopped for Bloom refuses a new write stopped, reads answer,
 * Bob keeps saving, a save already past the switch finishes, and an
 * unreadable switch faults store_unavailable with nothing saved.
 */
export async function assert_saving_stops_for_bloom_and_a_save_past_the_switch_finishes(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R93",
    row_story:
      "saving stopped for Bloom refuses writes stopped while reads answer, Bob saves, a save already past the switch finishes, and an unreadable switch is never off",
    run_on_the_real_product: async () => {
      const world = new RegistrarTestWorld({ label: "r93" });
      try {
        const settings = configurator_settings();
        const thrown = await world.throw_switch_route("bloom", settings, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_accepted(thrown as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: true,
          stop_saving: true,
          pause_notice_delivery: false,
        });

        const refused = await world.accept_write(
          "bloom",
          "S-stopped-1",
          build_fixture_situation_write_body({
            situation_id: "S-stopped-1",
            idempotency_key: "idem-r93-stopped",
          }),
        );
        assert_a_write_was_refused_stopped(refused);
        const evidence = await world.read_product_evidence(
          "bloom",
          "S-stopped-1",
        );
        assert_level_a_has_refusal(evidence, refused);

        const read = await world.get_situation_json(
          "bloom",
          "S-stopped-1",
          "/read_tip",
        );
        if (read.status !== 200) {
          fail(
            `A read while saving is stopped must answer; GET /read_tip got HTTP ${read.status}: ${JSON.stringify(read.body)}.`,
          );
        }
        const tip = is_plain_object(read.body) && is_plain_object(read.body.tip)
          ? read.body.tip
          : undefined;
        if (tip?.newest_version !== 0) {
          fail(
            `A stopped write saves nothing, so the tip must stay at 0; got ${JSON.stringify(read.body)}.`,
          );
        }

        const bob = await world.accept_write(
          "bob",
          "S-bob-1",
          build_fixture_situation_write_body({
            situation_id: "S-bob-1",
            belongs_to_person_id: "person-bob",
            caused_by: { kind: "person", person_id: "person-bob" },
            idempotency_key: "idem-r93-bob",
          }),
        );
        if (!bob.ok || bob.outcome !== "situation_write_save_done") {
          fail(
            `Bob must keep saving while Bloom is stopped; got ${JSON.stringify(bob)}.`,
          );
        }

        // The unreadable switch is never off: a write faults store_unavailable
        // with nothing saved.
        const stop_off = await world.throw_switch_route("bloom", settings, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: false,
        });
        assert_throw_accepted(stop_off as ThrowSwitchAnswer, {
          switch_name: "stop_saving",
          scope: "one_business",
          turned_on: false,
          stop_saving: false,
          pause_notice_delivery: false,
        });
        world.fail_next_read_stop_switches = true;
        const faulted = await world.accept_write(
          "bloom",
          "S-unreadable-1",
          build_fixture_situation_write_body({
            situation_id: "S-unreadable-1",
            idempotency_key: "idem-r93-unreadable",
          }),
        );
        if (
          faulted.ok ||
          faulted.outcome !== "fault" ||
          faulted.reason_kind !== "store_unavailable" ||
          faulted.rule_id !== "R93"
        ) {
          fail(
            `An unreadable switch is never off: the write must fault store_unavailable with rule R93 and save nothing; got ${JSON.stringify(faulted)}.`,
          );
        }
        const unreadable_read = await world.get_situation_json(
          "bloom",
          "S-unreadable-1",
          "/read_tip",
        );
        const unreadable_tip =
          is_plain_object(unreadable_read.body) &&
          is_plain_object(unreadable_read.body.tip)
            ? unreadable_read.body.tip
            : undefined;
        if (unreadable_tip?.newest_version !== 0) {
          fail(
            "A write faulted by an unreadable switch must save nothing.",
          );
        }
      } finally {
        world.close();
      }

      // A save already past the switch finishes: start a save while the switch
      // is off, throw the switch in the middle of its freshness step, and let
      // it finish.
      const opened = open_a_sqlite_situation_store("S-in-flight-1");
      try {
        const register = create_in_memory_business_register_door();
        let threw = false;
        const settings = configurator_settings();
        const options: AcceptSituationWriteOptions = {
          ...the_register_writers_of(register),
          register_created_row_writer: async (row) => {
            if (!threw) {
              threw = true;
              const answer = await register.throw_stop_switch({
                settings: settings as never,
                switch_name: "stop_saving",
                scope: "one_business",
                turned_on: true,
                thrown_at: "2026-12-24T09:00:00.000Z",
              });
              if (!answer.ok) {
                fail(
                  `The in-flight row's switch throw must be accepted; got ${JSON.stringify(answer)}.`,
                );
              }
            }
            const written = await register.write_a_created_row(row);
            return written.ok
              ? { ok: true as const, already_written: written.already_written }
              : { ok: false as const, reason: "register_write_failed" as const };
          },
          register_link_row_writer: async (row) => {
            const written = await register.write_a_link_row(row);
            return written.ok
              ? { ok: true as const, already_written: written.already_written }
              : { ok: false as const, reason: "register_write_failed" as const };
          },
          clock: a_registrar_clock_fixed_at("2026-12-24T09:00:00.000Z"),
          tip_store: opened.store,
          situation_store: opened.store,
          person_file: create_in_memory_person_file_door(),
          register,
          author_from_settings: "conversation_manager",
        };
        const in_flight = await accept_situation_write(
          build_fixture_situation_write_body({
            situation_id: "S-in-flight-1",
            idempotency_key: "idem-in-flight",
          }),
          options,
        );
        if (
          !in_flight.ok ||
          in_flight.outcome !== "situation_write_save_done"
        ) {
          fail(
            `A save already past the switch must finish; got ${JSON.stringify(in_flight)}.`,
          );
        }
        const next = await accept_situation_write(
          build_fixture_situation_write_body({
            situation_id: "S-in-flight-1",
            built_on_version: 1,
            idempotency_key: "idem-after-switch",
          }),
          options,
        );
        assert_a_write_was_refused_stopped(next as RouteWriteResult);
      } finally {
        opened.close();
      }
    },
    broken_versions: [
      {
        what_is_broken: "no switch exists, so a stopped write still saves",
        expected_fail_words: ["Stop saving must refuse a new write stopped"],
        run_with_the_broken_version: async () => {
          const legacy_register = a_register_door_without_switches();
          const saved = await run_a_save_through_direct_accept_with_a_register(
            legacy_register,
          );
          assert_a_write_refused_stopped_records_a_refusal_answer(saved);
        },
      },
    ],
  });
}

/**
 * EX-R94: delivery paused. A save commits, the alarm fires: pending rows
 * stay, no new alarm is armed, saving continues. Lifting the pause arms
 * nothing by itself; a drain after the lift arms again while rows remain.
 */
export async function assert_delivery_pause_keeps_rows_arms_no_alarm_and_saving_continues(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R94",
    row_story:
      "while delivery is paused pending rows stay, the alarm delivers nothing and arms no new alarm, saving continues, lifting arms nothing by itself, and a drain after the lift arms again while rows remain",
    run_on_the_real_product: async () => {
      const failing_memory = a_memory_stand_in_that_fails_and_counts();
      const world = new RegistrarTestWorld({
        label: "r94",
        memory_hearer_binding: failing_memory.binding,
      });
      try {
        const settings = configurator_settings();
        const pause_on = await world.throw_switch_route("bloom", settings, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
        });
        assert_throw_accepted(pause_on as ThrowSwitchAnswer, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: true,
          stop_saving: false,
          pause_notice_delivery: true,
        });
        const saved = await world.accept_write(
          "bloom",
          "S-paused-1",
          build_fixture_situation_write_body({
            situation_id: "S-paused-1",
            idempotency_key: "idem-r94-save",
          }),
        );
        if (!saved.ok || saved.outcome !== "situation_write_save_done") {
          fail(
            `While delivery is paused, a save must still commit; got ${JSON.stringify(saved)}.`,
          );
        }
        const alarm = world.situation_alarm("bloom", "S-paused-1");
        const pending_before_alarm = world
          .situation_door("bloom", "S-paused-1")
          .list_undelivered_pending_notice_rows("S-paused-1");
        if (pending_before_alarm.length === 0) {
          fail(
            "While delivery is paused, the pending rows must stay after a save.",
          );
        }
        if (alarm.set_count !== 0 || alarm.at_ms !== null) {
          fail(
            "While delivery is paused, no new alarm may be armed; the pending rows must stay.",
          );
        }
        if (failing_memory.call_count() !== 0) {
          fail(
            "While delivery is paused, a save must not deliver notices.",
          );
        }

        await world.ring_alarm("bloom", "S-paused-1");
        const pending_after_alarm = world
          .situation_door("bloom", "S-paused-1")
          .list_undelivered_pending_notice_rows("S-paused-1");
        if (pending_after_alarm.length !== pending_before_alarm.length) {
          fail(
            "While delivery is paused, the alarm fires and the pending rows must stay.",
          );
        }
        if (alarm.set_count !== 0 || alarm.at_ms !== null) {
          fail(
            "While delivery is paused, the alarm fires and no new alarm may be armed.",
          );
        }
        if (failing_memory.call_count() !== 0) {
          fail(
            "While delivery is paused, the alarm must not deliver notices to a hearer.",
          );
        }

        const paused_drain = await world.drain_pending("bloom", "S-paused-1");
        if (
          !paused_drain.ok ||
          paused_drain.delivered_count !== 0 ||
          paused_drain.retry_alarm_armed !== false
        ) {
          fail(
            `While delivery is paused, a drain must deliver nothing and arm no alarm; got ${JSON.stringify(paused_drain)}.`,
          );
        }
        if (failing_memory.call_count() !== 0) {
          fail(
            "While delivery is paused, a drain must not call a hearer.",
          );
        }
        if (alarm.set_count !== 0 || alarm.at_ms !== null) {
          fail(
            "While delivery is paused, a drain must not arm a new alarm.",
          );
        }

        const saved_again = await world.accept_write(
          "bloom",
          "S-paused-1",
          build_fixture_situation_write_body({
            situation_id: "S-paused-1",
            built_on_version: 1,
            idempotency_key: "idem-r94-save-2",
          }),
        );
        if (
          !saved_again.ok ||
          saved_again.outcome !== "situation_write_save_done"
        ) {
          fail(
            `While delivery is paused, saving must continue; got ${JSON.stringify(saved_again)}.`,
          );
        }
        if (alarm.set_count !== 0 || alarm.at_ms !== null) {
          fail(
            "While delivery is paused, no new alarm may be armed on a later save either.",
          );
        }

        const pause_off = await world.throw_switch_route("bloom", settings, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: false,
        });
        assert_throw_accepted(pause_off as ThrowSwitchAnswer, {
          switch_name: "pause_notice_delivery",
          scope: "one_business",
          turned_on: false,
          stop_saving: false,
          pause_notice_delivery: false,
        });
        if (alarm.set_count !== 0 || alarm.at_ms !== null) {
          fail(
            "Lifting the pause must arm nothing by itself.",
          );
        }

        const drain_after_lift = await world.drain_pending(
          "bloom",
          "S-paused-1",
        );
        if (!drain_after_lift.ok) {
          fail(
            `A drain after lifting the pause must run; got ${JSON.stringify(drain_after_lift)}.`,
          );
        }
        if (drain_after_lift.retry_alarm_armed !== true) {
          fail(
            `After the pause is lifted, a drain must arm again while pending rows remain; got ${JSON.stringify(drain_after_lift)}.`,
          );
        }
        if (alarm.set_count === 0 || alarm.at_ms === null) {
          fail(
            "After the pause is lifted, a drain must arm the alarm again while pending rows remain.",
          );
        }
        if (failing_memory.call_count() === 0) {
          fail(
            "After the pause is lifted, a drain must try the pending notice.",
          );
        }
      } finally {
        world.close();
      }
    },
    broken_versions: [
      {
        what_is_broken:
          "no pause exists, so a drain delivers and arms an alarm while paused",
        expected_fail_words: ["no new alarm may be armed"],
        run_with_the_broken_version: async () => {
          const opened = open_a_sqlite_situation_store("S-paused-1");
          try {
            seed_a_pending_memory_notice(
              opened.store,
              "S-paused-1",
            );
            const hearers = create_in_memory_hearer_door_registry();
            hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
            const alarm = create_in_memory_delivery_retry_alarm_door();
            const legacy_register = a_register_door_without_switches();
            await run_deliver_pending_notices({
              situation_id: "S-paused-1",
              situation_store: opened.store,
              hearer_doors: hearers,
              delivery_retry_alarm: alarm,
              person_file: create_in_memory_person_file_door(),
              register: legacy_register,
            });
            if (alarm.delivery_retry_wake_is_armed()) {
              fail(
                "While delivery is paused, no new alarm may be armed; the pending rows must stay (no pause exists broken version).",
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
// EX-R31 and EX-R32: the structure and import check
// ---------------------------------------------------------------------------

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

function strip_comments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

function copy_the_product_tree_into(target: string): void {
  const { top_folders } = read_the_law_structure_tables();
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(COMPONENT_ROOT, {
    withFileTypes: true,
  })) {
    if (entry.isDirectory() && top_folders.includes(entry.name)) {
      copy_a_directory_recursively(
        join(COMPONENT_ROOT, entry.name),
        join(target, entry.name),
      );
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".ts")) {
      copyFileSync(join(COMPONENT_ROOT, entry.name), join(target, entry.name));
    }
  }
}

function copy_a_directory_recursively(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      copy_a_directory_recursively(
        join(source, entry.name),
        join(target, entry.name),
      );
      continue;
    }
    if (entry.isFile()) {
      copyFileSync(join(source, entry.name), join(target, entry.name));
    }
  }
}

function with_a_copied_product_tree(
  prefix: string,
  work: (root: string) => void | Promise<void>,
): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), `registrar-64-${prefix}-`));
  const run = async (): Promise<void> => {
    try {
      copy_the_product_tree_into(root);
      await work(root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  return run();
}

function expect_structure_check_to_refuse(
  run_check: (root: string) => void,
  root: string,
  expected_words: readonly string[],
  what: string,
): void {
  let caught: unknown;
  try {
    run_check(root);
  } catch (error) {
    caught = error;
  }
  if (caught === undefined) {
    fail(`${what} must be refused by the structure check.`);
  }
  const message = caught instanceof Error ? caught.message : String(caught);
  if (!expected_words.every((word) => message.includes(word))) {
    fail(
      `${what} must be refused with the words ${expected_words.join(" | ")}; got: ${message}`,
    );
  }
}

const INTERNAL_IMPORT_FIXTURE =
  'import { change_kinds_the_hearer_map_names } from "./situation_save/change_kind_hearer_map";\nexport const fixture = change_kinds_the_hearer_map_names;\n';

/**
 * The row's own assertion on a fixture tree with an illegal cross-folder
 * internal import: the checker must refuse it. A broken checker that lets the
 * internal import through fails with these words.
 */
async function assert_a_cross_folder_internal_import_is_refused(
  run_check: (root: string) => void,
): Promise<void> {
  await with_a_copied_product_tree("internal-import", async (root) => {
    writeFileSync(
      join(root, "fixture_imports_internal.ts"),
      INTERNAL_IMPORT_FIXTURE,
    );
    let caught: unknown;
    try {
      run_check(root);
    } catch (error) {
      caught = error;
    }
    if (caught === undefined) {
      fail(
        "A module outside a folder importing another folder's internal file must be refused.",
      );
    }
    const message = caught instanceof Error ? caught.message : String(caught);
    if (
      !message.includes(
        "A module outside a folder may import only that folder's named door",
      )
    ) {
      fail(
        `A module outside a folder importing another folder's internal file must be refused by the named-door check; got: ${message}`,
      );
    }
  });
}

async function assert_a_caller_stitching_two_save_chain_doors_is_refused(
  run_check: (root: string) => void,
): Promise<void> {
  await with_a_copied_product_tree("r32-stitch", async (root) => {
    writeFileSync(
      join(root, "fixture_caller_stitching_two_folder_doors.ts"),
      'import { run_situation_save } from "./situation_save/run_situation_save";\nimport { run_save_path_freshness } from "./save_path_freshness/run_save_path_freshness";\nexport function stitch() { return [run_situation_save, run_save_path_freshness]; }\n',
    );
    expect_structure_check_to_refuse(
      run_check,
      root,
      ["stitch two folder doors"],
      "A fixture caller that stitches two folder doors",
    );
  });
}

async function assert_a_fixture_notices_folder_is_refused(
  run_check: (root: string) => void,
): Promise<void> {
  await with_a_copied_product_tree("r32-notices", async (root) => {
    mkdirSync(join(root, "notices"));
    writeFileSync(
      join(root, "notices", "read_notices.ts"),
      "export const notices = [];\n",
    );
    expect_structure_check_to_refuse(
      run_check,
      root,
      ["extra top folder: notices"],
      "A fixture folder tree with a separate notices folder",
    );
  });
}

async function assert_the_law_table_check_refuses_differences_both_ways(): Promise<void> {
  const real = the_code_law_table_names();
  const table_cases: {
    field: keyof typeof real;
    label: string;
    removed: string;
  }[] = [
    {
      field: "author_table_kinds",
      label: "change kind in the author table",
      removed: real.author_table_kinds[0]!,
    },
    {
      field: "hearer_map_kinds",
      label: "change kind in the hearer map",
      removed: real.hearer_map_kinds[0]!,
    },
    {
      field: "reason_kinds",
      label: "reason kind",
      removed: real.reason_kinds[0]!,
    },
    {
      field: "owed_notice_kinds",
      label: "owed notice kind",
      removed: "withdrawn_arrival",
    },
    {
      field: "owed_notice_kinds",
      label: "owed notice kind",
      removed: "return_arrival",
    },
  ];
  for (const one of table_cases) {
    if (!real[one.field].includes(one.removed)) {
      fail(
        `The code's ${one.label} table must name ${one.removed}; got ${JSON.stringify(real[one.field])}.`,
      );
    }
    const changed = { ...real, [one.field]: real[one.field].filter((name) => name !== one.removed) };
    let caught: unknown;
    try {
      assert_the_law_tables_match_the_code(changed);
    } catch (error) {
      caught = error;
    }
    if (caught === undefined) {
      fail(
        `The law table check must refuse a law name the code lacks (${one.label} ${one.removed}).`,
      );
    }
    const message = caught instanceof Error ? caught.message : String(caught);
    const expected = `The law names ${one.label} ${one.removed}, and the code does not.`;
    if (!message.includes(expected)) {
      fail(
        `The law table check must refuse a law name the code lacks; expected "${expected}"; got: ${message}`,
      );
    }
  }
  const extra_cases: { field: keyof typeof real; label: string }[] = [
    { field: "author_table_kinds", label: "change kind in the author table" },
    { field: "hearer_map_kinds", label: "change kind in the hearer map" },
    { field: "reason_kinds", label: "reason kind" },
    { field: "owed_notice_kinds", label: "owed notice kind" },
  ];
  for (const one of extra_cases) {
    const invented = "invented_name_not_in_law";
    const changed = { ...real, [one.field]: [...real[one.field], invented] };
    let caught: unknown;
    try {
      assert_the_law_tables_match_the_code(changed);
    } catch (error) {
      caught = error;
    }
    if (caught === undefined) {
      fail(
        `The law table check must refuse a code name the law lacks (${one.label} ${invented}).`,
      );
    }
    const message = caught instanceof Error ? caught.message : String(caught);
    const expected = `The code names ${one.label} ${invented}, and the law does not.`;
    if (!message.includes(expected)) {
      fail(
        `The law table check must refuse a code name the law lacks; expected "${expected}"; got: ${message}`,
      );
    }
  }
}

/**
 * EX-R31: the real component's modules pass the import and top-folder check:
 * outside imports go only through each folder's named door from the
 * Structure table, internals stay inside, and the top folders are exactly
 * the law's list. The row runs the real check on the real tree and on fixture
 * copies.
 */
export async function assert_real_product_modules_pass_the_import_and_top_folder_check(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R31",
    row_story:
      "outside imports go only through named doors, internals stay inside, and only the law's top folders exist",
    run_on_the_real_product: async () => {
      run_the_structure_and_import_check(COMPONENT_ROOT);
      await assert_a_cross_folder_internal_import_is_refused(
        run_the_structure_and_import_check,
      );
      await assert_a_fixture_notices_folder_is_refused(
        run_the_structure_and_import_check,
      );
    },
    broken_versions: [
      {
        what_is_broken:
          "the old structure checker lacks the internal-import refusal, so a cross-folder internal import is not refused",
        expected_fail_words: [
          "A module outside a folder importing another folder's internal file must be refused",
        ],
        run_with_the_broken_version: async () => {
          await assert_a_cross_folder_internal_import_is_refused(
            run_the_structure_and_import_check_without_the_internal_import_refusal,
          );
        },
      },
    ],
  });
}

/**
 * EX-R32: a fixture caller stitching two folder doors and a fixture folder
 * tree with a separate notices folder are both refused; the real tree passes;
 * and the law tables and code must match in both directions.
 */
export async function assert_rejected_top_maps_are_refused_and_law_tables_match_code(): Promise<void> {
  await prove_this_row({
    row_id: "EX-R32",
    row_story:
      "a fixture caller stitching two folder doors and a fixture notices folder are refused; the real tree passes; law tables match code in both directions",
    run_on_the_real_product: async () => {
      run_the_structure_and_import_check(COMPONENT_ROOT);
      await assert_a_cross_folder_internal_import_is_refused(
        run_the_structure_and_import_check,
      );
      await assert_a_caller_stitching_two_save_chain_doors_is_refused(
        run_the_structure_and_import_check,
      );
      await assert_a_fixture_notices_folder_is_refused(
        run_the_structure_and_import_check,
      );
      await assert_the_law_table_check_refuses_differences_both_ways();
    },
    broken_versions: [
      {
        what_is_broken:
          "the old structure checker lacks the internal-import refusal, so a cross-folder internal import is not refused",
        expected_fail_words: [
          "A module outside a folder importing another folder's internal file must be refused",
        ],
        run_with_the_broken_version: async () => {
          await assert_a_cross_folder_internal_import_is_refused(
            run_the_structure_and_import_check_without_the_internal_import_refusal,
          );
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// The rows this file proves
// ---------------------------------------------------------------------------

export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R31": assert_real_product_modules_pass_the_import_and_top_folder_check,
  "EX-R32": assert_rejected_top_maps_are_refused_and_law_tables_match_code,
  "EX-R89": assert_level_a_refusal_delivery_and_owed_write_read_back_after_a_restart,
  "EX-R90": assert_level_b_records_with_the_running_stage_and_is_stripped_in_beta,
  "EX-R90b": assert_tend_stage_missing_and_unknown_and_beta_record_no_level_b_and_local_does,
  "EX-R91": assert_there_are_exactly_two_stop_switches_and_no_third,
  "EX-R92": assert_who_may_throw_each_switch_and_each_use_is_recorded,
  "EX-R93": assert_saving_stops_for_bloom_and_a_save_past_the_switch_finishes,
  "EX-R94": assert_delivery_pause_keeps_rows_arms_no_alarm_and_saving_continues,
};
