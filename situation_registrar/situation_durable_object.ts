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
  type CheckPartsSavedTogetherReads,
  type OuterChainStepName,
} from "./accept_situation_write";
import {
  create_business_register_store_object,
  create_person_file_store_object,
  create_refused_write_result,
  split_a_store_object_name,
  the_registrar_clock_reading_the_platform,
  type RefusedOrFaultWriteResult,
  type StoreSqlExecutor,
} from "./shapes/shapes_door";
import {
  check_the_situation_store_tables_on_wake,
  create_the_situation_store_door,
  ensure_the_situation_store_belongs_to,
  look_at_another_situation,
  type TheSituationStoreDoor,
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
  count_open_problems,
  ensure_the_business_register_store_belongs_to,
  make_a_link_row,
  mark_the_number_row_wrong,
  read_the_created_rows,
  read_the_number_lookup_with_marks,
  remove_a_link_row,
  write_a_created_row_into_the_register,
  write_a_number_row_for_this_situation,
} from "./business_register_store/business_register_store_sqlite";
import {
  read_the_private_door_settings,
  read_the_private_door_settings_from_the_request_header,
  set_the_private_door_settings_header_on,
  type ThePrivateDoorSettings,
  type ThePrivateDoorSettingsOutcome,
} from "./the_private_doors_settings";
import {
  read_stop_switch_settings_from_request,
  read_stop_switches,
  throw_stop_switch,
} from "./stop_switches/the_two_stop_switches";
import type { ProductEvidencePoint } from "./review_evidence/product_review_recorder";
import {
  arm_retry_alarm,
  create_the_objects_own_alarm_door,
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  run_deliver_pending_notices,
  wire_situation_doors_for_running_consumer,
  type BusinessRegisterDoor,
  type BusinessRegisterObjectStub,
  type DeliveryRetryAlarmDoor,
  type HearerServiceBinding,
  type PersonFileObjectStub,
  type RunningConsumerSituationDoors,
  type WriteCreatedRowIntoRegister,
  type WriteLinkRowsIntoRegister,
} from "./packaging/wire_situation_doors_for_running_consumer";

export type RegistrarStoreBindings = {
  SITUATION_STORE?: DurableObjectNamespace;
  PERSON_FILE_STORE?: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE?: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE?: DurableObjectNamespace;
  /**
   * The Worker’s vars. A request carries its settings in the private door
   * header; an alarm wake has no request and no header, so the running
   * Worker’s vars are the settings source for its outgoing calls.
   */
  TEND_SHOP?: string;
  TEND_AUTHOR?: string;
  TEND_STAGE?: string;
  /**
   * The hearer stand-in program for memory and knowledge, when this Worker
   * binds it (piece 6.3). Without it the local hearer door answers.
   */
  HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN?: HearerServiceBinding;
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

/**
 * The object’s own alarm slot as the delivery-retry alarm door (R73): the
 * platform’s getAlarm/setAlarm/deleteAlarm, never a Set in memory. The door
 * keeps times as the saved rows do (ISO text); the platform keeps them as
 * milliseconds.
 */
function the_objects_own_alarm_door_from(
  storage: DurableObjectStorage,
): DeliveryRetryAlarmDoor {
  // A Durable Object’s storage keeps the alarm. A storage double that models
  // no alarm slot holds none: setting or clearing is a no-op there rather
  // than a crash, and no Set stands in for the alarm.
  const has_the_alarm_slot =
    typeof storage.setAlarm === "function" &&
    typeof storage.getAlarm === "function" &&
    typeof storage.deleteAlarm === "function";
  return create_the_objects_own_alarm_door({
    set_alarm: (at) => {
      if (has_the_alarm_slot) void storage.setAlarm(Date.parse(at));
    },
    read_alarm: () => {
      // The platform’s getAlarm answers a promise; this door is synchronous.
      // Only a synchronous answer (a test double’s storage) can be read here.
      // The object’s own path never asks whether the alarm is armed: the
      // schedule either sets it or clears it.
      if (!has_the_alarm_slot) return undefined;
      const at = storage.getAlarm() as unknown as number | null;
      return typeof at === "number" ? new Date(at).toISOString() : undefined;
    },
    delete_alarm: () => {
      if (has_the_alarm_slot) void storage.deleteAlarm();
    },
  });
}

/** The Person file object of one person in this shop, from the env binding. */
function person_file_object_from_env(
  env: RegistrarStoreBindings,
  shop: string,
  person_id: string,
): PersonFileObjectStub {
  const created = create_person_file_store_object({ shop, person_id });
  if (!created.ok) {
    throw new Error(String(created.detail ?? created.reason_kind));
  }
  const namespace = env.PERSON_FILE_STORE;
  if (namespace === undefined) {
    throw new Error(
      "The PERSON_FILE_STORE binding is missing; the person file cannot be reached.",
    );
  }
  return namespace.get(namespace.idFromName(created.value.object_name));
}

/** The one Business register object of this shop, from the env binding. */
function register_object_from_env(
  env: RegistrarStoreBindings,
  shop: string,
): BusinessRegisterObjectStub {
  const created = create_business_register_store_object({ shop });
  if (!created.ok) {
    throw new Error(String(created.detail ?? created.reason_kind));
  }
  const namespace = env.BUSINESS_REGISTER_STORE;
  if (namespace === undefined) {
    throw new Error(
      "The BUSINESS_REGISTER_STORE binding is missing; the register cannot be reached.",
    );
  }
  return namespace.get(namespace.idFromName(created.value.object_name));
}

/** The shop this object belongs to, read from its own name `<shop>:<id>`. */
function shop_part_of_own_object_name(object_name: string): string {
  const split = split_a_store_object_name(object_name);
  return "ok" in split && split.ok === true ? split.shop : "";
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
  const id_problem = situation_id_shape_problem(message_id);
  if (id_problem !== null) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "id_shape_wrong",
      rule_id: "R35",
      detail: id_problem,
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

/**
 * R35: a situation id in the message is one token: a plain id with no colon,
 * or an opened-for id `of:<asking situation>:<request id>` (R19), whose parts
 * are each one bare token. Anything else is id_shape_wrong.
 */
function situation_id_shape_problem(message_id: string): string | null {
  if (message_id.length === 0 || message_id.trim() !== message_id) {
    return `The message id ${message_id} is empty or has surrounding space; the object reaches <shop>:<id> from the settings and the bare id.`;
  }
  if (!message_id.includes(":")) {
    return null;
  }
  const parts = message_id.split(":");
  if (parts.length === 3 && parts[0] === "of" && parts[1]!.length > 0 && parts[2]!.length > 0) {
    return null;
  }
  return `The message id ${message_id} is not one token; it is a plain id with no colon, or an opened-for id of:<asking situation>:<request id>.`;
}

/**
 * The register door’s created-row writer, over the real register object door:
 * the owed created row is written through /write_created_row.
 */
function created_row_writer_for(register: BusinessRegisterDoor): WriteCreatedRowIntoRegister {
  return async (row) => {
    const written = await register.write_a_created_row(row);
    return written.ok
      ? { ok: true, already_written: written.already_written }
      : { ok: false, reason: "register_write_failed" };
  };
}

/** The register door’s link-row writer, over the real register object door. */
function link_row_writer_for(register: BusinessRegisterDoor): WriteLinkRowsIntoRegister {
  return async (row) => {
    const written = await register.write_a_link_row(row);
    return written.ok
      ? { ok: true, already_written: written.already_written }
      : { ok: false, reason: "register_write_failed" };
  };
}

/** The asking situation ids an opened-for raw write names, read before the body is trusted. */
function opened_for_asking_ids_in_the_raw_write(raw: unknown): string[] {  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return [];
  }
  const partners = (raw as Record<string, unknown>).partners;
  if (partners === null || typeof partners !== "object" || Array.isArray(partners)) {
    return [];
  }
  const asking = (partners as Record<string, unknown>).opened_for_situation_id;
  return typeof asking === "string" && asking.length > 0 ? [asking] : [];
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
    /**
     * The settings reader. The class passes the real header reader in
     * production; a test may pass a reader with a fault.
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
    // Normalize one or more leading slashes so a route reaches its handler.
    url.pathname = `/${url.pathname.replace(/^\/+/, "")}`;

    if (request.method === "GET" && url.pathname === "/read_who_am_i") {
      return Response.json({ object_name });
    }

    let situation_id = url.searchParams.get("situation_id") ?? "";
    let body: Record<string, unknown> = {};
    let accept_write_body_is_bad = false;
    if (request.method === "POST" && url.pathname === "/accept_write") {
      try {
        const parsed: unknown = await request.json();
        if (
          parsed !== null &&
          typeof parsed === "object" &&
          !Array.isArray(parsed)
        ) {
          body = parsed as Record<string, unknown>;
        } else {
          accept_write_body_is_bad = true;
        }
      } catch {
        accept_write_body_is_bad = true;
      }
      if (typeof body.situation_id === "string" && situation_id.length === 0) {
        situation_id = body.situation_id;
      }
    } else if (request.method === "POST") {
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

    if (accept_write_body_is_bad) {
      // R36: a broken JSON, null or non-object body is a normal refusal
      // envelope with its rule id, never an HTTP 500, and nothing is read or
      // saved.
      return Response.json({
        result: create_refused_write_result(
          "shape_wrong",
          "R36",
          "The request body is not JSON or is null.",
        ),
        outer_chain_steps: [],
        pending_acting_hearers_after_write: [],
        pending_freshness_hearers_after_write: [],
        delivery_retry_alarm_armed: false,
        tip_newest_version: null,
      });
    }

    const belongs = ensure_the_situation_store_belongs_to(executor, {
      shop: checked.shop,
      situation_id: checked.situation_id,
    });
    if (!belongs.ok) {
      return refused_response(belongs);
    }

    const door = create_the_situation_store_door(executor);
    // One wiring for this object’s neighbour doors: the person file and the
    // register are the real Durable Object classes, and the delivery-retry
    // alarm is this object’s own alarm (R73). Level A points are appended
    // beside this situation in its own SQLite (R89).
    const neighbour_doors = this.running_consumer_doors(
      checked.shop,
      checked.settings,
      (point) => {
        door.append_product_evidence_point(
          point,
          the_registrar_clock_reading_the_platform.now(),
        );
      },
    );

    // R74: the registrar keeps its retry schedule in stored rows. A wake after
    // a restart finds the platform’s alarm gone, so the stored time is
    // re-armed exactly: a wake is not a try, so no clock is handed and no gap
    // is computed. Nothing is armed when no row remains (R75). R94: while
    // delivery is paused or its switch cannot be read, nothing is armed.
    // The write, drain and owed-arrival routes read the switches themselves.
    const is_a_write_route =
      request.method === "POST" && url.pathname === "/accept_write";
    const is_a_drain_route =
      request.method === "POST" && url.pathname === "/drain_pending";
    const is_an_owed_arrival_route =
      request.method === "POST" && url.pathname === "/store_an_owed_arrival";
    if (
      !is_a_write_route &&
      !is_a_drain_route &&
      !is_an_owed_arrival_route &&
      door.list_undelivered_pending_notice_rows(checked.situation_id).length >
        0
    ) {
      let switches:
        | {
            ok: true;
            stop_saving: boolean;
            pause_notice_delivery: boolean;
          }
        | { ok: false; reason: "cannot_read" };
      try {
        switches = await neighbour_doors.register.read_stop_switches();
      } catch {
        switches = { ok: false, reason: "cannot_read" };
      }
      if (switches.ok && switches.pause_notice_delivery !== true) {
        arm_retry_alarm({
          situation_id: checked.situation_id,
          undelivered_remain: true,
          delivery_retry_alarm: neighbour_doors.delivery_retry_alarm,
          situation_store: door,
        });
      }
    }

    if (request.method === "POST" && url.pathname === "/accept_write") {
      const outer_chain_steps: OuterChainStepName[] = [];
      // Delivery finds a per-person conversation manager door by asking for a
      // situation's present person afresh. This object answers for its own
      // situation directly and asks another situation's object for its own.
      const store_reaching_other_situations: TheSituationStoreDoor = {
        ...door,
        read_present_person_for_situation: (situation_id: string) =>
          this.read_present_person_of_a_situation({
            shop: checked.shop,
            situation_id,
            this_situation_id: checked.situation_id,
            this_door: door,
            settings: checked.settings,
          }),
      };
      const result: AcceptSituationWriteResult = await accept_situation_write(
        body.raw_write,
        {
          tip_store: door,
          situation_store: store_reaching_other_situations,
          person_file: neighbour_doors.person_file,
          register: neighbour_doors.register,
          register_created_row_writer: created_row_writer_for(
            neighbour_doors.register,
          ),
          register_link_row_writer: link_row_writer_for(
            neighbour_doors.register,
          ),
          hearer_doors: neighbour_doors.hearer_doors,
          delivery_retry_alarm: neighbour_doors.delivery_retry_alarm,
          review: neighbour_doors.review,
          author_from_settings: checked.settings.author,
          parts_reads: await this.parts_reads_for(
            checked.situation_id,
            door,
            body.raw_write,
            neighbour_doors.register,
          ),
          clock: the_registrar_clock_reading_the_platform,
          record_outer_chain_step: (step) => outer_chain_steps.push(step),        },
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
        delivery_retry_alarm_armed:
          neighbour_doors.delivery_retry_alarm.delivery_retry_wake_is_armed(),
        tip_newest_version: (() => {
          const tip = door.read_tip_snapshot_for_situation(checked.situation_id);
          return tip.ok ? tip.tip.newest_version : null;
        })(),
      });
    }

    if (request.method === "POST" && url.pathname === "/drain_pending") {
      const drain = await run_deliver_pending_notices({
        situation_id: checked.situation_id,
        // The H9 intake row asks the central situation's object for its
        // present person, so the drain gets the door that can reach it.
        situation_store: {
          ...door,
          read_present_person_for_situation: (situation_id: string) =>
            this.read_present_person_of_a_situation({
              shop: checked.shop,
              situation_id,
              this_situation_id: checked.situation_id,
              this_door: door,
              settings: checked.settings,
            }),
        },
        hearer_doors: neighbour_doors.hearer_doors,
        delivery_retry_alarm: neighbour_doors.delivery_retry_alarm,
        person_file: neighbour_doors.person_file,
        register: neighbour_doors.register,
        // R27: the object hands Tend’s one clock; R80: the random fraction is
        // passed in too, so the gap is never read from the platform inside
        // the schedule.
        clock: the_registrar_clock_reading_the_platform,
        random_fraction: () => Math.random(),
        review: neighbour_doors.review,
      });
      return Response.json({ drain });
    }

    if (request.method === "POST" && url.pathname === "/store_an_owed_arrival") {
      // R17: the destination's own table takes the arrival the sender owes it -
      // one pending row for its worker, naming the sender and the version it
      // owed. A repeat of the same sender, version and kind is a no-op. The
      // answer is ok only when the row is stored; the sender marks its row
      // delivered only on that answer. No send row is written here.
      const stored = door.store_an_owed_arrival({
        situation_id: String(body.situation_id ?? ""),
        from_situation_id: String(body.from_situation_id ?? ""),
        version_number: Number(body.version_number ?? 0),
        notice_kind:
          body.notice_kind === "return_arrival"
            ? "return_arrival"
            : "withdrawn_arrival",
      });
      // R17: "The destination's own alarm delivers it to its worker." The
      // alarm is this object's own (R73), armed through its only caller while
      // undelivered rows remain (R75); a repeat that stored nothing new
      // re-arms harmlessly. No try has run here, so the wake is for now.
      // R94: while delivery is paused (or its switch cannot be read), arm
      // nothing; the row is stored and waits.
      if (
        door.list_undelivered_pending_notice_rows(checked.situation_id).length >
        0
      ) {
        let switches:
          | {
              ok: true;
              stop_saving: boolean;
              pause_notice_delivery: boolean;
            }
          | { ok: false; reason: "cannot_read" };
        try {
          switches = await neighbour_doors.register.read_stop_switches();
        } catch {
          switches = { ok: false, reason: "cannot_read" };
        }
        if (switches.ok && switches.pause_notice_delivery !== true) {
          arm_retry_alarm({
            situation_id: checked.situation_id,
            undelivered_remain: true,
            delivery_retry_alarm: neighbour_doors.delivery_retry_alarm,
            situation_store: door,
            clock: the_registrar_clock_reading_the_platform,
          });
        }
      }
      return Response.json({
        ok: stored.ok,
        already_stored: stored.already_stored,
      });
    }

    if (
      request.method === "GET" &&
      url.pathname === "/read_product_evidence"
    ) {
      const answer = door.read_product_evidence_points();
      if (!answer.ok) {
        return typed_read_failure(answer.detail);
      }
      return Response.json({ ok: true, rows: answer.rows });
    }

    if (
      request.method === "GET" &&
      url.pathname === "/read_undelivered_notice_rows"
    ) {
      // R104: each undelivered notice row with its hearer, attempt count, last
      // try time, last failure reason and next try time; a typed cannot-read
      // when the store cannot answer, never an empty list as an error.
      const answer = door.read_undelivered_notice_rows(checked.situation_id);
      return answer.ok
        ? Response.json({ rows: answer.rows })
        : typed_read_failure(answer.detail);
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

    if (request.method === "GET" && url.pathname === "/read_present_person") {
      // R37: the situation's present person id, or empty. Delivery asks this
      // of the central situation's object at every attempt (H9).
      try {
        return Response.json({
          present_person_id: await door.read_present_person_for_situation(
            checked.situation_id,
          ),
        });
      } catch (error) {
        return typed_read_failure(
          `The store could not answer the present person: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    if (request.method === "GET" && url.pathname === "/read_the_stored_opened_for") {
      return answer_a_read(() => ({
        opened_for:
          door.read_the_stored_opened_for(checked.situation_id) ?? null,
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

    if (request.method === "GET" && url.pathname === "/look_at_another_situation") {
      // R13: only the situation worker asks.
      if (checked.settings.author !== "situation_worker") {
        return refused_response({
          ok: false,
          outcome: "refused",
          reason_kind: "look_not_allowed",
          rule_id: "R13",
          detail: `The look is asked by the situation worker only; ${checked.settings.author} may not ask it.`,
        });
      }
      const situation_to_look_at = url.searchParams.get("look_at") ?? "";
      // The other situation is another Durable Object of this shop, read
      // through its own object by the same routes (R13).
      const other_object =
        this.env.SITUATION_STORE === undefined
          ? undefined
          : this.env.SITUATION_STORE.get(
              this.env.SITUATION_STORE.idFromName(
                `${checked.shop}:${situation_to_look_at}`,
              ),
            );
      if (other_object === undefined) {
        return refused_response({
          ok: false,
          outcome: "refused",
          reason_kind: "look_not_allowed",
          rule_id: "R13",
          detail: `Situation ${situation_to_look_at} cannot be read, so its typed fields are not shown.`,
        });
      }
      // The object reads the settings only from the header, so each request
      // to the other object carries the same settings (R103).
      const with_the_settings = (path: string): Request => {
        const request = new Request(
          `https://situation/${path}?situation_id=${encodeURIComponent(situation_to_look_at)}`,
        );
        const headers = new Headers(request.headers);
        set_the_private_door_settings_header_on(headers, checked.settings);
        return new Request(request, { headers });
      };
      const other_tip_answer = await other_object.fetch(with_the_settings("read_tip"));
      const other_history_answer = await other_object.fetch(
        with_the_settings("read_full_history"),
      );
      const other_waits_answer = await other_object.fetch(
        with_the_settings("read_open_waits"),
      );
      const other_understanding_answer = await other_object.fetch(
        with_the_settings("read_current_understanding"),
      );
      if (
        !other_tip_answer.ok ||
        !other_history_answer.ok ||
        !other_waits_answer.ok ||
        !other_understanding_answer.ok
      ) {
        return refused_response({
          ok: false,
          outcome: "refused",
          reason_kind: "look_not_allowed",
          rule_id: "R13",
          detail: `Situation ${situation_to_look_at} cannot be read, so its typed fields are not shown.`,
        });
      }
      const other_tip = (await other_tip_answer.json()) as {
        tip: { belongs_to_person_id?: string; where_the_work_stands?: string | null };
      };
      const other_versions = (
        (await other_history_answer.json()) as {
          versions: { change_kind: string; numbers_first_recorded: { number_kind: "order" | "incident"; number: string }[] }[];
        }
      ).versions;
      const other_waits = ((await other_waits_answer.json()) as {
        waits: { wait_id: string }[];
      }).waits;
      const other_understanding = ((await other_understanding_answer.json()) as {
        current_understanding: string;
      }).current_understanding;
      const other_newest = other_versions[other_versions.length - 1];
      const register_door = neighbour_doors.register;
      const my_numbers = await register_door.read_a_situation_for_a_look({
        situation_id: checked.situation_id,
        numbers_tied_to_this_person_only: true,
      });
      const their_numbers = await register_door.read_a_situation_for_a_look({
        situation_id: situation_to_look_at,
        numbers_tied_to_this_person_only: false,
      });
      if (!my_numbers.ok || !their_numbers.ok) {
        return refused_response({
          ok: false,
          outcome: "fault",
          reason_kind: "store_unavailable",
          rule_id: "R37",
          detail: "The register could not answer the numbers and links for the look.",
        });
      }
      const looked = look_at_another_situation({
        asking: {
          situation_id: checked.situation_id,
          belongs_to_person_id: door.read_belongs_to_person_id(checked.situation_id),
          numbers_tied_to_this_person: my_numbers.numbers.map((row) => ({
            number_kind: row.number_kind,
            number: row.number,
          })),
          opened_for_situation_ids: my_numbers.link_partners
            .filter((link) => link.reason === "opened for" || link.reason === "opened for by")
            .map((link) => link.other_situation_id),
        },
        other: {
          situation_id: situation_to_look_at,
          belongs_to_person_id: other_tip.tip.belongs_to_person_id ?? "",
          numbers: their_numbers.numbers.map((row) => ({
            number_kind: row.number_kind,
            number: row.number,
          })),
          status: other_tip.tip.where_the_work_stands ?? "",
          change_kind: other_newest?.change_kind ?? "",
          waits: other_waits.map((wait) => wait.wait_id),
          current_understanding: other_understanding,
        },
      });
      if (!looked.ok) {
        return refused_response({
          ok: false,
          outcome: "refused",
          reason_kind: looked.reason_kind,
          rule_id: looked.rule_id,
          detail: looked.detail,
        });
      }
      return Response.json(looked);
    }

    return new Response(
      "Situation store routes: /accept_write, /drain_pending, /store_an_owed_arrival, /read_product_evidence, /read_tip, /read_open_waits, /read_version, /read_full_history, /read_current_understanding, /read_undelivered_notice_rows, /look_at_another_situation.",
      { status: 404 },
    );
  }

  /**
   * R73: this object’s own alarm. When it rings the object drains its pending
   * notices and re-arms. R74: a wake is not a try, so the stored next-try time
   * is re-armed exactly before the drain runs; the drain then arms the gap its
   * own tries set (R80).
   */
  async alarm(): Promise<void> {
    const executor = store_executor_from_durable_object_storage(
      this.state.storage,
    );
    const wake = check_the_situation_store_tables_on_wake(executor);
    if (!wake.ok) {
      return;
    }
    const split = split_a_store_object_name(this.state.id.name ?? "");
    if (!("ok" in split) || split.ok !== true) {
      return;
    }
    const situation_id = split.rest;
    const door = create_the_situation_store_door(executor);
    const neighbour_doors = this.running_consumer_doors(
      split.shop,
      this.settings_for_an_outgoing_call(split.shop),
      (point) => {
        door.append_product_evidence_point(
          point,
          the_registrar_clock_reading_the_platform.now(),
        );
      },
    );

    // R94: the delivery start reads the switches once and, while delivery is
    // paused or its switch cannot be read, delivers nothing and arms nothing.
    // A drain that runs after the pause is lifted arms again while rows remain.
    await run_deliver_pending_notices({
      situation_id,
      situation_store: door,
      hearer_doors: neighbour_doors.hearer_doors,
      delivery_retry_alarm: neighbour_doors.delivery_retry_alarm,
      person_file: neighbour_doors.person_file,
      register: neighbour_doors.register,
      clock: the_registrar_clock_reading_the_platform,
      random_fraction: () => Math.random(),
      review: neighbour_doors.review,
    });
  }

  /**
   * The running consumer’s neighbour doors for this shop: the person file and
   * the register are the real Durable Object classes, reached through this
   * object’s env bindings; the delivery-retry alarm is this object’s own alarm
   * (R73), and an owed arrival reaches its destination situation’s object
   * (R17).
   */
  private running_consumer_doors(
    shop: string,
    settings?: ThePrivateDoorSettings,
    append_level_a?: (point: ProductEvidencePoint) => void,
  ): RunningConsumerSituationDoors {
    return wire_situation_doors_for_running_consumer({
      shop,
      person_file_object_for: (person_id) =>
        person_file_object_from_env(this.env, shop, person_id),
      register_object: () => register_object_from_env(this.env, shop),
      situation_store_object_for: (situation_id) => {
        const namespace = this.env.SITUATION_STORE;
        return namespace === undefined
          ? undefined
          : namespace.get(namespace.idFromName(`${shop}:${situation_id}`));
      },
      ...(settings !== undefined ? { settings } : {}),
      configuration: this.env,
      ...(append_level_a !== undefined ? { append_level_a } : {}),
      hearer_stand_in_bindings: {
        HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN:
          this.env.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN,
      },
      delivery_retry_alarm: the_objects_own_alarm_door_from(this.state.storage),
    });
  }

  /**
   * The settings an outgoing call from this object carries when there is no
   * request to read them from (an alarm wake): the running Worker’s vars, as
   * the entry would use them when no binding props are supplied, with this
   * object’s own shop. A Worker without them cannot be let in, and the call
   * answers failed rather than guessing a shop.
   */
  private settings_for_an_outgoing_call(
    shop: string,
  ): ThePrivateDoorSettings | undefined {
    const read = read_the_private_door_settings({ vars: this.env });
    return read.ok ? { shop, author: read.settings.author } : undefined;
  }

  /**
   * The parts check’s reads, settled before the check runs: the open wait ids
   * from this situation’s own store, and the register listing read per asking
   * situation id (the opened-for field is read from the raw write, since the
   * parts check runs before the body is trusted).
   */
  private async parts_reads_for(
    situation_id: string,
    door: TheSituationStoreDoor,
    raw_write: unknown,
    register_door: BusinessRegisterDoor,
  ): Promise<CheckPartsSavedTogetherReads> {
    const asking_ids = opened_for_asking_ids_in_the_raw_write(raw_write);
    const listed = new Map<string, boolean>();
    for (const asking of asking_ids) {
      listed.set(
        asking,
        await this.situation_is_listed_in_the_register(register_door, asking),
      );
    }
    return {
      situation_is_listed_in_the_register: (asking) => listed.get(asking) ?? false,
      open_wait_ids_for_this_situation: () =>
        door.list_open_wait_ids_for_situation(situation_id),
      stored_opened_for: () =>
        door.read_the_stored_opened_for(situation_id),
    };
  }

  /**
   * Whether this shop’s register lists a situation in its created rows (R46).
   * The register door is asynchronous; this read settles before the check
   * answers. A register that cannot answer counts as not listing it, so the
   * opened-for write refuses rather than assuming the asking situation exists.
   */
  private async situation_is_listed_in_the_register(
    register_door: BusinessRegisterDoor,
    situation_id: string,
  ): Promise<boolean> {
    const answered =
      await register_door.situation_is_listed_in_the_created_rows(situation_id);
    return answered.ok && answered.listed;
  }

  /**
   * A situation’s present person, read afresh: this object’s own store answers
   * directly; another situation of this shop is asked through its own object
   * (R37, R97). Never the saved version’s person, and never stored.
   */
  private async read_present_person_of_a_situation(input: {
    shop: string;
    situation_id: string;
    this_situation_id: string;
    this_door: TheSituationStoreDoor;
    settings: Parameters<typeof set_the_private_door_settings_header_on>[1];
  }): Promise<string> {
    if (input.situation_id === input.this_situation_id) {
      return input.this_door.read_present_person_for_situation(input.situation_id);
    }
    if (this.env.SITUATION_STORE === undefined) {
      return "";
    }
    const other_object = this.env.SITUATION_STORE.get(
      this.env.SITUATION_STORE.idFromName(
        `${input.shop}:${input.situation_id}`,
      ),
    );
    const request = new Request(
      `https://situation/read_present_person?situation_id=${encodeURIComponent(input.situation_id)}`,
    );
    const headers = new Headers(request.headers);
    set_the_private_door_settings_header_on(headers, input.settings);
    const answer = await other_object.fetch(new Request(request, { headers }));
    if (!answer.ok) {
      return "";
    }
    const body = (await answer.json()) as { present_person_id?: unknown };
    return typeof body.present_person_id === "string"
      ? body.present_person_id
      : "";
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
    if (request.method === "GET" && url.pathname === "/read_stop_switches") {
      const answer = read_stop_switches(executor);
      return Response.json(answer, { status: answer.ok ? 200 : 503 });
    }
    if (request.method === "POST" && url.pathname === "/throw_stop_switch") {
      const settings_read = read_stop_switch_settings_from_request(request);
      if (!settings_read.ok) {
        return Response.json(settings_read, { status: 400 });
      }
      let body: Record<string, unknown>;
      try {
        const parsed: unknown = await request.json();
        if (
          parsed === null ||
          typeof parsed !== "object" ||
          Array.isArray(parsed)
        ) {
          return Response.json(
            {
              ok: false,
              outcome: "refused",
              reason_kind: "shape_wrong",
              rule_id: "R91",
              detail: "The throw_stop_switch body must be one JSON object.",
            },
            { status: 400 },
          );
        }
        body = parsed as Record<string, unknown>;
      } catch {
        return Response.json(
          {
            ok: false,
            outcome: "refused",
            reason_kind: "shape_wrong",
            rule_id: "R91",
            detail: "The throw_stop_switch body is not JSON.",
          },
          { status: 400 },
        );
      }
      try {
        const outcome = throw_stop_switch(
          executor,
          settings_read.settings,
          {
            switch_name: body.switch_name,
            scope: body.scope,
            turned_on: body.turned_on,
            thrown_at: the_registrar_clock_reading_the_platform.now(),
          },
        );
        return Response.json(outcome, { status: outcome.ok ? 200 : 400 });
      } catch (error) {
        return Response.json(
          {
            ok: false,
            outcome: "fault",
            reason_kind: "store_unavailable",
            rule_id: "R93",
            detail: `The Business register could not record the switch throw: ${
              error instanceof Error ? error.message : String(error)
            }`,
          },
          { status: 503 },
        );
      }
    }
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
        const rows = read_the_number_lookup_with_marks(executor, number_kind, number);
        if (!rows.ok) {
          throw new Error(rows.detail);
        }
        return {
          situation_ids: rows.value.map((row) => row.situation_id),
          marks: rows.value.map((row) => ({
            situation_id: row.situation_id,
            source: row.source,
            marked_wrong: row.marked_wrong,
          })),
        };
      });
    }
    if (request.method === "GET" && url.pathname === "/read_created_rows") {
      return answer_a_read(() => {
        const asked = url.searchParams.get("situation_id") ?? "";
        const rows = read_the_created_rows(executor);
        if (!rows.ok) {
          throw new Error(rows.detail);
        }
        return {
          listed:
            asked.length === 0
              ? rows.value.length > 0
              : rows.value.some(
                  (row: { created_kind: string; created_id: string }) =>
                    row.created_kind === "situation" && row.created_id === asked,
                ),
        };
      });
    }
    if (
      request.method === "POST" &&
      (url.pathname === "/write_created_row" ||
        url.pathname === "/write_link_row" ||
        url.pathname === "/remove_link_row")
    ) {
      const body = (await request.json()) as Record<string, unknown>;
      if (url.pathname === "/write_created_row") {
        write_a_created_row_into_the_register(executor, {
          created_kind: body.created_kind === "person" ? "person" : "situation",
          created_id: String(body.created_id ?? ""),
          created_time: String(body.created_time ?? ""),
          team: String(body.team ?? ""),
          unassigned_mark: body.unassigned_mark === true,
          opened_for_situation_id: String(body.opened_for_situation_id ?? ""),
          open: body.open === true,
        });
        return Response.json({ ok: true, already_written: false });
      }
      if (url.pathname === "/remove_link_row") {
        const removed = remove_a_link_row(executor, {
          first_situation_id: String(body.first_situation_id ?? ""),
          second_situation_id: String(body.second_situation_id ?? ""),
          reason: String(body.reason ?? ""),
          removed_by: String(body.removed_by ?? ""),
          removed_at: String(body.removed_at ?? ""),
          removal_reason: String(body.removal_reason ?? ""),
        });
        return Response.json(removed);
      }
      const made = make_a_link_row(executor, {
        first_situation_id: String(body.first_situation_id ?? ""),
        second_situation_id: String(body.second_situation_id ?? ""),
        reason: String(body.reason ?? ""),
        signal: String(body.signal ?? ""),
        made_by: String(body.made_by ?? ""),
        made_at: String(body.made_at ?? ""),
      });
      return Response.json(
        made.ok
          ? { ok: true, already_written: made.already_written }
          : { ok: false, already_written: false },
      );
    }
    if (request.method === "POST" && url.pathname === "/mark_number_row_wrong") {
      const body = (await request.json()) as Record<string, unknown>;
      const marked = mark_the_number_row_wrong(executor, {
        number_kind: body.number_kind === "incident" ? "incident" : "order",
        number: String(body.number ?? ""),
        situation_id: String(body.situation_id ?? ""),
        marked_by: String(body.marked_by ?? ""),
        marked_at: String(body.marked_at ?? ""),
      });
      return Response.json(marked);
    }
    if (request.method === "GET" && url.pathname === "/read_a_situation_for_a_look") {
      return answer_a_read(() => {
        const situation_id = url.searchParams.get("situation_id") ?? "";
        const tied_only =
          url.searchParams.get("numbers_tied_to_this_person_only") === "true";
        const numbers = executor
          .read_all<{ number_kind: "order" | "incident"; number: string; source: string }>(
            `SELECT number_kind, number, source FROM number_rows
              WHERE situation_id = ? ORDER BY number_kind, number`,
            situation_id,
          )
          .filter(
            (row) =>
              !tied_only ||
              row.source === "business_system" ||
              row.source === "person_confirmed",
          );
        const link_partners = executor
          .read_all<{ other_situation_id: string; reason: string }>(
            `SELECT CASE WHEN first_situation_id = ? THEN second_situation_id
                         ELSE first_situation_id END AS other_situation_id, reason
               FROM link_rows
              WHERE (first_situation_id = ? OR second_situation_id = ?)
                AND removed_by = ''`,
            situation_id,
            situation_id,
            situation_id,
          );
        return {
          ok: true,
          belongs_to_person_id: "",
          numbers,
          link_partners,
        };
      });
    }
    if (request.method === "GET" && url.pathname === "/count_open_problems") {
      return answer_a_read(() => {
        const count = count_open_problems(executor);
        if (!count.ok) {
          throw new Error(count.detail);
        }
        return { ok: true, open_problems: count.value };
      });
    }
    return new Response(
      "Business register routes: /list_situation_under_number, /read_situations_under_number, /read_created_rows, /mark_number_row_wrong, /count_open_problems, /throw_stop_switch, /read_stop_switches.",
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
 * It is replaced by the four classes above, but it is neither deleted nor
 * renamed. Its routes and its behaviour stay as they were: it takes the id
 * from the address and does not check its own name against it, which is the
 * old-object fault the gate rows use. Its neighbour doors are the real ones:
 * its own SQLite situation store from its state, the person file and the
 * register from the env bindings, the named stand-ins for the hearers and the
 * delivery-retry alarm until piece 6.3, and the review recorder.
 */
export class SituationDurableObject {
  private readonly situation_store: TheSituationStoreDoor;
  private readonly doors: RunningConsumerSituationDoors;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: RegistrarStoreBindings,
  ) {
    this.situation_store = create_the_situation_store_door(
      store_executor_from_durable_object_storage(this.state.storage),
    );
    const shop = shop_part_of_own_object_name(this.state.id.name ?? "");
    this.doors = wire_situation_doors_for_running_consumer({
      shop,
      person_file_object_for: (person_id) =>
        person_file_object_from_env(this.env, shop, person_id),
      register_object: () => register_object_from_env(this.env, shop),
      configuration: this.env,
      hearer_stand_in_bindings: {
        HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN:
          this.env.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN,
      },
      delivery_retry_alarm: the_objects_own_alarm_door_from(this.state.storage),
    });
  }

  async fetch(request: Request): Promise<Response> {
    const wake = check_the_situation_store_tables_on_wake(
      store_executor_from_durable_object_storage(this.state.storage),
    );
    if (!wake.ok) {
      return typed_read_failure(wake.detail);
    }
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
    let raw_body: unknown;
    try {
      raw_body = await request.json();
    } catch {
      raw_body = null;
    }
    if (
      raw_body === null ||
      typeof raw_body !== "object" ||
      Array.isArray(raw_body)
    ) {
      // R36: a broken or null body is a normal refusal envelope, never HTTP 500.
      return Response.json({
        result: create_refused_write_result(
          "shape_wrong",
          "R36",
          "The request body is not JSON or is null.",
        ),
        outer_chain_steps: [],
        pending_acting_hearers_after_write: [],
        pending_freshness_hearers_after_write: [],
        delivery_retry_alarm_armed: false,
        tip_newest_version: null,
      });
    }
    const body = raw_body as SituationWriteHttpBody;
    const outer_chain_steps: OuterChainStepName[] = [];
    const result = await accept_situation_write(body.raw_write, {
      tip_store: this.situation_store,
      situation_store: this.situation_store,
      person_file: this.doors.person_file,
      register: this.doors.register,
      register_created_row_writer: created_row_writer_for(this.doors.register),
      register_link_row_writer: link_row_writer_for(this.doors.register),
      hearer_doors: this.doors.hearer_doors,
      delivery_retry_alarm: this.doors.delivery_retry_alarm,
      review: this.doors.review,
      clock: the_registrar_clock_reading_the_platform,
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
        ? this.situation_store.list_pending_acting_hearers_for_version(
            situation_id,
            version_number,
          )
        : [];
    const pending_freshness =
      version_number !== undefined && situation_id
        ? this.situation_store.list_pending_freshness_hearers_for_version(
            situation_id,
            version_number,
          )
        : [];

    const tip =
      situation_id.length > 0
        ? this.situation_store.read_tip_snapshot_for_situation(situation_id)
        : null;

    const held_answer =
      situation_id && tip && tip.ok && tip.tip.belongs_to_person_id
        ? await this.doors.person_file.version_held_for_situation(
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
        this.doors.delivery_retry_alarm.delivery_retry_wake_is_armed(),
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
      situation_store: this.situation_store,
      person_file: this.doors.person_file,
      register: this.doors.register,
      hearer_doors: this.doors.hearer_doors,
      delivery_retry_alarm: this.doors.delivery_retry_alarm,
      review: this.doors.review,
    });
    const undelivered =
      this.situation_store.list_undelivered_pending_notice_rows(situation_id);
    const freshness_hearers = new Set([HEARER_PERSON_FILE, HEARER_REGISTER]);
    return Response.json({
      drain,
      delivery_retry_alarm_armed:
        this.doors.delivery_retry_alarm.delivery_retry_wake_is_armed(),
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
      note: "Drain shows pending hearer leftovers and retry arming — the hearer doors and the alarm are named stand-ins until piece 6.3; no customer outbound mail.",
    });
  }

  private handle_read_tip(url: URL): Response {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (!situation_id) {
      return new Response("Read tip needs situation_id.", { status: 400 });
    }
    const tip =
      this.situation_store.read_tip_snapshot_for_situation(situation_id);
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
      await this.doors.person_file.version_held_for_situation(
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
      note: "Read through the Person file Durable Object door; the person file is a real store class.",
    });
  }
}
