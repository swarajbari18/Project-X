/**
 * Offline checks for the recording door between a Worker and a Durable Object.
 *
 * - The wire is built only from the active recording and reserves its own position each time.
 * - The calling side strips any recording-door header that arrived from outside and sets the
 *   header only from the active recording.
 * - The wrapped Durable Object class is a real subclass: it reads the header, removes it, runs
 *   the original fetch inside a batch buffer, a call tree entered through the door and the
 *   restored recording, then sends its own lines (awaited for a story recording, handed to
 *   waitUntil for a scratch recording).
 * - A request with no wire, or a wire that does not hold up, runs the original fetch with no
 *   recording and never throws.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_saving_program_logs_under_the_calling_call_through_the_recording_door.ts
 */
import { build_recording_door_wire } from "../../dev_log_machinery/dev_log_runtime/build_recording_door_wire";
import { call_durable_object_with_recording_door } from "../../dev_log_machinery/dev_log_runtime/call_durable_object_with_recording_door";
import { run_with_dev_log_batch_buffer } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";

const PART = "Situation Registrar";
function a_call_named<T>(name: string, where: string, body: () => T): T {
  return run_call_inside_its_frame("function_went_in", { name, part: PART }, where, body);
}
import {
  read_watched_recording_context,
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import {
  RECORDING_DOOR_HEADER_NAME,
  wrap_durable_object_class_for_recording_door,
} from "../../dev_log_machinery/dev_log_runtime/restore_recording_context_at_durable_object_door";

const failures: string[] = [];
function expect_that(description: string, condition: boolean, detail: string) {
  if (condition) {
    console.log(`PASS: ${description}`);
  } else {
    console.log(`FAIL: ${description} -- ${detail}`);
    failures.push(description);
  }
}
const show = (value: unknown) => JSON.stringify(value);

function scratch_recording(key = "scratch-key-offline-door") {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: key,
    thing_name_for_home_row: "scratch_http_fetch",
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "scratch_http_fetch",
  });
}
function story_recording(key = "rk-offline-door") {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: key,
    ephemeral_watch_key_for_tier_2: "",
    thing_name_for_home_row: "offline_door_thing",
    attempt_number_for_thing: 1,
    how_this_run_was_started_when_known: "story",
  });
}

type SentBatch = { tier: string; key: string; calls: string[]; called_by_of_first_call: string; position_of_first_call: string };
function make_dev_log_service(whether_it_fails = false) {
  const sent: SentBatch[] = [];
  const log: string[] = [];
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
          lines: { call: string; called_by: string; position: string; moment: string }[];
        };
        const went_in = envelope.lines.find((line) => line.moment === "function_went_in");
        sent.push({
          tier: envelope.recording_context_snapshot.which_watched_recording_tier,
          key: envelope.ephemeral_watch_key ?? "",
          calls: envelope.lines.filter((line) => line.moment === "function_went_in").map((line) => line.call),
          called_by_of_first_call: went_in?.called_by ?? "",
          position_of_first_call: went_in?.position ?? "",
        });
        log.push("sent");
        return Response.json({ accepted_line_count: envelope.lines.length });
      }) as typeof fetch,
    },
  };
  return { env, sent, log };
}
function make_state() {
  const waited_for: Promise<unknown>[] = [];
  const state = { waitUntil: (promise: Promise<unknown>) => void waited_for.push(promise) };
  return { state, waited_for };
}

class SituationLikeDurableObject {
  static constructed_with: unknown[] = [];
  seen_header: string | null = "not asked";
  context_seen: string = "not asked";
  constructor(public readonly state: unknown, public readonly env: unknown) {
    SituationLikeDurableObject.constructed_with = [state, env];
  }
  async fetch(request: Request): Promise<Response> {
    this.seen_header = request.headers.get(RECORDING_DOOR_HEADER_NAME);
    this.context_seen = read_watched_recording_context() ? "a recording was open" : "no recording";
    const text = await request.text();
    a_call_named("accept_situation_write", "1", () => a_call_named("run_write_checks", "2", () => undefined));
    return new Response(`saved:${text}`, { status: 200 });
  }
}

async function main() {
  // ---- a thing name with characters a header cannot hold still travels ----
  {
    const recording = WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: "rk-non-latin",
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: "Café ☕ 注文",
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "story",
    });
    let seen_by_the_door: string | null = "not asked";
    let threw: unknown = undefined;
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(recording, async () => {
          try {
            await a_call_named("the_calling_call", "1", () =>
              call_durable_object_with_recording_door(
                { fetch: async (request: Request) => ((seen_by_the_door = request.headers.get(RECORDING_DOOR_HEADER_NAME)), new Response("ok")) },
                "https://door.example/x",
              ),
            );
          } catch (error) {
            threw = error;
          }
        }),
      ),
    );
    const parsed = seen_by_the_door && seen_by_the_door !== "not asked" ? (JSON.parse(seen_by_the_door) as { watched_recording_context: { thing_name_for_home_row: string } }) : undefined;
    expect_that(
      "A recording whose thing name has characters a header cannot hold reaches the door with the same name, and the call does not throw",
      threw === undefined && parsed?.watched_recording_context.thing_name_for_home_row === "Café ☕ 注文",
      `threw ${String(threw)}; header ${String(seen_by_the_door)}`,
    );
  }

  // ---- building the wire ----
  expect_that("With no active recording there is no wire", build_recording_door_wire() === undefined, String(build_recording_door_wire()));
  {
    const wires: unknown[] = [];
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(scratch_recording(), () => {
          a_call_named("the_calling_call", "1", () => {
            wires.push(JSON.parse(build_recording_door_wire()!));
            wires.push(JSON.parse(build_recording_door_wire()!));
          });
        }),
      ),
    );
    const [first, second] = wires as {
      watched_recording_context: { ephemeral_watch_key_for_tier_2: string; which_watched_recording_tier: string };
      calling_call_id: string;
      position_under_calling_call: number;
    }[];
    expect_that(
      "The wire carries the active recording and the call that makes the crossing, and each crossing takes the next position",
      first!.watched_recording_context.ephemeral_watch_key_for_tier_2 === "scratch-key-offline-door" &&
        first!.calling_call_id === "1" &&
        first!.position_under_calling_call === 1 &&
        second!.position_under_calling_call === 2,
      show(wires),
    );
  }

  // ---- calling the Durable Object through the door ----
  {
    const headers_seen: (string | null)[] = [];
    const stub = {
      fetch: async (request: Request | string) => {
        const actual = typeof request === "string" ? new Request(request) : request;
        headers_seen.push(actual.headers.get(RECORDING_DOOR_HEADER_NAME));
        return new Response(await actual.text());
      },
    };
    const forged = new Request("https://situation/accept_write", {
      method: "POST",
      headers: { [RECORDING_DOOR_HEADER_NAME]: "forged-from-outside", "content-type": "application/json" },
      body: "payload",
    });
    const answer = await call_durable_object_with_recording_door(stub, forged);
    expect_that(
      "With no active recording a header that arrived from outside is removed and no wire is sent; the body still arrives",
      headers_seen[0] === null && (await answer.text()) === "payload",
      show(headers_seen),
    );
    headers_seen.length = 0;
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(scratch_recording(), async () => {
          await a_call_named("the_calling_call", "1", async () => {
            await call_durable_object_with_recording_door(
              stub,
              new Request("https://situation/accept_write", { method: "POST", headers: { [RECORDING_DOOR_HEADER_NAME]: "forged-from-outside" }, body: "x" }),
            );
            await call_durable_object_with_recording_door(stub, "https://situation/read_tip?situation_id=S-1");
          });
        }),
      ),
    );
    const parsed = headers_seen.map((value) => (value ? JSON.parse(value) : null));
    expect_that(
      "With an active recording the header is the wire built from it, never the forged value; a plain URL string is accepted too",
      parsed.length === 2 &&
        parsed[0]?.watched_recording_context?.ephemeral_watch_key_for_tier_2 === "scratch-key-offline-door" &&
        parsed[0]?.position_under_calling_call === 1 &&
        parsed[1]?.position_under_calling_call === 2,
      show(headers_seen),
    );
  }

  // ---- the wrapped class ----
  const WrappedSituation = wrap_durable_object_class_for_recording_door(SituationLikeDurableObject);
  expect_that(
    "The wrapped class is a real subclass of the product class, not the same class",
    WrappedSituation !== SituationLikeDurableObject && Object.getPrototypeOf(WrappedSituation) === SituationLikeDurableObject,
    "the class was returned unchanged or is not a subclass",
  );
  function wire_for(context: WatchedRecordingContext, calling_call_id = "7", position = 2) {
    return JSON.stringify({
      watched_recording_context: context.toSnapshot(),
      calling_call_id,
      position_under_calling_call: position,
    });
  }
  {
    const { env, sent } = make_dev_log_service();
    const { state, waited_for } = make_state();
    const object = new WrappedSituation(state, env) as unknown as SituationLikeDurableObject;
    expect_that(
      "The wrapped class hands its constructor arguments to the product class unchanged",
      SituationLikeDurableObject.constructed_with[0] === state && SituationLikeDurableObject.constructed_with[1] === env,
      "constructor arguments were not passed through",
    );
    const response = await object.fetch(
      new Request("https://situation/accept_write", { method: "POST", body: "body", headers: { [RECORDING_DOOR_HEADER_NAME]: wire_for(scratch_recording("scratch-door-1")) } }),
    );
    await Promise.all(waited_for);
    expect_that(
      "A scratch wire: the product answers as usual, the header is removed, the product ran with the recording restored",
      (await response.text()) === "saved:body" && object.seen_header === null && object.context_seen === "a recording was open",
      show({ header: object.seen_header, context: object.context_seen }),
    );
    expect_that(
      "A scratch wire: the object's own lines go to waitUntil and are sent under the same scratch key, with call ids 7.2-1 and 7.2-2 and the first call hanging under call 7 at position 2",
      waited_for.length === 1 &&
        sent.length === 1 &&
        sent[0]!.tier === "tier_2" &&
        sent[0]!.key === "scratch-door-1" &&
        show(sent[0]!.calls) === show(["7.2-1", "7.2-2"]) &&
        sent[0]!.called_by_of_first_call === "7" &&
        sent[0]!.position_of_first_call === "2",
      show({ waited: waited_for.length, sent }),
    );
  }
  {
    const { env, sent, log } = make_dev_log_service();
    const { state, waited_for } = make_state();
    const object = new WrappedSituation(state, env) as unknown as SituationLikeDurableObject;
    let answered_before_the_send = true;
    const answering = object.fetch(
      new Request("https://situation/accept_write", { method: "POST", body: "body", headers: { [RECORDING_DOOR_HEADER_NAME]: wire_for(story_recording("rk-door-1"), "3", 1) } }),
    );
    await answering;
    answered_before_the_send = log.length === 0;
    expect_that(
      "A story wire: the object waits for its lines to be accepted before it answers, and does not use waitUntil",
      !answered_before_the_send && waited_for.length === 0 && sent.length === 1 && sent[0]!.tier === "tier_1" && sent[0]!.key === "" && show(sent[0]!.calls) === show(["3.1-1", "3.1-2"]),
      show({ sent, waited: waited_for.length, log }),
    );
  }
  for (const [description, header_value] of [
    ["no wire", undefined],
    ["a wire that is not JSON", "this is not json"],
    ["a wire whose recording is not valid", JSON.stringify({ watched_recording_context: { which_watched_recording_tier: "tier_1", recording_key_for_tier_1: "", ephemeral_watch_key_for_tier_2: "", thing_name_for_home_row: "", attempt_number_for_thing: 0, how_this_run_was_started_when_known: "" }, calling_call_id: "7", position_under_calling_call: 2 })],
    ["a wire with no calling call", JSON.stringify({ watched_recording_context: scratch_recording("scratch-door-bad").toSnapshot(), position_under_calling_call: 2 })],
    ["a wire with a position that is not a number", JSON.stringify({ watched_recording_context: scratch_recording("scratch-door-bad").toSnapshot(), calling_call_id: "7", position_under_calling_call: "two" })],
  ] as const) {
    const { env, sent } = make_dev_log_service();
    const { state, waited_for } = make_state();
    const object = new WrappedSituation(state, env) as unknown as SituationLikeDurableObject;
    let threw = "";
    let text = "";
    try {
      const headers: Record<string, string> = header_value === undefined ? {} : { [RECORDING_DOOR_HEADER_NAME]: header_value };
      text = await (await object.fetch(new Request("https://situation/accept_write", { method: "POST", body: "body", headers }))).text();
    } catch (error) {
      threw = String(error);
    }
    await Promise.all(waited_for);
    expect_that(
      `With ${description} the product still answers, runs with no recording, sends nothing and nothing throws`,
      threw === "" && text === "saved:body" && object.context_seen === "no recording" && object.seen_header === null && sent.length === 0,
      show({ threw, text, context: object.context_seen, header: object.seen_header, sent }),
    );
  }
  {
    const { env, sent } = make_dev_log_service();
    const { state } = make_state();
    const object = new WrappedSituation(state, env) as unknown as SituationLikeDurableObject;
    const used_up = new Request("https://situation/accept_write", { method: "POST", body: "body", headers: { [RECORDING_DOOR_HEADER_NAME]: wire_for(scratch_recording("scratch-door-used")) } });
    await used_up.text();
    let threw = "";
    try {
      await object.fetch(used_up).catch((error: unknown) => {
        threw = `product rejected: ${String(error)}`;
      });
    } catch (error) {
      threw = `door threw: ${String(error)}`;
    }
    expect_that(
      "A request whose body was already read does not make the door itself throw; it runs as it came and sends nothing",
      !threw.startsWith("door threw") && sent.length === 0,
      show({ threw, sent }),
    );
  }
  for (const [description, wire_context] of [["scratch", scratch_recording("scratch-door-down")], ["story", story_recording("rk-door-down")]] as const) {
    const { env } = make_dev_log_service(true);
    const { state, waited_for } = make_state();
    const object = new WrappedSituation(state, env) as unknown as SituationLikeDurableObject;
    let threw = "";
    let text = "";
    try {
      text = await (await object.fetch(new Request("https://situation/accept_write", { method: "POST", body: "body", headers: { [RECORDING_DOOR_HEADER_NAME]: wire_for(wire_context) } }))).text();
    } catch (error) {
      threw = String(error);
    }
    let rejected = "";
    for (const promise of waited_for) {
      await promise.catch((error: unknown) => {
        rejected = String(error);
      });
    }
    expect_that(
      `A ${description} wire while the dev log service is down: the product's answer is unchanged and nothing rejects`,
      threw === "" && text === "saved:body" && rejected === "",
      show({ threw, text, rejected }),
    );
  }

  console.log(failures.length === 0 ? "\nAll recording door checks passed." : `\n${failures.length} recording door check(s) failed.`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

await main();
