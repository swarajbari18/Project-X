/**
 * WR7, DL35: the wrapped handler of a watched program sends its lines and skips health.
 *
 * The real entry wrap (`watch_one_fetch_handler`) runs a small product handler:
 *  - a product route answers 200 and sends its recorded lines as a scratch (tier 2) delivery
 *    with a key, and the send is handed to waitUntil exactly once before the answer;
 *  - a product handler that throws still sends its lines, and the caller sees the product's own
 *    error;
 *  - /health runs with no recording and sends nothing;
 *  - when the dev log service is down the answer is still the product's.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_wrapped_registrar_handler_sends_its_lines_and_skips_health.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";

const SETTINGS: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: [],
  names_that_are_not_secrets: [],
  paths_never_watched: ["/health"],
};

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

type Captured = {
  deliveries: Array<{ recording: { ephemeral_watch_key_for_tier_2: string }; lines: unknown[] }>;
  waits: number;
  pending: Array<Promise<unknown>>;
};

function run_the_handler(
  handler: (request: Request, env: never, ctx: never) => Promise<Response> | Response,
  request: Request,
  options: { service_down?: boolean } = {},
): Promise<{ captured: Captured; response: Response | Error }> {
  const captured: Captured = { deliveries: [], waits: 0, pending: [] };
  const env = {
    whether_scratch_watches_are_allowed: true,
    DEV_LOG_SERVICE: {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (options.service_down) {
          throw new Error("The dev log service is down (made up for this check).");
        }
        const body = (await (input instanceof Request ? input : new Request(String(input), init)).json()) as {
          recording: { ephemeral_watch_key_for_tier_2: string };
          lines: unknown[];
        };
        captured.deliveries.push(body);
        return Response.json({
          accepted_line_count: body.lines.length,
          which_watched_recording_tier: "tier_2",
          ephemeral_watch_key: body.recording.ephemeral_watch_key_for_tier_2,
        });
      }) as typeof fetch,
    },
  };
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => {
      captured.waits += 1;
      captured.pending.push(promise);
    },
  };
  return Promise.resolve(handler(request, env as never, ctx as never)).then(
    async (response) => {
      // Let the handed drain run before the check reads what was sent.
      await Promise.all(captured.pending);
      return { captured, response };
    },
    async (error: unknown) => {
      await Promise.all(captured.pending);
      return { captured, response: error instanceof Error ? error : new Error(String(error)) };
    },
  );
}

async function main(): Promise<void> {
  const handler = watch_one_fetch_handler(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname === "/throw_on_purpose") {
      run_call_inside_its_frame(KINDS, 0, "the_work_before_the_throw", undefined, false, () => [], () => undefined);
      throw new RangeError("The product threw on purpose");
    }
    run_call_inside_its_frame(KINDS, 0, "the_handled_request", undefined, false, () => [], () => undefined);
    return new Response(`answered ${url.pathname}`);
  }, SETTINGS);

  const productRoute = await run_the_handler(handler, new Request("http://bench.test/situation/accept_write", { method: "POST" }));
  expect_that(
    "A product request answers 200 and sends its lines as a scratch delivery with a key",
    productRoute.response instanceof Response &&
      productRoute.response.status === 200 &&
      productRoute.captured.deliveries.length === 1 &&
      Boolean(productRoute.captured.deliveries[0]!.recording.ephemeral_watch_key_for_tier_2),
    `status ${productRoute.response instanceof Response ? productRoute.response.status : String(productRoute.response)} deliveries ${productRoute.captured.deliveries.length}`,
  );
  expect_that(
    "The send was handed to waitUntil exactly once before the answer",
    productRoute.captured.waits === 1,
    `waitUntil called ${productRoute.captured.waits} time(s)`,
  );

  const throwing = await run_the_handler(handler, new Request("http://bench.test/throw_on_purpose"));
  expect_that(
    "A product handler that throws still sends its lines, and the caller sees the product's own error",
    throwing.response instanceof RangeError &&
      throwing.response.message === "The product threw on purpose" &&
      throwing.captured.deliveries.length === 1,
    `error ${String(throwing.response)} deliveries ${throwing.captured.deliveries.length}`,
  );

  const health = await run_the_handler(handler, new Request("http://bench.test/health"));
  expect_that(
    "A /health request runs with no recording and sends nothing",
    health.response instanceof Response &&
      health.response.status === 200 &&
      health.captured.deliveries.length === 0 &&
      health.captured.waits === 0,
    `deliveries ${health.captured.deliveries.length} waits ${health.captured.waits}`,
  );

  const down = await run_the_handler(handler, new Request("http://bench.test/situation/accept_write", { method: "POST" }), {
    service_down: true,
  });
  expect_that(
    "When the dev log service is down the response is still the product's answer",
    down.response instanceof Response && down.response.status === 200,
    `response ${String(down.response)}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
