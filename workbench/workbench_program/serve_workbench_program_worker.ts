/**
 * Adapter entry for the bench address (PR2). Full facade routes ship in piece 8.
 */
export default {
  async fetch(): Promise<Response> {
    return new Response(
      "workbench program not wired yet — piece 8",
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  },
};