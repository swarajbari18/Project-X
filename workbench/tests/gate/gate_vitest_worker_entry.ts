/** Minimal Worker entry so Vitest uses the Cloudflare Workers test pool (GT6). */
export default {
  async fetch(): Promise<Response> {
    return new Response("workbench gate vitest worker ok", { status: 200 });
  },
};