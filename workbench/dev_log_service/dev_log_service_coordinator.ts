/**
 * Singleton Durable Object for the dev log service: holds the cross-batch
 * dedupe ledger in Durable Object SQLite so hibernate / new isolate loads
 * still treat already-seen fragments as seen.
 */

type FragmentRef = {
  bucket_key: string;
  logical_line_id: string;
  fragment_index: number;
};

function fragment_key(fragment: FragmentRef): string {
  return `${fragment.bucket_key}\0${fragment.logical_line_id}\0${fragment.fragment_index}`;
}

function ensure_dedupe_ledger_schema(
  sql: DurableObjectState["storage"]["sql"],
): void {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS dedupe_ledger (
      fragment_key TEXT PRIMARY KEY NOT NULL
    )
  `);
}

export class DevLogServiceCoordinator {
  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const sql = this.state.storage.sql;
    ensure_dedupe_ledger_schema(sql);

    if (request.method === "POST" && url.pathname === "/dedupe-consult") {
      const body = (await request.json()) as { fragments: FragmentRef[] };
      const newOnes: FragmentRef[] = [];
      for (const fragment of body.fragments) {
        const key = fragment_key(fragment);
        const rows = sql
          .exec(
            `SELECT 1 AS seen FROM dedupe_ledger WHERE fragment_key = ? LIMIT 1`,
            key,
          )
          .toArray();
        if (rows.length === 0) {
          newOnes.push(fragment);
        }
      }
      return Response.json({ new_fragments: newOnes });
    }
    if (request.method === "POST" && url.pathname === "/dedupe-record") {
      const body = (await request.json()) as { fragments: FragmentRef[] };
      for (const fragment of body.fragments) {
        sql.exec(
          `INSERT OR IGNORE INTO dedupe_ledger (fragment_key) VALUES (?)`,
          fragment_key(fragment),
        );
      }
      return Response.json({ recorded: body.fragments.length });
    }
    // Gate-only seed: write Durable Object SQLite without consult, so tests can
    // prove consult reads durable storage (not an in-memory Set alone).
    if (
      request.method === "POST" &&
      url.pathname === "/dedupe-seed-storage-for-gate"
    ) {
      const body = (await request.json()) as { fragments: FragmentRef[] };
      for (const fragment of body.fragments) {
        sql.exec(
          `INSERT OR IGNORE INTO dedupe_ledger (fragment_key) VALUES (?)`,
          fragment_key(fragment),
        );
      }
      return Response.json({ seeded: body.fragments.length });
    }
    return new Response("not found", { status: 404 });
  }
}

export default DevLogServiceCoordinator;
