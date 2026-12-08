/**
 * Piece 6 placeholder: binding target for tier-1 append adapter (SQLite in piece 7).
 */
export class Tier1RunStoreDurableObject {
  constructor(_state: DurableObjectState, _env: unknown) {}

  async fetch(request: Request): Promise<Response> {
    if (request.method === "POST") {
      return Response.json({ append_accepted: true, stored_line_count: 0 });
    }
    return new Response("not found", { status: 404 });
  }
}

export default Tier1RunStoreDurableObject;