/**
 * DL11: calls of two programs hang in one tree, and their numbers follow tree order, whatever
 * order the lines arrive in. A call into another watched program enters through the recording
 * door under the calling call; the run store numbers the merged tree.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_calls_in_two_programs_hang_in_one_tree_and_numbers_follow_tree_order.ts
 */
import { DatabaseSync } from "node:sqlite";

import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { sql_over_a_node_sqlite_database } from "./support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import { Tier1RunStoreDurableObject } from "../../run_store/tier_1_run_store_durable_object";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  run_entered_program_with_the_recording_from_the_door,
  write_the_recording_door_value,
} from "../../dev_log_machinery/dev_log_runtime/recording_door";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

function a_line(over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "number" | "moment" | "call">): DevLogLineRow {
  return { program: "tree-program-", called_by: "0", position: "0", place: 0, time: 1, data: {}, ...over };
}

async function read_back_in_display_order(lines: DevLogLineRow[]): Promise<string[]> {
  const database = new DatabaseSync(":memory:");
  const object = new Tier1RunStoreDurableObject(
    {
      id: { name: "tree-row", toString: () => "tree-row" },
      storage: {
        sql: sql_over_a_node_sqlite_database(database),
        transactionSync: (work: () => void) => work(),
      },
    } as never,
    {},
  );
  const append = await object.fetch(
    new Request("https://run-store/append", {
      method: "POST",
      body: JSON.stringify({
        program: "tree-program-",
        part: "Gate",
        build: "tree-build",
        places: [],
        hangs_under: { call: "0", position: 0 },
        lines,
        values: [],
      }),
    }),
  );
  if (!append.ok) {
    throw new Error(`The run store refused the append: ${append.status}`);
  }
  const read = await object.fetch(
    new Request("https://run-store/read_after_display_number", {
      method: "POST",
      body: JSON.stringify({ display_number_n: 0 }),
    }),
  );
  const body = (await read.json()) as { lines: Array<{ call: string; moment: string }> };
  return body.lines.map((line) => `${line.call}:${line.moment}`);
}

async function main(): Promise<void> {
  const service = make_a_dev_log_service_that_stores_what_it_is_sent();
  const { rows } = await run_inside_a_scratch_recording(async () => {
    run_call_inside_its_frame(KINDS, 0, "the_first_call", undefined, false, () => [], () => {
      const wire = write_the_recording_door_value();
      return run_entered_program_with_the_recording_from_the_door(
        wire,
        {
          env: service.env,
          wait_until: undefined,
          known_secret_field_names_for_redaction: [],
          names_that_are_not_secrets: [],
        },
        () => {
          run_call_inside_its_frame(KINDS, 0, "entered_one", undefined, false, () => [], () => undefined);
          run_call_inside_its_frame(KINDS, 0, "entered_two", undefined, false, () => [], () => undefined);
        },
      );
    });
  }, service);
  const wentIn = rows.filter((row) => row.moment === "function_went_in");
  const first = wentIn.find((row) => row.called_by === "0");
  const entered = wentIn.filter((row) => row !== first);
  expect_that(
    "Both calls of the entered program hang under the calling call",
    entered.length === 2 && entered.every((row) => row.called_by === first?.call),
    wentIn.map((row) => `${row.call} by ${row.called_by}`).join(", "),
  );
  expect_that(
    "The two entered calls have different ids, numbered in the order they were made",
    entered.length === 2 &&
      entered[0]!.call !== entered[1]!.call &&
      Number(entered[0]!.call.split("-").pop()) < Number(entered[1]!.call.split("-").pop()),
    `${entered[0]?.call} then ${entered[1]?.call}`,
  );

  const inTreeOrder = [
    a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
    a_line({ number: 2, moment: "function_went_in", call: "2", called_by: "1", position: "1" }),
    a_line({ number: 3, moment: "function_came_out", call: "2", called_by: "1", position: "2" }),
    a_line({ number: 4, moment: "function_came_out", call: "1", position: "3" }),
  ];
  const shuffled = [inTreeOrder[2]!, inTreeOrder[3]!, inTreeOrder[0]!, inTreeOrder[1]!];
  const fromTreeOrder = await read_back_in_display_order(inTreeOrder);
  const fromShuffled = await read_back_in_display_order(shuffled);
  expect_that(
    "The display order is tree order, whatever order the lines arrive in",
    fromShuffled.join(",") === fromTreeOrder.join(",") &&
      fromTreeOrder.join(",") === "1:function_went_in,2:function_went_in,2:function_came_out,1:function_came_out",
    `tree ${fromTreeOrder.join(",")} shuffled ${fromShuffled.join(",")}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
