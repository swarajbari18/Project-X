/**
 * Support for offline checks that need the real dev log service chain without wrangler: the real
 * service entry, the real validator, the real dedupe ledger (the real coordinator object over a
 * real SQLite database), the real run store object (over a real SQLite database with the real
 * table), and the real scratch bucket. Only the Cloudflare door is made up: a namespace hands out
 * one object per name, and an object's storage is a node:sqlite database.
 *
 * What the helper records, so a check can observe the effect and not a label:
 *  - every delivery the service was sent (the byte length of the body as UTF-8, and the places of
 *    the lines in it), counted before the service reads it;
 *  - the databases themselves, which a check reads back with its own SQL.
 * A check can make a delivery fail in the three ways a delivery really fails: refused before
 * the service saw it, stored and then the reply is lost, and the run store refusing an append.
 */
import { DatabaseSync } from "node:sqlite";

import { DevLogServiceCoordinator } from "../../dev_log_service/dev_log_service_coordinator";
import dev_log_service_entry from "../../dev_log_service/serve_dev_log_service_worker";
import { Tier1RunStoreDurableObject } from "../../run_store/tier_1_run_store_durable_object";

export function sql_over_a_node_sqlite_database(database: DatabaseSync) {
  return {
    exec(query: string, ...params: unknown[]) {
      const statement = database.prepare(query);
      const kind = query.trim().split(/\s+/)[0]!.toUpperCase();
      if (kind === "SELECT") {
        const rows = statement.all(...(params as never[])) as Array<Record<string, unknown>>;
        return { toArray: () => rows };
      }
      statement.run(...(params as never[]));
      return { toArray: () => [] as Array<Record<string, unknown>> };
    },
  };
}

function a_durable_object_state_over(database: DatabaseSync, name: string) {
  return {
    id: { name, toString: () => name },
    storage: {
      sql: sql_over_a_node_sqlite_database(database),
      transactionSync(work: () => void) {
        database.exec("BEGIN");
        try {
          work();
          database.exec("COMMIT");
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
}

export type WhatHappensToADelivery = "reaches_the_service" | "refused_before_the_service_sees_it" | "stored_then_the_reply_is_lost";

export type DeliverySeen = {
  bytes_of_the_body: number;
  lines: Array<{ where: string; logical_line_id: string; fragment_index: number; fragment_count: number }>;
  what_happened_to_it: WhatHappensToADelivery;
};

export type RealDevLogServiceInProcess = {
  /** What a watched worker has: only the service binding. */
  env_for_a_sender: { DEV_LOG_SERVICE: { fetch: typeof fetch } };
  /** What the workbench program reads with: the run store, the service binding, a catalog nobody asks. */
  env_for_the_reader: {
    RUN_STORE: unknown;
    DEV_LOG_SERVICE: { fetch: typeof fetch };
    WORKBENCH_HOME_CATALOG: unknown;
  };
  deliveries_seen: DeliverySeen[];
  run_store_database_of: (recording_key: string) => DatabaseSync;
  appends_the_run_store_was_asked_for: () => number;
};

export function make_the_real_dev_log_service_in_process(
  options: {
    what_happens_to_delivery_number?: (delivery_number: number) => WhatHappensToADelivery;
    refuse_the_run_store_append_with_number?: (append_number: number) => boolean;
  } = {},
): RealDevLogServiceInProcess {
  const what_happens = options.what_happens_to_delivery_number ?? (() => "reaches_the_service");
  const refuse_append = options.refuse_the_run_store_append_with_number ?? (() => false);
  const run_store_databases = new Map<string, DatabaseSync>();
  const run_store_objects = new Map<string, Tier1RunStoreDurableObject>();
  const coordinator_database = new DatabaseSync(":memory:");
  const coordinator = new DevLogServiceCoordinator(a_durable_object_state_over(coordinator_database, "dev_log_coordinator_singleton") as never, {});
  let appends_asked_for = 0;

  const namespace_of = (kind: "run_store" | "coordinator") => ({
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: (id: { name: string }) => ({
      fetch: async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (kind === "coordinator") {
          return coordinator.fetch(request);
        }
        if (request.method === "POST" && new URL(request.url).pathname.endsWith("/append")) {
          appends_asked_for += 1;
          if (refuse_append(appends_asked_for)) {
            return new Response("the run store refused this append (made up for this check)", { status: 500 });
          }
        }
        let object = run_store_objects.get(id.name);
        if (!object) {
          const database = new DatabaseSync(":memory:");
          run_store_databases.set(id.name, database);
          object = new Tier1RunStoreDurableObject(a_durable_object_state_over(database, id.name) as never, {});
          run_store_objects.set(id.name, object);
        }
        return object.fetch(request);
      },
    }),
  });

  const service_env = {
    DEV_LOG_COORDINATOR: namespace_of("coordinator"),
    RUN_STORE: namespace_of("run_store"),
  };
  const deliveries_seen: DeliverySeen[] = [];

  const the_service_binding: { fetch: typeof fetch } = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      const is_a_delivery = request.method === "POST" && new URL(request.url).pathname === "/batch";
      if (!is_a_delivery) {
        return dev_log_service_entry.fetch(request, service_env as never);
      }
      const text = await request.clone().text();
      const parsed = JSON.parse(text) as { lines: DeliverySeen["lines"] };
      const fate = what_happens(deliveries_seen.length + 1);
      deliveries_seen.push({
        bytes_of_the_body: Buffer.byteLength(text, "utf8"),
        lines: parsed.lines.map((line) => ({
          where: line.where,
          logical_line_id: line.logical_line_id,
          fragment_index: line.fragment_index,
          fragment_count: line.fragment_count,
        })),
        what_happened_to_it: fate,
      });
      if (fate === "refused_before_the_service_sees_it") {
        throw new Error("The delivery was lost on the way (made up for this check).");
      }
      const answer = await dev_log_service_entry.fetch(request, service_env as never);
      if (fate === "stored_then_the_reply_is_lost") {
        throw new Error("The reply was lost on the way back (made up for this check).");
      }
      return answer;
    }) as typeof fetch,
  };

  return {
    env_for_a_sender: { DEV_LOG_SERVICE: the_service_binding },
    env_for_the_reader: {
      RUN_STORE: service_env.RUN_STORE,
      DEV_LOG_SERVICE: the_service_binding,
      WORKBENCH_HOME_CATALOG: {
        idFromName: () => ({}),
        get: () => ({ fetch: async () => new Response("{}") }),
      },
    },
    deliveries_seen,
    run_store_database_of: (recording_key) => {
      const database = run_store_databases.get(recording_key);
      if (!database) {
        throw new Error(`No run store object was made for recording key ${recording_key}.`);
      }
      return database;
    },
    appends_the_run_store_was_asked_for: () => appends_asked_for,
  };
}
