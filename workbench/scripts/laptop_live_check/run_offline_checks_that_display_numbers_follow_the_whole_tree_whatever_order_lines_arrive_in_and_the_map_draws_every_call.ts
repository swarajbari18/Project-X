/**
 * DL11: display numbers follow the whole tree, whatever order the lines arrive in, and the map
 * draws every call. The same four lines are appended in several orders; each run store ends in
 * the same tree order, and the map built from it has one box for every call.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_display_numbers_follow_the_whole_tree_whatever_order_lines_arrive_in_and_the_map_draws_every_call.ts
 */
import { DatabaseSync } from "node:sqlite";

import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { sql_over_a_node_sqlite_database } from "./support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import { Tier1RunStoreDurableObject } from "../../run_store/tier_1_run_store_durable_object";
import { read_recorded_run_from_dev_log_lines } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

function a_line(over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "number" | "moment" | "call">): DevLogLineRow {
  return { program: "order-program-", called_by: "0", position: "0", place: 0, time: 1, data: {}, ...over };
}

const fourLines: DevLogLineRow[] = [
  a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
  a_line({ number: 2, moment: "function_went_in", call: "2", called_by: "1", position: "1" }),
  a_line({ number: 3, moment: "function_came_out", call: "2", called_by: "1", position: "2" }),
  a_line({ number: 4, moment: "function_came_out", call: "1", position: "3" }),
];

async function read_back_in_display_order(lines: DevLogLineRow[]): Promise<{
  order: string[];
  boxes: string[];
  steps: number;
}> {
  const database = new DatabaseSync(":memory:");
  const object = new Tier1RunStoreDurableObject(
    {
      id: { name: "order-row", toString: () => "order-row" },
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
        program: "order-program-",
        part: "Gate",
        build: "order-build",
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
  const body = (await read.json()) as {
    lines: Array<{ call: string; moment: string; display_line_number: number }>;
  };
  const ordered = [...body.lines].sort((left, right) => left.display_line_number - right.display_line_number);
  const run = read_recorded_run_from_dev_log_lines(
    ordered.map((line) => ({
      call: line.call,
      moment: line.moment,
      display_line_number: line.display_line_number,
    })),
  );
  return {
    order: ordered.map((line) => `${line.call}:${line.moment}`),
    boxes: run.calls_in_tree_order.map((call) => call.call_id),
    steps: run.steps.length,
  };
}

async function main(): Promise<void> {
  const theExpectedOrder = "1:function_went_in,2:function_went_in,2:function_came_out,1:function_came_out";
  const orders: Array<[string, DevLogLineRow[]]> = [
    ["as made", fourLines],
    ["reversed", [...fourLines].reverse()],
    ["children first", [fourLines[1]!, fourLines[2]!, fourLines[0]!, fourLines[3]!]],
    ["the opening last of its children", [fourLines[2]!, fourLines[0]!, fourLines[1]!, fourLines[3]!]],
  ];
  for (const [words, lines] of orders) {
    const readBack = await read_back_in_display_order(lines);
    expect_that(
      `Arriving ${words}: the stored display order is tree order`,
      readBack.order.join(",") === theExpectedOrder,
      readBack.order.join(","),
    );
    expect_that(
      `Arriving ${words}: the map draws every call`,
      readBack.boxes.join(",") === "1,2" && readBack.steps === 4,
      `boxes ${readBack.boxes.join(",")} steps ${readBack.steps}`,
    );
  }

  finish_the_check_and_set_the_exit_code();
}

await main();
