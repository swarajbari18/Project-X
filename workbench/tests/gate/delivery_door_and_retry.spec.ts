import { env } from "cloudflare:test";
import { describe, it } from "vitest";

// The gate's DEV_LOG_SERVICE binding is the named ReceiveDevLogLines entrypoint of this Worker.

import workbenchProgramWrangler from "../../workbench_program/wrangler.toml?raw";
import simulationWorkbenchProgramWrangler from "../../simulation_deploy/wrangler.simulation.workbench_program.toml?raw";
import gateVitestWrangler from "./wrangler_for_gate_vitest.toml?raw";
import registrarStoriesWrangler from "../../../situation_registrar/tests/stories/wrangler_for_registrar_stories.toml?raw";
import registrarWrangler from "../../../situation_registrar/wrangler.toml?raw";
import devLogServiceEntry from "../../dev_log_service/serve_dev_log_service_worker";
import { validate_batch_envelope_against_rules } from "../../dev_log_service/validate_batch_envelope_against_rules";
import { switch_the_door_fault_for_one_gate_row } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { switch_the_saved_ledger_fault_for_one_gate_row } from "../../dev_log_service/receive_dev_log_batch_from_watched_worker";
import {
  a_whole_delivery,
  call_a_binding_like_receiver_with_a_forged_door_header,
  push_a_two_delivery_batch_with_a_service_that_fails_twice,
  RECORDING_DOOR_HEADER,
  words_of_the_requests,
  type OneRequestTheServiceReceived,
  type RetryRun,
} from "./delivery_door_and_retry";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

describe("the delivery door and retrying", () => {
  it("T14: a delivery posted to the open port is 404 and nothing is stored", async () => {
    const answer = await devLogServiceEntry.fetch(
      new Request("https://the-open-port.test/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(a_whole_delivery()),
      }),
    );
    if (answer.status !== 404) {
      throw new Error(`The open address must answer 404 to a delivery; got ${answer.status}.`);
    }
    const id = env.RUN_STORE.idFromName("temporary-run-for-the-door-row");
    const stub = env.RUN_STORE.get(id);
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      body: JSON.stringify({ display_number_n: 0 }),
    });
    const body = (await read.json()) as { lines: unknown[] };
    if (body.lines.length !== 0) {
      throw new Error(`Nothing may be stored by the open address; stored ${body.lines.length}.`);
    }
  });

  it("an unknown or malformed workbench operation through the private door answers 400", async () => {
    const unknown = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service/", {
        method: "POST",
        body: JSON.stringify({ operation: "not_a_real_workbench_operation" }),
      }),
    );
    if (unknown.status !== 400) {
      throw new Error(`An unknown operation must answer 400 behind the door; got ${unknown.status}.`);
    }
    const malformed = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service/", {
        method: "POST",
        body: JSON.stringify({ operation: "scratch_delete_bucket" }),
      }),
    );
    if (malformed.status !== 400) {
      throw new Error(`A malformed operation must answer 400 behind the door; got ${malformed.status}.`);
    }
  });

  it("10.2-private-door: every DEV_LOG_SERVICE binding names the private entrypoint, and a delivery through it is accepted", async () => {
    const wranglerFiles: Array<[string, string]> = [
      ["workbench/workbench_program/wrangler.toml", workbenchProgramWrangler],
      ["workbench/simulation_deploy/wrangler.simulation.workbench_program.toml", simulationWorkbenchProgramWrangler],
      ["workbench/tests/gate/wrangler_for_gate_vitest.toml", gateVitestWrangler],
      ["situation_registrar/tests/stories/wrangler_for_registrar_stories.toml", registrarStoriesWrangler],
      ["situation_registrar/wrangler.toml", registrarWrangler],
    ];
    let declarations = 0;
    for (const [name, text] of wranglerFiles) {
      for (const block of text.split("[[services]]").slice(1)) {
        if (!/binding = "DEV_LOG_SERVICE"/.test(block)) {
          continue;
        }
        declarations += 1;
        if (!/entrypoint = "ReceiveDevLogLines"/.test(block)) {
          throw new Error(`${name}: the DEV_LOG_SERVICE binding must set entrypoint = "ReceiveDevLogLines".`);
        }
      }
    }
    if (declarations !== 5) {
      throw new Error(`five wrangler files declare DEV_LOG_SERVICE; found ${declarations} declarations.`);
    }
    // A delivery through the real binding reaches the named entrypoint and is accepted.
    const answer = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(a_whole_delivery()),
      }),
    );
    if (!answer.ok) {
      throw new Error(`A delivery through the private door must be accepted; got ${answer.status}.`);
    }
    const body = (await answer.json()) as { accepted_line_count?: number };
    if (typeof body.accepted_line_count !== "number") {
      throw new Error("The private door must answer with an accepted line count.");
    }
  });

  it("10.2-scratch-key-not-saved in process: a temporary run's key is in no saved state in the run store, and a kept run's key is", async () => {
    const watchKey = "scratch-key-that-must-not-be-saved";
    const delivery = a_whole_delivery();
    const scratchDelivery = {
      ...delivery,
      recording: { ...delivery.recording, ephemeral_watch_key_for_tier_2: watchKey },
    };
    const sent = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(scratchDelivery),
      }),
    );
    if (!sent.ok) {
      throw new Error(`The scratch delivery must be accepted; got ${sent.status}.`);
    }
    // Its lines are in the temporary buffer, not in a saved run.
    const readFromBuffer = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operation: "scratch_read_lines_after_display_number",
          ephemeral_watch_key: watchKey,
          after_display_number: 0,
        }),
      }),
    );
    const bufferBody = (await readFromBuffer.json()) as { lines: unknown[] };
    if (bufferBody.lines.length !== 1) {
      throw new Error(`The scratch delivery's line must be in the temporary buffer; got ${bufferBody.lines.length}.`);
    }
    // Close the tab.
    const deleted = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ operation: "scratch_delete_bucket", ephemeral_watch_key: watchKey }),
      }),
    );
    if (!deleted.ok) {
      throw new Error(`Closing the scratch tab must succeed; got ${deleted.status}.`);
    }
    const assert_no_saved_state_for = async (key: string): Promise<void> => {
      const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(key));
      const read = await stub.fetch("https://run-store/read_after_display_number", {
        method: "POST",
        body: JSON.stringify({ display_number_n: 0 }),
      });
      const body = (await read.json()) as { lines: unknown[] };
      if (body.lines.length !== 0) {
        throw new Error(`A temporary run's key must be in no saved state; ${key} holds ${body.lines.length} line(s).`);
      }
    };
    await assert_no_saved_state_for(watchKey);
    // The contrast that proves the check can fail: a kept run's key does hold saved lines.
    const keptKey = "kept-run-for-the-contrast";
    const keptDelivery = {
      ...delivery,
      recording: {
        ...delivery.recording,
        which_watched_recording_tier: "tier_1" as const,
        recording_key_for_tier_1: keptKey,
        ephemeral_watch_key_for_tier_2: "",
        thing_name_for_home_row: "the contrast story",
        attempt_number_for_thing: 1,
        trigger_words_for_temporary_run: "",
      },
    };
    const keptSent = await env.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(keptDelivery),
      }),
    );
    if (!keptSent.ok) {
      throw new Error(`The kept delivery must be accepted; got ${keptSent.status}.`);
    }
    let theContrastFailed = false;
    try {
      await assert_no_saved_state_for(keptKey);
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "A temporary run's key must be in no saved state;",
      ]);
      theContrastFailed = true;
    }
    if (!theContrastFailed) {
      throw new Error("The check must fail for a kept run's key, or it proves nothing.");
    }
    // The broken version: the product with the fault that saves the scratch key switched on.
    const faultKey = "scratch-key-saved-by-the-fault";
    switch_the_saved_ledger_fault_for_one_gate_row("keep_the_scratch_key_in_the_ledger");
    try {
      const faultDelivery = {
        ...delivery,
        recording: { ...delivery.recording, ephemeral_watch_key_for_tier_2: faultKey },
      };
      await env.DEV_LOG_SERVICE.fetch(
        new Request("https://dev-log-service.internal/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(faultDelivery),
        }),
      );
      let theBrokenVersionFailed = false;
      try {
        await assert_no_saved_state_for(faultKey);
      } catch (error) {
        count_the_broken_version_failed_only_by_the_rows_own_words(error, [
          "A temporary run's key must be in no saved state;",
        ]);
        theBrokenVersionFailed = true;
      }
      if (!theBrokenVersionFailed) {
        throw new Error("The broken version that saves the scratch key passed, so the check proves nothing.");
      }
    } finally {
      switch_the_saved_ledger_fault_for_one_gate_row("none");
    }
  });

  it("T15: a forged door value from outside is removed", () => {
    const assert_the_forged_value_is_gone = (received: Request): void => {
      if (received.headers.get(RECORDING_DOOR_HEADER) === "forged") {
        throw new Error("The forged door value passed through.");
      }
    };
    // With a recording the real wire replaces it; with none it is removed and nothing is written.
    assert_the_forged_value_is_gone(call_a_binding_like_receiver_with_a_forged_door_header());
    assert_the_forged_value_is_gone(
      call_a_binding_like_receiver_with_a_forged_door_header({ open_a_recording: false }),
    );
    // The broken version: the product with the removal switched off keeps the forged value.
    let theBrokenVersionFailed = false;
    switch_the_door_fault_for_one_gate_row("keep_the_forged_door_value");
    try {
      assert_the_forged_value_is_gone(
        call_a_binding_like_receiver_with_a_forged_door_header({ open_a_recording: false }),
      );
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "The forged door value passed through.",
      ]);
      theBrokenVersionFailed = true;
    } finally {
      switch_the_door_fault_for_one_gate_row("none");
    }
    if (!theBrokenVersionFailed) {
      throw new Error("The broken version that keeps the forged value passed, so the check proves nothing.");
    }
  });

  it("a delivery missing one of its required fields is refused, not accepted", () => {
    const complete = a_whole_delivery();
    if (!validate_batch_envelope_against_rules(complete).ok) {
      throw new Error("A complete delivery must be accepted.");
    }
    for (const field of ["build", "part", "program", "hangs_under", "delivery_number"] as const) {
      const missing = { ...a_whole_delivery() } as unknown as Record<string, unknown>;
      delete missing[field];
      const answer = validate_batch_envelope_against_rules(missing as never);
      if (answer.ok) {
        throw new Error(`A delivery missing ${field} must be refused.`);
      }
      // The broken version: the same validator with the requirements switched off, which is
      // what it did before this check. It must accept the delivery, or the flip proves nothing.
      const brokenAnswer = validate_batch_envelope_against_rules(missing as never, {
        whether_the_required_delivery_fields_are_required: false,
      });
      if (!brokenAnswer.ok) {
        throw new Error(`The broken validator must accept a delivery missing ${field}, or the check proves nothing.`);
      }
    }
  });

  it("10.2-drop-after-retry: a failed delivery is sent exactly twice, then dropped, and the next delivery is still sent in order", async () => {
    const sends_of_each_delivery = (run: RetryRun): Map<number, OneRequestTheServiceReceived[]> => {
      const sends = new Map<number, OneRequestTheServiceReceived[]>();
      for (const request of run.requests) {
        sends.set(request.delivery_number, [...(sends.get(request.delivery_number) ?? []), request]);
      }
      return sends;
    };
    const assert_it_was_sent_twice_then_dropped_and_the_next_sent = (run: RetryRun): void => {
      const sends = sends_of_each_delivery(run);
      const delivery_numbers = [...sends.keys()];
      if (delivery_numbers.length < 2) {
        throw new Error(
          `The batch must really be sent as two deliveries, or nothing proves the next one is still sent; the service received ${delivery_numbers.length} delivery number(s): ${words_of_the_requests(run)}.`,
        );
      }
      const [first_number, second_number] = delivery_numbers as [number, number];
      const first_sends = sends.get(first_number)!;
      if (first_sends.length !== 2) {
        throw new Error(
          `A delivery the service failed twice must be sent exactly twice, then dropped; delivery ${first_number} was sent ${first_sends.length} time(s): ${words_of_the_requests(run)}.`,
        );
      }
      if (first_sends.some((request) => request.whether_accepted)) {
        throw new Error(`The failed delivery must be dropped, not accepted: ${words_of_the_requests(run)}.`);
      }
      if (run.given_up_line_numbers.join(", ") !== first_sends[0]!.line_numbers.join(", ")) {
        throw new Error(
          `The dropped delivery's lines must be reported as given up (${first_sends[0]!.line_numbers.join(", ")}); got ${run.given_up_line_numbers.join(", ") || "none"}: ${words_of_the_requests(run)}.`,
        );
      }
      const second_sends = sends.get(second_number)!;
      if (second_sends.length !== 1 || !second_sends[0]!.whether_accepted) {
        throw new Error(
          `The next delivery must still be sent, once and accepted, after the dropped one; delivery ${second_number} was sent ${second_sends.length} time(s): ${words_of_the_requests(run)}.`,
        );
      }
      if (run.requests.indexOf(second_sends[0]!) < run.requests.indexOf(first_sends[1]!)) {
        throw new Error(`The next delivery must be sent after the dropped one, in order: ${words_of_the_requests(run)}.`);
      }
      if (run.accepted_line_numbers.join(", ") !== second_sends[0]!.line_numbers.join(", ")) {
        throw new Error(
          `Only the next delivery's lines must be accepted (${second_sends[0]!.line_numbers.join(", ")}); got ${run.accepted_line_numbers.join(", ") || "none"}.`,
        );
      }
    };
    const theRun = await push_a_two_delivery_batch_with_a_service_that_fails_twice();
    console.log(`the requests the service received: ${words_of_the_requests(theRun)}`);
    assert_it_was_sent_twice_then_dropped_and_the_next_sent(theRun);
    // The broken version: the product with a third try switched on; the failed delivery is sent a third time.
    let theBrokenVersionFailedWith: string | undefined;
    try {
      assert_it_was_sent_twice_then_dropped_and_the_next_sent(
        await push_a_two_delivery_batch_with_a_service_that_fails_twice({ most_tries_per_delivery: 3 }),
      );
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "A delivery the service failed twice must be sent exactly twice, then dropped;",
      ]);
      theBrokenVersionFailedWith = error instanceof Error ? error.message : String(error);
    }
    if (theBrokenVersionFailedWith === undefined) {
      throw new Error("The broken third try passed, so the check proves nothing.");
    }
    console.log(`the broken third try failed with: ${theBrokenVersionFailedWith}`);
  });
});
