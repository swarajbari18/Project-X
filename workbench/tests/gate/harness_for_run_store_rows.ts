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
