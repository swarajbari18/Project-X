import type { DevLogLineRow } from "../..//dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/** One line of table 1.2, filled with what a gate row does not care about. */
export function a_line(
  over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "number" | "moment">,
): DevLogLineRow {
  return {
    program: "gate-program-",
    call: "1",
    called_by: "0",
    position: "0",
    place: 0,
    time: 1,
    data: {},
    ...over,
  };
}

export type DeliveryForGate = {
  /** The same key the object is named by; the pool's object name may be empty, so the body carries it too. */
  recording_key: string;
  program: string;
  part: string;
  build: string;
  places: unknown[];
  hangs_under: { call: string; position: number };
  lines: DevLogLineRow[];
  values: unknown[];
};

export function a_delivery(lines: DevLogLineRow[], over: Partial<DeliveryForGate> = {}): DeliveryForGate {
  return {
    recording_key: "gate-recording-key",
    program: lines[0]?.program ?? "gate-program-",
    part: "Gate",
    build: "gate-build",
    places: [],
    hangs_under: { call: "0", position: 0 },
    lines,
    values: [],
    ...over,
  };
}

export async function append_a_delivery(
  stub: { fetch: (input: string, init?: RequestInit) => Promise<Response> },
  delivery: DeliveryForGate,
): Promise<Response> {
  return stub.fetch("https://run-store/append", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(delivery),
  });
}

/** The home catalog's own object name, as the workbench program asks it. */
const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

/** The two bindings seeding needs: where the lines go, and where the attempt row is recorded. */
export type GateEnvForSeeding = {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
};

async function ask_the_home_catalog(
  env: GateEnvForSeeding,
  body: Record<string, unknown>,
): Promise<Response> {
  const namespace = env.WORKBENCH_HOME_CATALOG;
  const stub = namespace.get(namespace.idFromName(HOME_CATALOG_SINGLETON));
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * One attempt row recorded through the catalog's own operations, as a starter records it:
 * the row carries `run_kept_in = "shared run store"`, so the poll reads the shared run store
 * for it (point E, low_level_spec.md :1950 and :923).
 */
export async function record_a_marked_attempt_row(
  env: GateEnvForSeeding,
  thingName: string,
  recordingKey: string,
): Promise<void> {
  const numberAnswer = await ask_the_home_catalog(env, {
    operation: "give_next_attempt_number_for_thing",
    thing_name: thingName,
  });
  if (!numberAnswer.ok) {
    throw new Error(`The catalog refused an attempt number: ${await numberAnswer.text()}`);
  }
  const { attempt_number_for_thing } = (await numberAnswer.json()) as {
    attempt_number_for_thing: number;
  };
  const recordAnswer = await ask_the_home_catalog(env, {
    operation: "record_tier_1_attempt_metadata_from_starter",
    thing_name: thingName,
    attempt_number_for_thing,
    recording_key: recordingKey,
    started_at: "2026-12-22T00:00:00.000Z",
    how_started: "from the workbench",
  });
  if (!recordAnswer.ok) {
    throw new Error(`The catalog refused an attempt row: ${await recordAnswer.text()}`);
  }
}

export async function read_lines_after(
  stub: { fetch: (input: string, init?: RequestInit) => Promise<Response> },
  display_number_n: number,
): Promise<{ lines: Array<Record<string, unknown>>; places: unknown[]; values: unknown[] }> {
  const response = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n, value_numbers_the_page_does_not_hold: [] }),
  });
  if (!response.ok) {
    throw new Error("Reading lines from the run store failed.");
  }
  return (await response.json()) as { lines: Array<Record<string, unknown>>; places: unknown[]; values: unknown[] };
}
