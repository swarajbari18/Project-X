/**
 * The hearer stand-in program: a second local Worker that answers as the
 * memory and knowledge hearer while the real hearer parts are not built.
 *
 * It is plain test code. It imports nothing from the registrar, so a change in
 * the product can never change what the stand-in does. The registrar reaches it
 * through the HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN service binding.
 *
 * One SQLite Durable Object, HearerStandInDurableObject, keeps what it was told
 * in its own storage, so its answers survive its own restart:
 *
 *   POST /apply_pending_notice      stores the four-part notice key once and
 *                                  answers {ok:true, already_applied}
 *   POST /set_behaviour            {slow_ms?: number, fail?: boolean}: the next
 *                                  applies are slow or failing; answers the
 *                                  behaviour now set
 *   GET  /read_applied_notice_keys  every stored key, in the order applied
 *   GET  /read_behaviour           the behaviour now set
 *
 * The Worker answers /health itself; every other request goes to the one
 * object. A POST to any other path whose body carries a notice payload is
 * treated as an apply, so the registrar’s door may choose its own path.
 */

export type HearerStandInEnv = {
  HEARER_STAND_IN: DurableObjectNamespace;
};

/** What one delivery to this hearer carries (the registrar’s typed payload). */
export type NoticePayload = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
};

/**
 * The four-part notice key: the same four parts the real hearer would use to
 * tell one notice from another, joined so a repeated delivery is recognised.
 */
export function four_part_notice_key(payload: NoticePayload): string {
  return `${payload.situation_id}|${payload.version_number}|${payload.hearer}|${payload.notice_kind}`;
}

type StoredBehaviour = {
  slow_ms: number;
  fail: boolean;
};

type NoticePayloadRead =
  | { ok: true; payload: NoticePayload }
  | { ok: false; problem: string };

/**
 * Reads the four parts from whatever the door sent: the payload itself, or one
 * object wrapped as `payload` or `notice`.
 */
export function notice_payload_from(body: unknown): NoticePayloadRead {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, problem: "The apply body must be one JSON object." };
  }
  let fields = body as Record<string, unknown>;
  for (const wrapper of ["payload", "notice"]) {
    const inner = fields[wrapper];
    if (inner !== null && typeof inner === "object" && !Array.isArray(inner)) {
      fields = inner as Record<string, unknown>;
      break;
    }
  }
  const { situation_id, version_number, hearer, notice_kind } = fields;
  if (typeof situation_id !== "string" || situation_id.length === 0) {
    return { ok: false, problem: "The apply needs situation_id." };
  }
  if (typeof version_number !== "number" || !Number.isInteger(version_number)) {
    return { ok: false, problem: "The apply needs a whole version_number." };
  }
  if (typeof hearer !== "string" || hearer.length === 0) {
    return { ok: false, problem: "The apply needs hearer." };
  }
  if (typeof notice_kind !== "string" || notice_kind.length === 0) {
    return { ok: false, problem: "The apply needs notice_kind." };
  }
  return {
    ok: true,
    payload: { situation_id, version_number, hearer, notice_kind },
  };
}

export class HearerStandInDurableObject {
  constructor(private readonly state: DurableObjectState) {
    this.state.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS applied_notice_keys (
         notice_key TEXT PRIMARY KEY,
         applied_at TEXT NOT NULL
       )`,
    );
    this.state.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS behaviour (
         name TEXT PRIMARY KEY,
         value TEXT NOT NULL
       )`,
    );
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/read_applied_notice_keys") {
      const rows = this.state.storage.sql
        .exec<{ notice_key: string }>(
          "SELECT notice_key FROM applied_notice_keys ORDER BY applied_at, notice_key",
        )
        .toArray();
      return Response.json({ keys: rows.map((row) => row.notice_key) });
    }

    if (request.method === "GET" && url.pathname === "/read_behaviour") {
      return Response.json({ ok: true, behaviour: this.read_the_behaviour() });
    }

    if (request.method === "POST") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return Response.json(
          { ok: false, reason: "payload_shape_wrong", detail: "The body is not JSON." },
          { status: 400 },
        );
      }
      if (url.pathname === "/set_behaviour") {
        return this.set_the_behaviour(body);
      }
      return this.apply_pending_notice(body);
    }

    return new Response(
      "Hearer stand-in routes: POST /apply_pending_notice, POST /set_behaviour, GET /read_applied_notice_keys, GET /read_behaviour.",
      { status: 404 },
    );
  }

  /**
   * Stores the four-part notice key once. A second delivery of the same notice
   * answers already_applied true and stores nothing new.
   */
  private async apply_pending_notice(body: unknown): Promise<Response> {
    const read = notice_payload_from(body);
    if (!read.ok) {
      return Response.json(
        { ok: false, reason: "payload_shape_wrong", detail: read.problem },
        { status: 400 },
      );
    }
    const behaviour = this.read_the_behaviour();
    if (behaviour.slow_ms > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, behaviour.slow_ms));
    }
    if (behaviour.fail) {
      return Response.json({ ok: false, reason: "hearer_apply_failed" });
    }
    const notice_key = four_part_notice_key(read.payload);
    const already = this.state.storage.sql
      .exec<{ notice_key: string }>(
        "SELECT notice_key FROM applied_notice_keys WHERE notice_key = ?",
        notice_key,
      )
      .toArray();
    if (already.length > 0) {
      return Response.json({ ok: true, already_applied: true });
    }
    this.state.storage.sql.exec(
      "INSERT INTO applied_notice_keys (notice_key, applied_at) VALUES (?, ?)",
      notice_key,
      new Date().toISOString(),
    );
    return Response.json({ ok: true, already_applied: false });
  }

  /** Makes the next applies slow or failing; the setting survives a restart. */
  private set_the_behaviour(body: unknown): Response {
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return Response.json(
        { ok: false, reason: "payload_shape_wrong", detail: "The behaviour body must be one JSON object." },
        { status: 400 },
      );
    }
    const fields = body as Record<string, unknown>;
    if (fields.slow_ms !== undefined) {
      if (typeof fields.slow_ms !== "number" || !Number.isInteger(fields.slow_ms) || fields.slow_ms < 0) {
        return Response.json(
          { ok: false, reason: "payload_shape_wrong", detail: "slow_ms is a whole number of milliseconds, 0 or more." },
          { status: 400 },
        );
      }
      this.store_one_behaviour("slow_ms", String(fields.slow_ms));
    }
    if (fields.fail !== undefined) {
      if (typeof fields.fail !== "boolean") {
        return Response.json(
          { ok: false, reason: "payload_shape_wrong", detail: "fail is true or false." },
          { status: 400 },
        );
      }
      this.store_one_behaviour("fail", fields.fail ? "true" : "false");
    }
    return Response.json({ ok: true, behaviour: this.read_the_behaviour() });
  }

  private read_the_behaviour(): StoredBehaviour {
    const rows = this.state.storage.sql
      .exec<{ name: string; value: string }>("SELECT name, value FROM behaviour")
      .toArray();
    const by_name = new Map(rows.map((row) => [row.name, row.value]));
    return {
      slow_ms: Number(by_name.get("slow_ms") ?? "0"),
      fail: by_name.get("fail") === "true",
    };
  }

  private store_one_behaviour(name: string, value: string): void {
    this.state.storage.sql.exec(
      "INSERT OR REPLACE INTO behaviour (name, value) VALUES (?, ?)",
      name,
      value,
    );
  }
}

export default {
  async fetch(request: Request, env: HearerStandInEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, program: "hearer-stand-in-program" });
    }
    const object_id = env.HEARER_STAND_IN.idFromName("the-hearer-stand-in");
    return env.HEARER_STAND_IN.get(object_id).fetch(request);
  },
};
