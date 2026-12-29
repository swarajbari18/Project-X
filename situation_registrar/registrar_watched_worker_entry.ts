/**
 * Watched Worker entry for the Situation Registrar consumer.
 *
 * This is plain product code: it imports nothing from the workbench. The build step writes the
 * marks into a copy of it (the entry wrap and the export wrap), and the mark on each outside call
 * carries the recording door value into the situation Durable Object by itself (WR7, PR11).
 *
 * The entry reads the private door settings from exactly one source: the calling binding’s
 * props when it supplied any, else this Worker’s vars. It writes the one settings header on
 * every forwarded request itself, over any incoming header of that name. Each store object is
 * addressed by the name the object will check: `<shop>:<situation_id>` for a write or a
 * situation read, `<shop>:person:<person_id>` for a person-file read, `<shop>:register` for
 * the register.
 */

import {
  read_the_private_door_settings,
  set_the_private_door_settings_header_on,
  type ThePrivateDoorSettings,
  type ThePrivateDoorSettingsOutcome,
} from "./the_private_doors_settings";
import {
  read_stop_switch_settings_from_request,
  write_stop_switch_settings_header_on,
} from "./stop_switches/the_two_stop_switches";

export {
  AddressEntryStoreDurableObject,
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  SituationDurableObject,
  SituationStoreDurableObject,
} from "./situation_durable_object";

export type RegistrarWatchedWorkerEnv = {
  SITUATION_STORE: DurableObjectNamespace;
  PERSON_FILE_STORE: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE: DurableObjectNamespace;
  TEND_SHOP?: string;
  TEND_AUTHOR?: string;
  TEND_STAGE?: string;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  whether_scratch_watches_are_allowed?: boolean;
};

/**
 * The props a calling binding supplied, or undefined when it supplied none.
 * An empty props object is no props: this Worker’s vars are then the source.
 */
function props_the_calling_binding_supplied(
  ctx: ExecutionContext | undefined,
): unknown {
  const props: unknown = ctx?.props;
  if (props === null || typeof props !== "object") {
    return undefined;
  }
  return Object.keys(props).length > 0 ? props : undefined;
}

/** Exactly one source: props when the binding supplied them, else vars. Never mixed. */
function read_the_settings_for_this_request(
  env: RegistrarWatchedWorkerEnv,
  ctx: ExecutionContext | undefined,
): ThePrivateDoorSettingsOutcome {
  return read_the_private_door_settings({
    props: props_the_calling_binding_supplied(ctx),
    vars: env,
  });
}

/**
 * Sends one request to one store object, always writing the settings header
 * itself. The stub call is the outside call the build marks.
 */
function call_one_store_object(input: {
  store: DurableObjectNamespace;
  object_name: string;
  request: Request;
  settings: ThePrivateDoorSettings;
}): Promise<Response> {
  const headers = new Headers(input.request.headers);
  set_the_private_door_settings_header_on(headers, input.settings);
  const forwarded = new Request(input.request, { headers });
  return input.store
    .get(input.store.idFromName(input.object_name))
    .fetch(forwarded);
}

/** The situation id a write message names: the body’s raw_write.situation_id, never a header. */
function situation_id_in_a_write_body(body_text: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body_text);
  } catch {
    return "";
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return "";
  }
  const raw_write = (parsed as Record<string, unknown>).raw_write;
  if (raw_write === null || typeof raw_write !== "object" || Array.isArray(raw_write)) {
    return "";
  }
  const situation_id = (raw_write as Record<string, unknown>).situation_id;
  return typeof situation_id === "string" ? situation_id : "";
}

async function forward_a_write(input: {
  request: Request;
  pathname_on_the_object: string;
  env: RegistrarWatchedWorkerEnv;
  settings: ThePrivateDoorSettings;
}): Promise<Response> {
  const body_text = await input.request.text();
  const situation_id = situation_id_in_a_write_body(body_text);
  if (situation_id.length === 0) {
    return new Response(
      "Accept write needs the situation id in the body’s raw_write.situation_id so the situation store can be addressed; nothing was forwarded.",
      { status: 400 },
    );
  }
  return call_one_store_object({
    store: input.env.SITUATION_STORE,
    object_name: `${input.settings.shop}:${situation_id}`,
    settings: input.settings,
    request: new Request(
      `https://situation-store/${input.pathname_on_the_object}?situation_id=${encodeURIComponent(situation_id)}`,
      {
        method: "POST",
        headers: {
          "content-type":
            input.request.headers.get("content-type") ?? "application/json",
        },
        body: body_text,
      },
    ),
  });
}

async function forward_a_drain(input: {
  request: Request;
  env: RegistrarWatchedWorkerEnv;
  settings: ThePrivateDoorSettings;
}): Promise<Response> {
  const url = new URL(input.request.url);
  const body_text = await input.request.text();
  let situation_id = url.searchParams.get("situation_id") ?? "";
  if (situation_id.length === 0) {
    try {
      const parsed: unknown = body_text.length > 0 ? JSON.parse(body_text) : null;
      const from_body =
        parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>).situation_id
          : undefined;
      if (typeof from_body === "string") {
        situation_id = from_body;
      }
    } catch {
      // Not JSON: the object refuses the body shape; the entry cannot name an object.
    }
  }
  if (situation_id.length === 0) {
    return new Response(
      "Drain pending needs situation_id so leftover notices can finish on that object; nothing was forwarded.",
      { status: 400 },
    );
  }
  return call_one_store_object({
    store: input.env.SITUATION_STORE,
    object_name: `${input.settings.shop}:${situation_id}`,
    settings: input.settings,
    request: new Request(
      `https://situation-store/drain_pending?situation_id=${encodeURIComponent(situation_id)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body_text.length > 0 ? body_text : JSON.stringify({ situation_id }),
      },
    ),
  });
}

function forward_a_read(input: {
  store: DurableObjectNamespace;
  object_name: string;
  object_url: string;
  request: Request;
  settings: ThePrivateDoorSettings;
}): Promise<Response> {
  return call_one_store_object({
    store: input.store,
    object_name: input.object_name,
    settings: input.settings,
    request: new Request(input.object_url, {
      method: "GET",
      headers: input.request.headers,
    }),
  });
}

export async function handle_registrar_watched_request(
  request: Request,
  env: RegistrarWatchedWorkerEnv,
  ctx?: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/health") {
    return Response.json({
      ok: true,
      consumer: "situation-registrar-watched-consumer",
      note: "Packaging entry for laptop watch; product Exact stays under registrar-gate.",
    });
  }

  if (
    request.method === "POST" &&
    url.pathname === "/situation/throw_stop_switch"
  ) {
    // The stop-switch throw’s settings header names the thrower and role;
    // forward it with those fields intact rather than overwriting it with
    // this Worker’s author settings.
    const switch_settings = read_stop_switch_settings_from_request(request);
    if (!switch_settings.ok) {
      return Response.json(switch_settings, { status: 400 });
    }
    const headers = new Headers({
      "content-type":
        request.headers.get("content-type") ?? "application/json",
    });
    write_stop_switch_settings_header_on(headers, switch_settings.settings);
    const body_text = await request.text();
    return env.BUSINESS_REGISTER_STORE.get(
      env.BUSINESS_REGISTER_STORE.idFromName(
        `${switch_settings.settings.shop}:register`,
      ),
    ).fetch(
      new Request("https://business-register-store/throw_stop_switch", {
        method: "POST",
        headers,
        body: body_text.length > 0 ? body_text : "{}",
      }),
    );
  }

  const settings_read = read_the_settings_for_this_request(env, ctx);
  if (!settings_read.ok) {
    return Response.json(settings_read, { status: 400 });
  }
  const settings = settings_read.settings;

  if (
    request.method === "POST" &&
    (url.pathname === "/situation/accept_write" || url.pathname === "/accept_write")
  ) {
    return forward_a_write({
      request,
      pathname_on_the_object: "accept_write",
      env,
      settings,
    });
  }

  if (request.method === "POST" && url.pathname === "/situation/drain_pending") {
    return forward_a_drain({ request, env, settings });
  }

  if (request.method === "GET" && url.pathname === "/situation/read_tip") {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (situation_id.length === 0) {
      return new Response("Read tip needs situation_id in the query; nothing was forwarded.", {
        status: 400,
      });
    }
    return forward_a_read({
      store: env.SITUATION_STORE,
      object_name: `${settings.shop}:${situation_id}`,
      object_url: `https://situation-store/read_tip?situation_id=${encodeURIComponent(situation_id)}`,
      request,
      settings,
    });
  }

  if (
    request.method === "GET" &&
    url.pathname === "/situation/read_product_evidence"
  ) {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (situation_id.length === 0) {
      return new Response(
        "Read product evidence needs situation_id in the query; nothing was forwarded.",
        { status: 400 },
      );
    }
    return forward_a_read({
      store: env.SITUATION_STORE,
      object_name: `${settings.shop}:${situation_id}`,
      object_url: `https://situation-store/read_product_evidence?situation_id=${encodeURIComponent(situation_id)}`,
      request,
      settings,
    });
  }

  if (
    request.method === "GET" &&
    url.pathname === "/situation/read_stop_switches"
  ) {
    return forward_a_read({
      store: env.BUSINESS_REGISTER_STORE,
      object_name: `${settings.shop}:register`,
      object_url: "https://business-register-store/read_stop_switches",
      request,
      settings,
    });
  }

  if (request.method === "GET" && url.pathname === "/situation/read_open_waits") {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (situation_id.length === 0) {
      return new Response("Read open waits needs situation_id in the query; nothing was forwarded.", {
        status: 400,
      });
    }
    return forward_a_read({
      store: env.SITUATION_STORE,
      object_name: `${settings.shop}:${situation_id}`,
      object_url: `https://situation-store/read_open_waits?situation_id=${encodeURIComponent(situation_id)}`,
      request,
      settings,
    });
  }

  if (
    request.method === "GET" &&
    url.pathname === "/situation/read_undelivered_notice_rows"
  ) {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (situation_id.length === 0) {
      return new Response(
        "Read undelivered notice rows needs situation_id in the query; nothing was forwarded.",
        { status: 400 },
      );
    }
    return forward_a_read({
      store: env.SITUATION_STORE,
      object_name: `${settings.shop}:${situation_id}`,
      object_url: `https://situation-store/read_undelivered_notice_rows?situation_id=${encodeURIComponent(situation_id)}`,
      request,
      settings,
    });
  }

  if (request.method === "GET" && url.pathname === "/situation/read_person_file_hold") {
    const person_id = url.searchParams.get("person_id") ?? "";
    if (person_id.length === 0) {
      return new Response("Read person-file hold needs person_id in the query; nothing was forwarded.", {
        status: 400,
      });
    }
    return forward_a_read({
      store: env.PERSON_FILE_STORE,
      object_name: `${settings.shop}:person:${person_id}`,
      object_url: `https://person-file-store/read_person_file_hold${url.search}`,
      request,
      settings,
    });
  }

  if (
    request.method === "GET" &&
    url.pathname === "/situation/read_situations_under_number"
  ) {
    return forward_a_read({
      store: env.BUSINESS_REGISTER_STORE,
      object_name: `${settings.shop}:register`,
      object_url: `https://business-register-store/read_situations_under_number${url.search}`,
      request,
      settings,
    });
  }

  return new Response(
    "Situation Registrar watched consumer. Routes: /health, /situation/accept_write, /accept_write, /situation/drain_pending, /situation/read_tip, /situation/read_product_evidence, /situation/read_stop_switches, /situation/throw_stop_switch, /situation/read_open_waits, /situation/read_undelivered_notice_rows, /situation/read_person_file_hold, /situation/read_situations_under_number.",
    { status: 404 },
  );
}

export default {
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return handle_registrar_watched_request(request, env, ctx);
  },
};
