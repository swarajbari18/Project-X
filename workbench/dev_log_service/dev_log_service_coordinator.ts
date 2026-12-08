export class DevLogServiceCoordinator {
  private ledger = new Set<string>();

  constructor(_state: DurableObjectState, _env: unknown) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/dedupe-consult") {
      const body = (await request.json()) as {
        fragments: Array<{
          bucket_key: string;
          logical_line_id: string;
          fragment_index: number;
        }>;
      };
      const newOnes = body.fragments.filter(
        (f) => !this.ledger.has(fragmentKey(f)),
      );
      return Response.json({ new_fragments: newOnes });
    }
    if (request.method === "POST" && url.pathname === "/dedupe-record") {
      const body = (await request.json()) as {
        fragments: Array<{
          bucket_key: string;
          logical_line_id: string;
          fragment_index: number;
        }>;
      };
      for (const fragment of body.fragments) {
        this.ledger.add(fragmentKey(fragment));
      }
      return Response.json({ recorded: body.fragments.length });
    }
    return new Response("not found", { status: 404 });
  }
}

function fragmentKey(fragment: {
  bucket_key: string;
  logical_line_id: string;
  fragment_index: number;
}): string {
  return `${fragment.bucket_key}\0${fragment.logical_line_id}\0${fragment.fragment_index}`;
}

export default DevLogServiceCoordinator;