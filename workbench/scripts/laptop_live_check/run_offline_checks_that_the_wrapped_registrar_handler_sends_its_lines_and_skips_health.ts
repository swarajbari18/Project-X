/**
 * Offline checks for the wrap around the registrar's fetch handler.
 *
 * - A curl-style request records lines and the wrap sends them (tier 2, scratch) before the
 *   response is returned, handing the send to waitUntil from inside the recording scope.
 * - A product handler that throws still sends its lines, and the same error reaches the caller.
 * - A request that records nothing sends nothing.
 * - A failing dev log service never changes the response or the thrown product error.
 * - A path named as never watched (/health) records nothing and sends nothing.
 * - A request that arrives with a recording already open keeps that recording (tier 1).
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_wrapped_registrar_handler_sends_its_lines_and_skips_health.ts
 */
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";

function a_call_named<T>(name: string, where: string, body: () => T): T {
  return run_call_inside_its_frame("function_went_in", { name, part: "Situation Registrar" }, where, body);
}
import {
  read_watched_recording_context,
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { wrap_worker_handler_for_watched_run } from "../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";

type SentBatch = { tier: string; key: string; line_count: number; names: string[] };

function make_a_dev_log_service_that_counts_what_it_is_sent(whether_it_fails: boolean) {
  const sent: SentBatch[] = [];
  const env = {
    DEV_LOG_SERVICE: {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (whether_it_fails) {
          throw new Error("The dev log service is down (made up for this check).");
        }
        const request = input instanceof Request ? input : new Request(String(input), init);
        const envelope = (await request.json()) as {
          recording_context_snapshot: { which_watched_recording_tier: string };
          ephemeral_watch_key?: string;
          lines: { moment: string; payload: { name?: string } }[];
        };
        sent.push({
          tier: envelope.recording_context_snapshot.which_watched_recording_tier,
          key: envelope.ephemeral_watch_key ?? "",
          line_count: envelope.lines.length,
          names: envelope.lines.map((line) => `${line.moment}:${line.payload.name ?? ""}`),
        });
        return Response.json({ accepted_line_count: envelope.lines.length });
      }) as typeof fetch,
    },
    whether_scratch_watches_are_allowed: true,
  };
  return { env, sent };
}

function make_an_execution_context_that_remembers_what_it_was_told_to_wait_for() {
  const waited_for: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => {
      waited_for.push(promise);
    },
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;
  return { ctx, waited_for };
}

const failures: string[] = [];
function expect_that(description: string, condition: boolean, detail: string) {
  if (condition) {
    console.log(`PASS: ${description}`);
  } else {
    console.log(`FAIL: ${description} -- ${detail}`);
    failures.push(description);
  }
}

async function handler_that_records_two_moments(_request: Request): Promise<Response> {
  a_call_named("handle_registrar_watched_request", "1", () => undefined);
  return new Response("answered", { status: 200 });
}

async function main() {
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(handler_that_records_two_moments, { paths_never_watched: ["/health"] });
    const response = await wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx);
    await Promise.all(waited_for);
    expect_that(
      "A curl-style request to a product route answers 200 and sends its recorded lines as a scratch (tier 2) batch with a key",
      response.status === 200 && sent.length === 1 && sent[0]!.tier === "tier_2" && sent[0]!.key.length > 0 && sent[0]!.line_count === 2,
      `status ${response.status}, batches ${JSON.stringify(sent)}`,
    );
    expect_that(
      "The send was handed to waitUntil exactly once before the response was returned",
      waited_for.length === 1,
      `waitUntil calls: ${waited_for.length}`,
    );
  }
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(
      async () => {
        return a_call_named("product_that_throws", "1", (): Response => {
          throw new Error("The product threw on purpose (made up for this check).");
        });
      },
      { paths_never_watched: ["/health"] },
    );
    let thrown_message = "";
    try {
      await wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx);
    } catch (error) {
      thrown_message = error instanceof Error ? error.message : String(error);
    }
    await Promise.all(waited_for);
    expect_that(
      "A product handler that throws still sends the lines it recorded, and the caller sees the product's own error",
      thrown_message.includes("The product threw on purpose") && sent.length === 1 && sent[0]!.line_count === 3,
      `thrown "${thrown_message}", batches ${JSON.stringify(sent)}`,
    );
  }
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(async () => new Response("quiet"), { paths_never_watched: ["/health"] });
    await wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx);
    await Promise.all(waited_for);
    expect_that("A request that records nothing sends nothing", sent.length === 0, `batches ${JSON.stringify(sent)}`);
  }
  {
    const { env } = make_a_dev_log_service_that_counts_what_it_is_sent(true);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(handler_that_records_two_moments, { paths_never_watched: ["/health"] });
    const response = await wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx);
    const body = await response.text();
    await Promise.all(waited_for);
    expect_that(
      "When the dev log service is down the response is still the product's answer",
      response.status === 200 && body === "answered",
      `status ${response.status} body ${body}`,
    );
  }
  {
    const { env } = make_a_dev_log_service_that_counts_what_it_is_sent(true);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(
      async () => {
        return a_call_named("product_that_throws", "1", (): Response => {
          throw new Error("The product threw on purpose (made up for this check).");
        });
      },
      { paths_never_watched: ["/health"] },
    );
    let thrown_message = "";
    try {
      await wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx);
    } catch (error) {
      thrown_message = error instanceof Error ? error.message : String(error);
    }
    let waited_error = "";
    for (const promise of waited_for) {
      await promise.catch((error: unknown) => {
        waited_error = String(error);
      });
    }
    expect_that(
      "When the product throws and the dev log service is down, the caller still sees the product's error and the send never rejects",
      thrown_message.includes("The product threw on purpose") && waited_error === "",
      `thrown "${thrown_message}", rejected send "${waited_error}"`,
    );
  }
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    let context_seen_by_product_on_health = "not asked";
    const wrapped = wrap_worker_handler_for_watched_run(
      async () => {
        context_seen_by_product_on_health = read_watched_recording_context() ? "a recording was open" : "no recording";
        a_call_named("handle_registrar_watched_request", "1", () => undefined);
        return new Response("healthy");
      },
      { paths_never_watched: ["/health"] },
    );
    const response = await wrapped(new Request("https://registrar/health"), env, ctx);
    await Promise.all(waited_for);
    expect_that(
      "A /health request runs with no recording and sends nothing",
      response.status === 200 && context_seen_by_product_on_health === "no recording" && sent.length === 0 && waited_for.length === 0,
      `product saw: ${context_seen_by_product_on_health}, batches ${JSON.stringify(sent)}, waitUntil calls ${waited_for.length}`,
    );
  }
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(handler_that_records_two_moments, { paths_never_watched: ["/health"] });
    await wrapped(new Request("https://registrar/health_but_not_really_health"), env, ctx);
    await Promise.all(waited_for);
    expect_that(
      "A path that only starts like /health is still watched",
      sent.length === 1,
      `batches ${JSON.stringify(sent)}`,
    );
  }
  {
    const { env, sent } = make_a_dev_log_service_that_counts_what_it_is_sent(false);
    const { ctx, waited_for } = make_an_execution_context_that_remembers_what_it_was_told_to_wait_for();
    const wrapped = wrap_worker_handler_for_watched_run(handler_that_records_two_moments);
    const story_recording = WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: "rk-offline-check",
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: "offline_check_thing",
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "story",
    });
    await run_inside_watched_recording_context(story_recording, () =>
      wrapped(new Request("https://registrar/situation/accept_write", { method: "POST" }), env, ctx),
    );
    await Promise.all(waited_for);
    expect_that(
      "A request that arrives with a recording already open keeps that recording and sends under it (tier 1, no scratch key)",
      sent.length === 1 && sent[0]!.tier === "tier_1" && sent[0]!.key === "",
      `batches ${JSON.stringify(sent)}`,
    );
  }
  console.log(failures.length === 0 ? "\nAll wrap checks passed." : `\n${failures.length} wrap check(s) failed.`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

await main();
