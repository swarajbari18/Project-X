/** Reference consumer for production-shaped builds: no dev log imports. */
export default {
  async fetch(): Promise<Response> {
    return new Response("reference consumer ok", { status: 200 });
  },
};