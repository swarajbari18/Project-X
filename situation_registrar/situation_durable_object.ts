/**
 * The Situation Registrar’s Durable Object classes.
 *
 * Four data-holding classes, each with its own SQLite and its own binding:
 *   SituationStoreDurableObject       <shop>:<situation_id>
 *   PersonFileStoreDurableObject      <shop>:person:<person_id>
 *   AddressEntryStoreDurableObject    <shop>:address:<address>
 *   BusinessRegisterStoreDurableObject <shop>:register
 *
 * Every object records its shop at first use and refuses any other shop; the
 * entry passes the private door’s settings in one header, and the object reads
 * them only from that header. The object compares its own name with the id in
 * the message before it reads or writes anything.
 *
 * The old SituationDurableObject stays at the bottom of this file, unchanged,
 * until the shared packaging files move to the four classes.
 */

import {
  accept_situation_write,
  type AcceptSituationWriteResult,
  type OuterChainStepName,
} from "./accept_situation_write";
import {
  create_business_register_store_object,
  create_person_file_store_object,
  split_a_store_object_name,
} from "./shapes/create_store_objects";
import type { RefusedOrFaultWriteResult } from "./shapes/refuse_and_fault_result";
import type { StoreSqlExecutor } from "./shapes/store_sql_executor";
import {
  check_the_situation_store_tables_on_wake,
  create_the_situation_store_door,
  ensure_the_situation_store_belongs_to,
} from "./situation_store/situation_store_sqlite";
import {
  check_the_person_file_store_tables_on_wake,
  ensure_the_person_file_store_belongs_to,
  write_one_situation_version_into_the_person_file,
} from "./person_file_store/person_file_store_sqlite";
import {
  bind_an_address_to_a_person,
  check_the_address_entry_store_tables_on_wake,
  ensure_the_address_entry_store_belongs_to,
  look_up_the_person_for_an_address,
} from "./address_entry_store/address_entry_store_sqlite";
import {
  check_the_business_register_store_tables_on_wake,
  ensure_the_business_register_store_belongs_to,
  write_a_number_row_for_this_situation,
} from "./business_register_store/business_register_store_sqlite";
import {
  read_the_private_door_settings_from_the_request_header,
  type ThePrivateDoorSettings,
  type ThePrivateDoorSettingsOutcome,
} from "./the_private_doors_settings";
import { create_person_file_door_calling_a_durable_object } from "./save_path_freshness/person_file_door";
import { create_business_register_door_calling_a_durable_object } from "./save_path_freshness/business_register_door";
import type { PersonFileDoor } from "./save_path_freshness/person_file_door";
import type { BusinessRegisterDoor } from "./save_path_freshness/business_register_door";
import { run_deliver_pending_notices } from "./notice_delivery/run_deliver_pending_notices";
import { create_in_memory_hearer_door_registry } from "./notice_delivery/hearer_door";
import { create_in_memory_delivery_retry_alarm_door } from "./notice_delivery/delivery_retry_alarm_door";
import { create_product_review_recorder } from "./review_evidence/product_review_recorder";
import { HEARER_PERSON_FILE, HEARER_REGISTER } from "./situation_save/change_kind_hearer_map";
import {
  wire_situation_doors_as_named_doubles_for_watched_consumer,
  type WatchedConsumerSituationDoors,
} from "./packaging/wire_situation_doors_as_named_doubles_for_watched_consumer";

export type RegistrarStoreBindings = {
  SITUATION_STORE?: DurableObjectNamespace;
  PERSON_FILE_STORE?: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE?: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE?: DurableObjectNamespace;
};

/**
 * The executor product code uses inside a Durable Object: the object’s own
 * SQLite, with one transaction at a time.
 */
export function store_executor_from_durable_object_storage(
  storage: DurableObjectStorage,
): StoreSqlExecutor {
  const sql = storage.sql;
  return {
    run(statement, ...values) {
      sql.exec(statement, ...values);
    },
    read_all(statement, ...values) {
      return sql.exec(statement, ...values).toArray() as never;
    },
    read_one(statement, ...values) {
      return sql.exec(statement, ...values).toArray()[0] as never;
    },
    with_one_transaction(work) {
      return storage.transactionSync(work);
    },
  };
}

export type ObjectNameCheckOutcome =
  | {
      ok: true;
      shop: string;
      situation_id: string;
      settings: ThePrivateDoorSettings;
    }
  | RefusedOrFaultWriteResult;

/**
 * R35 / R103: the object compares its own name with the id in the message and
 * reads the settings only from the entry’s header, in this order:
 *   1. the object’s own name split at its first `:` (empty part → id_shape_wrong);
 *   2. the settings header present and complete (else private_door_settings_missing);
 *   3. the settings’ shop equals the object’s own shop (else object_name_is_not_this_shops);
 *   4. the id in the message is one bare token (else id_shape_wrong);
 *   5. the settings’ shop plus the id equals the object’s own name (else object_name_is_not_this_shops).
 *
 * The settings reader is a dependency: the object passes the real header
 * reader, and a test can pass a reader that falls back to a default shop.
 */
export function check_the_object_name_and_the_private_door_settings(input: {
  object_name: string;
  request: Request;
  situation_id_in_the_message: string;
  read_the_settings?: (request: Request) => ThePrivateDoorSettingsOutcome;
}): ObjectNameCheckOutcome {
  const split = split_a_store_object_name(input.object_name);
  if (!("ok" in split) || split.ok !== true) {
    return split as RefusedOrFaultWriteResult;
  }

  const read_the_settings =
    input.read_the_settings ?? read_the_private_door_settings_from_the_request_header;
  const settings_read = read_the_settings(input.request);
  if (!settings_read.ok) {
    return settings_read;
  }
  const settings = settings_read.settings;

  if (settings.shop !== split.shop) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "object_name_is_not_this_shops",
      rule_id: "R35",
      detail: `The private door settings name shop ${settings.shop}, but this object is ${input.object_name}; a request from another shop is refused and nothing is read or written.`,
    };
  }

  const message_id = input.situation_id_in_the_message;
  if (
    message_id.length === 0 ||
    message_id.includes(":") ||
    message_id.trim() !== message_id
  ) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "id_shape_wrong",
      rule_id: "R35",
      detail: `The message id ${message_id} is not one bare token; the object reaches <shop>:<id> from the settings and the bare id.`,
    };
  }

  if (`${settings.shop}:${message_id}` !== input.object_name) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "object_name_is_not_this_shops",
      rule_id: "R35",
      detail: `The message names ${settings.shop}:${message_id}, but this object is ${input.object_name}; nothing is read or written.`,
    };
  }

  return {
    ok: true,
    shop: settings.shop,
    situation_id: message_id,
    settings,
  };
}

function refused_response(refusal: RefusedOrFaultWriteResult): Response {
  return Response.json(refusal, { status: 400 });
}

function typed_read_failure(detail: string): Response {
  return Response.json(
    { ok: false, reason: "cannot_read", detail },
    { status: 503 },
  );
}

/** R37: a read that cannot answer is a typed cannot-read, never a throw or an empty list. */
function answer_a_read(build_body: () => Record<string, unknown>): Response {
  try {
    return Response.json(build_body());
  } catch (error) {
    return typed_read_failure(
      `The store could not answer: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

/**
 * One situation’s store: versions, waits, pending rows, its person and state.
 * It is also the outer write object: writers call accept_situation_write here.
 */
export class SituationStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: RegistrarStoreBindings,
    /**
     * How the object reads the private door settings. The class passes the
     * real header reader in production; a test may pass a reader with a fault.
     */
    private readonly read_the_settings: (
      request: Request,
    ) => ThePrivateDoorSettingsOutcome = read_the_private_door_settings_from_the_request_header,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const executor = store_executor_from_durable_object_storage(
      this.state.storage,
    );
    const wake = check_the_situation_store_tables_on_wake(executor);
    if (!wake.ok) {
      return typed_read_failure(wake.detail);
    }

    const object_name = this.state.id.name ?? "";
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/read_who_am_i") {
      return Response.json({ object_name });
    }

    let situation_id = url.searchParams.get("situation_id") ?? "";
    let body: Record<string, unknown> = {};
    if (request.method === "POST") {
      try {
        const parsed: unknown = await request.json();
        body =
          parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {};
      } catch {
        return refused_response({
          ok: false,
          outcome: "refused",
          reason_kind: "shape_wrong",
          rule_id: "R36",
          detail: "The request body is not JSON; the route refuses instead of failing with a server error.",
        });
      }
      if (typeof body.situation_id === "string" && situation_id.length === 0) {
        situation_id = body.situation_id;
      }
    }

    const checked = check_the_object_name_and_the_private_door_settings({
      object_name,
      request,
      situation_id_in_the_message: situation_id,
      read_the_settings: this.read_the_settings,
    });
    if (!checked.ok) {
      return refused_response(checked);
    }

    const belongs = ensure_the_situation_store_belongs_to(executor, {
      shop: checked.shop,
      situation_id: checked.situation_id,
    });
    if (!belongs.ok) {
      return refused_response(belongs);
    }

    const door = create_the_situation_store_door(executor);

    if (request.method === "POST" && url.pathname === "/accept_write") {
      const person_file_door = this.person_file_door(checked.shop);
      const register_door = this.register_door(checked.shop);
      const outer_chain_steps: OuterChainStepName[] = [];
      const result: AcceptSituationWriteResult = await accept_situation_write(
        body.raw_write,
        {
          tip_store: door,
          situation_store: door,
          person_file: person_file_door,
          register: register_door,
          hearer_doors: create_in_memory_hearer_door_registry(),
          delivery_retry_alarm: create_in_memory_delivery_retry_alarm_door(),
          review: create_product_review_recorder({
            stage: "local",
            level_b_recording: true,
          }),
          when: typeof body.when === "string" ? body.when : undefined,
          record_outer_chain_step: (step) => outer_chain_steps.push(step),
        },
      );
      const version_number =
        result.ok && "version_number" in result
          ? result.version_number
          : undefined;
      return Response.json({
        result,
        outer_chain_steps,
        pending_acting_hearers_after_write:
          version_number === undefined
            ? []
            : door.list_pending_acting_hearers_for_version(
                checked.situation_id,
                version_number,
              ),
        pending_freshness_hearers_after_write:
          version_number === undefined
            ? []
            : door.list_pending_freshness_hearers_for_version(
                checked.situation_id,
                version_number,
              ),
        tip_newest_version: (() => {
          const tip = door.read_tip_snapshot_for_situation(checked.situation_id);
          return tip.ok ? tip.tip.newest_version : null;
        })(),
      });
    }

    if (request.method === "POST" && url.pathname === "/drain_pending") {
      const drain = await run_deliver_pending_notices({
        situation_id: checked.situation_id,
        situation_store: door,
        hearer_doors: create_in_memory_hearer_door_registry(),
        delivery_retry_alarm: create_in_memory_delivery_retry_alarm_door(),
        person_file: this.person_file_door(checked.shop),
        register: this.register_door(checked.shop),
      });
      return Response.json({ drain });
    }

    if (request.method === "GET" && url.pathname === "/read_tip") {
      return answer_a_read(() => {
        const tip = door.read_tip_snapshot_for_situation(checked.situation_id);
        if (!tip.ok) {
          throw new Error(tip.detail ?? "The Situation store could not answer its tip.");
        }
        return {
          tip: {
            newest_version: tip.tip.newest_version,
            where_the_work_stands: tip.tip.where_the_work_stands ?? null,
            belongs_to_person_id: tip.tip.belongs_to_person_id ?? "",
          },
        };
      });
    }

    if (request.method === "GET" && url.pathname === "/read_open_waits") {
      return answer_a_read(() => ({
        waits: door.list_open_wait_rows(checked.situation_id),
      }));
    }

    if (request.method === "GET" && url.pathname === "/read_version") {
      return answer_a_read(() => {
        const version_number = Number(url.searchParams.get("version_number"));
        const row = door.read_version_row(checked.situation_id, version_number);
        if (row === undefined) {
          throw new Error(
            `Situation ${checked.situation_id} holds no version ${version_number}.`,
          );
        }
        return { version: row };
      });
    }

    if (request.method === "GET" && url.pathname === "/read_full_history") {
      return answer_a_read(() => ({
        versions: door.list_version_rows(checked.situation_id),
      }));
    }

    if (
      request.method === "GET" &&
      url.pathname === "/read_current_understanding"
    ) {
      return answer_a_read(() => ({
        current_understanding: door.read_current_understanding(
          checked.situation_id,
        ),
      }));
    }

    return new Response(
      "Situation store routes: /accept_write, /drain_pending, /read_tip, /read_open_waits, /read_version, /read_full_history, /read_current_understanding.",
      { status: 404 },
    );
  }

  private person_file_door(shop: string): PersonFileDoor {
    return create_person_file_door_calling_a_durable_object({
      person_file_object_for: (person_id) => {
        const created = create_person_file_store_object({ shop, person_id });
        if (!created.ok) {
          throw new Error(String(created.detail ?? created.reason_kind));
        }
        const id = this.env.PERSON_FILE_STORE!.idFromName(
          created.value.object_name,
        );
        return this.env.PERSON_FILE_STORE!.get(id);
      },
    });
  }

  private register_door(shop: string): BusinessRegisterDoor {
    return create_business_register_door_calling_a_durable_object({
      register_object: () => {
        const created = create_business_register_store_object({ shop });
        if (!created.ok) {
          throw new Error(String(created.detail ?? created.reason_kind));
        }
        const id = this.env.BUSINESS_REGISTER_STORE!.idFromName(
          created.value.object_name,
        );
        return this.env.BUSINESS_REGISTER_STORE!.get(id);
      },
    });
  }
}

/** One person’s file: their record and copies of their own situations. */
export class PersonFileStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: RegistrarStoreBindings,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const executor = store_executor_from_durable_object_storage(
      this.state.storage,
    );
    const wake = check_the_person_file_store_tables_on_wake(executor);
    if (!wake.ok) {
      return typed_read_failure(wake.detail);
    }
    const object_name = this.state.id.name ?? "";
    const split = split_a_store_object_name(object_name);
    if (!("ok" in split) || split.ok !== true) {
      return refused_response(split as RefusedOrFaultWriteResult);
    }
    const person_id = split.rest.startsWith("person:")
      ? split.rest.slice("person:".length)
      : "";
    if (person_id.length === 0) {
      return refused_response({
        ok: false,
        outcome: "refused",
        reason_kind: "id_shape_wrong",
        rule_id: "R30",
        detail: `The Person file object name ${object_name} is not <shop>:person:<person_id>; only the create door makes that name.`,
      });
    }
    const belongs = ensure_the_person_file_store_belongs_to(executor, {
      shop: split.shop,
      person_id,
    });
    if (!belongs.ok) {
      return refused_response(belongs);
    }

    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/write_taken_in_situation_version") {
      const body = (await request.json()) as Record<string, unknown>;
      const outcome = write_one_situation_version_into_the_person_file(executor, {
        person_id,
        situation_id: String(body.situation_id ?? ""),
        version_number: Number(body.version_number ?? 0),
        kind_of_last_change: String(body.kind_of_last_change ?? ""),
        status: String(body.status ?? ""),
        last_movement_time: String(body.last_movement_time ?? ""),
        numbers: Array.isArray(body.numbers) ? (body.numbers as never) : [],
        waits: Array.isArray(body.waits) ? (body.waits as string[]) : [],
        questions_asked_of_this_person: Array.isArray(
          body.questions_asked_of_this_person,
        )
          ? (body.questions_asked_of_this_person as string[])
          : [],
        current_understanding: String(body.current_understanding ?? ""),
        closed_or_open: body.closed_or_open === "closed" ? "closed" : "open",
      });
      return Response.json(outcome, { status: outcome.ok ? 200 : 503 });
    }
    if (request.method === "GET" && url.pathname === "/read_person_file_hold") {
      return answer_a_read(() => {
        const situation_id = url.searchParams.get("situation_id") ?? "";
        const held = executor.read_one<{ version_held: number }>(
          "SELECT version_held FROM per_situation WHERE situation_id = ?",
          situation_id,
        );
        return { version_held: held?.version_held ?? null };
      });
    }
    return new Response(
      "Person file routes: /write_taken_in_situation_version, /read_person_file_hold.",
      { status: 404 },
    );
  }
}

/** One address: which person owns it, first bind wins. */
export class AddressEntryStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: RegistrarStoreBindings,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const executor = store_executor_from_durable_object_storage(
      this.state.storage,
    );
    const wake = check_the_address_entry_store_tables_on_wake(executor);
    if (!wake.ok) {
      return typed_read_failure(wake.detail);
    }
    const object_name = this.state.id.name ?? "";
    const split = split_a_store_object_name(object_name);
    if (!("ok" in split) || split.ok !== true) {
      return refused_response(split as RefusedOrFaultWriteResult);
    }
    const address = split.rest.startsWith("address:")
      ? split.rest.slice("address:".length)
      : "";
    if (address.length === 0) {
      return refused_response({
        ok: false,
        outcome: "refused",
        reason_kind: "id_shape_wrong",
        rule_id: "R30",
        detail: `The Address entry object name ${object_name} is not <shop>:address:<address>; only the create door makes that name.`,
      });
    }
    const belongs = ensure_the_address_entry_store_belongs_to(executor, {
      shop: split.shop,
      address,
    });
    if (!belongs.ok) {
      return refused_response(belongs);
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/look_up_person") {
      const looked = look_up_the_person_for_an_address(executor);
      return Response.json(
        looked.ok
          ? { ok: true, person_id: looked.value }
          : { ok: false, reason: "cannot_read", detail: looked.detail },
        { status: looked.ok ? 200 : 503 },
      );
    }
    if (request.method === "POST" && url.pathname === "/bind_address_to_person") {
      const body = (await request.json()) as Record<string, unknown>;
      const bound = bind_an_address_to_a_person(executor, {
        person_id: String(body.person_id ?? ""),
        since_when: String(body.since_when ?? ""),
      });
      return Response.json(bound, { status: bound.ok ? 200 : 503 });
    }
    return new Response(
      "Address entry routes: /look_up_person, /bind_address_to_person.",
      { status: 404 },
    );
  }
}

/** One business’s register: created rows, number rows and link rows. */
export class BusinessRegisterStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: RegistrarStoreBindings,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const executor = store_executor_from_durable_object_storage(
      this.state.storage,
    );
    const wake = check_the_business_register_store_tables_on_wake(executor);
    if (!wake.ok) {
      return typed_read_failure(wake.detail);
    }
    const object_name = this.state.id.name ?? "";
    const split = split_a_store_object_name(object_name);
    if (!("ok" in split) || split.ok !== true) {
      return refused_response(split as RefusedOrFaultWriteResult);
    }
    if (split.rest !== "register") {
      return refused_response({
        ok: false,
        outcome: "refused",
        reason_kind: "id_shape_wrong",
        rule_id: "R30",
        detail: `The Business register object name ${object_name} is not <shop>:register; only the create door makes that name.`,
      });
    }
    const belongs = ensure_the_business_register_store_belongs_to(executor, {
      shop: split.shop,
    });
    if (!belongs.ok) {
      return refused_response(belongs);
    }

    const url = new URL(request.url);
    if (
      request.method === "POST" &&
      url.pathname === "/list_situation_under_number"
    ) {
      const body = (await request.json()) as Record<string, unknown>;
      const listed = write_a_number_row_for_this_situation(executor, {
        number_kind: body.number_kind === "incident" ? "incident" : "order",
        number: String(body.number ?? ""),
        situation_id: String(body.situation_id ?? ""),
        source:
          body.source === "business_system" ||
          body.source === "person_confirmed"
            ? body.source
            : "typed_only",
        raised_by: String(body.raised_by ?? ""),
        raised_at: String(body.raised_at ?? ""),
      });
      return Response.json(listed);
    }
    if (request.method === "GET" && url.pathname === "/read_situations_under_number") {
      return answer_a_read(() => {
        const number_kind =
          url.searchParams.get("number_kind") === "incident" ? "incident" : "order";
        const number = url.searchParams.get("number") ?? "";
        const rows = executor.read_all<{ situation_id: string }>(
          "SELECT situation_id FROM number_rows WHERE number_kind = ? AND number = ? ORDER BY situation_id",
          number_kind,
          number,
        );
        return { situation_ids: rows.map((row) => row.situation_id) };
      });
    }
    return new Response(
      "Business register routes: /list_situation_under_number, /read_situations_under_number.",
      { status: 404 },
    );
  }
}

export type SituationWriteHttpBody = {
  raw_write: unknown;
  when?: string;
};

export type SituationWriteHttpResponse = {
  result: AcceptSituationWriteResult;
  outer_chain_steps: OuterChainStepName[];
  pending_acting_hearers_after_write: string[];
  pending_freshness_hearers_after_write: string[];
  delivery_retry_alarm_armed: boolean;
  tip_newest_version: number | null;
  person_file_version_held: number | undefined;
};

/**
 * The old single-class object kept for the shared packaging files.
 * It is replaced by the four classes above.
 */
export class SituationDurableObject {
  private doors: WatchedConsumerSituationDoors;

  constructor(_state: DurableObjectState, _env: unknown) {
    this.doors = wire_situation_doors_as_named_doubles_for_watched_consumer();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname.endsWith("/accept_write")) {
      return this.handle_accept_write(request);
    }

    if (request.method === "POST" && url.pathname.endsWith("/drain_pending")) {
      return this.handle_drain_pending(request);
    }

    if (request.method === "GET" && url.pathname.endsWith("/read_tip")) {
      return this.handle_read_tip(url);
    }

    if (
      request.method === "GET" &&
      url.pathname.endsWith("/read_person_file_hold")
    ) {
      return this.handle_read_person_file_hold(url);
    }

    return new Response(
      "Situation Durable Object route not found. Use /accept_write, /drain_pending, /read_tip, or /read_person_file_hold.",
      { status: 404 },
    );
  }

  private async handle_accept_write(request: Request): Promise<Response> {
    const raw_body: unknown = await request.json();
    const body = raw_body as SituationWriteHttpBody;
    const outer_chain_steps: OuterChainStepName[] = [];
    const result = await accept_situation_write(body.raw_write, {
      tip_store: this.doors.situation_store_double,
      situation_store: this.doors.situation_store_double,
      person_file: this.doors.person_file_double,
      register: this.doors.register_double,
      hearer_doors: this.doors.hearer_doors_double,
      delivery_retry_alarm: this.doors.delivery_retry_alarm_double,
      review: this.doors.review,
      when: body.when,
      record_outer_chain_step: (step) => outer_chain_steps.push(step),
    });

    const situation_id =
      typeof body.raw_write === "object" &&
      body.raw_write !== null &&
      "situation_id" in body.raw_write
        ? String((body.raw_write as { situation_id: unknown }).situation_id)
        : "";

    const version_number =
      result.ok && "version_number" in result && typeof result.version_number === "number"
        ? result.version_number
        : undefined;

    const pending_acting =
      version_number !== undefined && situation_id
        ? this.doors.situation_store_double.list_pending_acting_hearers_for_version(
            situation_id,
            version_number,
          )
        : [];
    const pending_freshness =
      version_number !== undefined && situation_id
        ? this.doors.situation_store_double.list_pending_freshness_hearers_for_version(
            situation_id,
            version_number,
          )
        : [];

    const tip =
      situation_id.length > 0
        ? this.doors.situation_store_double.read_tip_snapshot_for_situation(situation_id)
        : null;

    const held_answer =
      situation_id && tip && tip.ok && tip.tip.belongs_to_person_id
        ? await this.doors.person_file_double.version_held_for_situation(
            tip.tip.belongs_to_person_id,
            situation_id,
          )
        : undefined;
    const person_file_version_held =
      typeof held_answer === "object" && held_answer !== null
        ? undefined
        : held_answer;

    const response_body: SituationWriteHttpResponse = {
      result,
      outer_chain_steps,
      pending_acting_hearers_after_write: pending_acting,
      pending_freshness_hearers_after_write: pending_freshness,
      delivery_retry_alarm_armed:
        this.doors.delivery_retry_alarm_double.delivery_retry_wake_is_armed(),
      tip_newest_version: tip && tip.ok ? tip.tip.newest_version : null,
      person_file_version_held,
    };
    return Response.json(response_body);
  }

  private async handle_drain_pending(request: Request): Promise<Response> {
    const raw_body: unknown = await request.json();
    const body = raw_body as { situation_id?: string };
    const situation_id = String(body.situation_id ?? "");
    if (!situation_id) {
      return new Response(
        "Drain pending needs situation_id so leftover notices can finish.",
        { status: 400 },
      );
    }
    const drain = await run_deliver_pending_notices({
      situation_id,
      situation_store: this.doors.situation_store_double,
      person_file: this.doors.person_file_double,
      register: this.doors.register_double,
      hearer_doors: this.doors.hearer_doors_double,
      delivery_retry_alarm: this.doors.delivery_retry_alarm_double,
      review: this.doors.review,
    });
    const undelivered =
      this.doors.situation_store_double.list_undelivered_pending_notice_rows(
        situation_id,
      );
    const freshness_hearers = new Set([HEARER_PERSON_FILE, HEARER_REGISTER]);
    return Response.json({
      drain,
      delivery_retry_alarm_armed:
        this.doors.delivery_retry_alarm_double.delivery_retry_wake_is_armed(),
      undelivered_pending_count: undelivered.length,
      leftover_acting_hearers: [
        ...new Set(
          undelivered
            .filter((row) => !freshness_hearers.has(row.hearer))
            .map((row) => row.hearer),
        ),
      ],
      leftover_freshness_hearers: [
        ...new Set(
          undelivered
            .filter((row) => freshness_hearers.has(row.hearer))
            .map((row) => row.hearer),
        ),
      ],
      note: "Drain shows pending hearer leftovers and retry arming — packaging doubles only; no customer outbound mail.",
    });
  }

  private handle_read_tip(url: URL): Response {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (!situation_id) {
      return new Response("Read tip needs situation_id.", { status: 400 });
    }
    const tip =
      this.doors.situation_store_double.read_tip_snapshot_for_situation(
        situation_id,
      );
    return Response.json({ tip });
  }

  private async handle_read_person_file_hold(url: URL): Promise<Response> {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    const person_id = url.searchParams.get("person_id") ?? "";
    if (!situation_id || !person_id) {
      return new Response(
        "Read person-file hold needs situation_id and person_id.",
        { status: 400 },
      );
    }
    const version_held =
      await this.doors.person_file_double.version_held_for_situation(
        person_id,
        situation_id,
      );
    if (typeof version_held === "object" && version_held !== null) {
      return typed_read_failure(version_held.detail);
    }
    return Response.json({
      person_id,
      situation_id,
      version_held,
      note: "person_file_double — Spec-shaped packaging double, not a finished person-file Durable Object",
    });
  }
}
