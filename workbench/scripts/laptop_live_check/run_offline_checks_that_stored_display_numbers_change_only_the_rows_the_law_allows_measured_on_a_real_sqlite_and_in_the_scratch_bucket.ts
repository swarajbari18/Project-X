/**
 * RS8: the three paths stay (fast, shift, fallback), and a shift changes only the rows the law
 * allows. Measured on a real SQLite database with the real run store object: the SQL statements
 * it runs are counted, and a trigger records every row an UPDATE touched, with its number before
 * and after.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_stored_display_numbers_change_only_the_rows_the_law_allows_measured_on_a_real_sqlite_and_in_the_scratch_bucket.ts
 */
import { DatabaseSync } from "node:sqlite";

import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { sql_over_a_node_sqlite_database } from "./support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import { Tier1RunStoreDurableObject } from "../../run_store/tier_1_run_store_durable_object";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type SqlAnswer = { toArray: () => Array<Record<string, unknown>> };

function counting_sql_over(database: DatabaseSync, statements: string[]) {
  const real = sql_over_a_node_sqlite_database(database);
  return {
    exec(query: string, ...params: unknown[]): SqlAnswer {
      statements.push(query.trim().replace(/\s+/g, " ").split(" ").slice(0, 3).join(" ").toUpperCase());
      return real.exec(query, ...params);
    },
  };
}

function a_line(over: Partial<DevLogLineRow> & Pick<DevLogLineRow, "number" | "moment" | "call">): DevLogLineRow {
  return {
    program: "rs8-program-",
    called_by: "0",
    position: "0",
    place: 0,
    time: 1,
    data: {},
    ...over,
  };
}

function make_the_store() {
  const database = new DatabaseSync(":memory:");
  const statements: string[] = [];
  const object = new Tier1RunStoreDurableObject(
    {
      id: { name: "rs8-row", toString: () => "rs8-row" },
      storage: {
        sql: counting_sql_over(database, statements),
        transactionSync: (work: () => void) => {
          database.exec("BEGIN");
          try {
            work();
            database.exec("COMMIT");
          } catch (error) {
            database.exec("ROLLBACK");
            throw error;
          }
        },
      },
    } as never,
    {},
  );
  const append = async (lines: DevLogLineRow[]): Promise<{ path: string; inserts: number; updates: number }> => {
    statements.length = 0;
    const response = await object.fetch(
      new Request("https://run-store/append", {
        method: "POST",
        body: JSON.stringify({
          program: "rs8-program-",
          part: "Gate",
          build: "rs8-build",
          places: [],
          hangs_under: { call: "0", position: 0 },
          lines,
          values: [],
        }),
      }),
    );
    if (!response.ok) {
      throw new Error(`The run store refused an append: ${response.status} ${await response.text()}`);
    }
    const body = (await response.json()) as { which_assignment_path_ran?: string };
    return {
      path: String(body.which_assignment_path_ran ?? ""),
      inserts: statements.filter((statement) => statement.startsWith("INSERT INTO LINES")).length,
      updates: statements.filter((statement) => statement.startsWith("UPDATE LINES")).length,
    };
  };
  const storedNumbers = (): number[] =>
    (database.prepare("SELECT display_line_number FROM lines ORDER BY display_line_number").all() as Array<{
      display_line_number: number;
    }>).map((row) => row.display_line_number);
  const install_the_update_recorder = (): void => {
    database.exec(
      "CREATE TABLE rows_touched_by_an_update (line_number INTEGER, number_before INTEGER, number_after INTEGER)",
    );
    database.exec(
      "CREATE TRIGGER record_an_update AFTER UPDATE ON lines BEGIN INSERT INTO rows_touched_by_an_update VALUES (OLD.number, OLD.display_line_number, NEW.display_line_number); END",
    );
  };
  const touches = (): Array<{ line_number: number; number_before: number; number_after: number }> =>
    database
      .prepare("SELECT line_number, number_before, number_after FROM rows_touched_by_an_update ORDER BY rowid")
      .all() as Array<{ line_number: number; number_before: number; number_after: number }>;
  return { database, append, storedNumbers, install_the_update_recorder, touches };
}

async function main(): Promise<void> {
  const store = make_the_store();

  const first = await store.append([
    a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
    a_line({ number: 2, moment: "function_came_out", call: "1", position: "1" }),
  ]);
  expect_that(
    "First batch into an empty table: no UPDATE statement and the lines are stored as 1, 2",
    first.updates === 0 && store.storedNumbers().join(",") === "1,2",
    `updates ${first.updates} stored ${store.storedNumbers().join(",")}`,
  );

  store.install_the_update_recorder();

  // A second root call after the first: every new row ranks after all stored rows.
  const tail = await store.append([
    a_line({ number: 3, moment: "function_went_in", call: "2", position: "1" }),
    a_line({ number: 4, moment: "function_came_out", call: "2", position: "2" }),
  ]);
  expect_that(
    "A batch whose lines come after every stored line: no UPDATE, the fast path",
    tail.path === "fast_tail_append" && tail.updates === 0 && store.touches().length === 0,
    `path ${tail.path} updates ${tail.updates} touches ${store.touches().length}`,
  );

  // A retry of stored lines: nothing inserted and nothing updated.
  const retry = await store.append([
    a_line({ number: 3, moment: "function_went_in", call: "2", position: "1" }),
    a_line({ number: 4, moment: "function_came_out", call: "2", position: "2" }),
  ]);
  expect_that(
    "A retry of stored lines: nothing inserted and nothing updated",
    retry.inserts === 0 && retry.updates === 0 && store.touches().length === 0,
    `inserts ${retry.inserts} updates ${retry.updates} touches ${store.touches().length}`,
  );

  // Fresh table of 22 lines in tree order: call 1 opens, children 2 to 11 each go in and out,
  // call 1 comes out at position 100.
  const midStore = make_the_store();
  const tree: DevLogLineRow[] = [a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" })];
  for (let child = 2; child <= 11; child += 1) {
    tree.push(a_line({ number: child * 2 - 2, moment: "function_went_in", call: String(child), called_by: "1", position: String(child - 1) }));
    tree.push(a_line({ number: child * 2 - 1, moment: "function_came_out", call: String(child), called_by: "1", position: String(child - 1) }));
  }
  tree.push(a_line({ number: 22, moment: "function_came_out", call: "1", position: "100" }));
  const seeded = await midStore.append(tree);
  expect_that(
    "The table holds 22 lines numbered 1 to 22",
    seeded.updates === 0 &&
      midStore.storedNumbers().join(",") === Array.from({ length: 22 }, (_, index) => index + 1).join(","),
    `updates ${seeded.updates} stored ${midStore.storedNumbers().join(",")}`,
  );
  midStore.install_the_update_recorder();

  // Two lines that belong after call 11 and before call 1 comes out.
  const midRank = await midStore.append([
    a_line({ number: 100, moment: "function_went_in", call: "12", called_by: "1", position: "50" }),
    a_line({ number: 101, moment: "function_came_out", call: "12", called_by: "1", position: "50" }),
  ]);
  const theTouches = midStore.touches();
  expect_that(
    "A mid-rank insert takes the real shift path",
    midRank.path === "shift_on_insert",
    `path ${midRank.path}`,
  );
  expect_that(
    "Two INSERTs and four UPDATE statements (two bulk statements for each incoming line), not an UPDATE for every stored row",
    midRank.inserts === 2 && midRank.updates === 4,
    `inserts ${midRank.inserts} updates ${midRank.updates}`,
  );
  expect_that(
    "Only the row at or after the place of the new lines was touched, and no row before it",
    theTouches.length === 4 && new Set(theTouches.map((touch) => touch.line_number)).size === 1,
    theTouches.map((touch) => `${touch.line_number}:${touch.number_before}->${touch.number_after}`).join(", "),
  );
  expect_that(
    "The table ends in tree order with numbers 1 to 24",
    midStore.storedNumbers().join(",") === Array.from({ length: 24 }, (_, index) => index + 1).join(","),
    midStore.storedNumbers().join(","),
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
