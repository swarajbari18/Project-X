/**
 * Offline checks on how the stored display numbers change when lines arrive.
 *
 * The rule under check: a batch whose lines all come after every stored line leaves every stored
 * row alone (no UPDATE at all); a batch with a line that belongs in the middle moves only the
 * rows at or after the place of that line, with the two bulk statements per incoming line and an
 * INSERT in the same transaction; a batch that changes the order of rows already numbered
 * renumbers only the rows whose number really changes, in two phases.
 *
 * What is observed, not reported by the code under test:
 *  - the real writer runs against a real SQLite database (node:sqlite) with the real table
 *    (UNIQUE display_line_number included);
 *  - every statement the writer sends is recorded as text before SQLite runs it (UPDATE, INSERT,
 *    SELECT), with the number of rows SQLite says it changed;
 *  - a trigger inside SQLite writes one log row for every row any UPDATE touches, with the number
 *    before and after, so the rows really touched are read from the database, not counted by the
 *    writer. An UPDATE that sets a row to the number it already has is still logged;
 *  - the stored numbers and the order of the stored lines are read back from the table and
 *    compared with the order written out by hand below;
 *  - for the scratch bucket (the in-memory twin), the row objects held before a batch are compared
 *    by identity with the row objects held after it: a row that must not change must still be the
 *    very same object with the same number.
 * The label `which_assignment_path_ran` is never used as evidence.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_stored_display_numbers_change_only_the_rows_the_law_allows_measured_on_a_real_sqlite_and_in_the_scratch_bucket.ts
 */
import { DatabaseSync } from "node:sqlite";

import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  append_tier_2_line_rows_to_ephemeral_bucket,
  delete_ephemeral_scratch_bucket_map_entry,
  read_ephemeral_bucket_rows_internal,
} from "../../dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket";
import { append_tier_1_line_rows_to_sqlite } from "../../run_store/append_tier_1_line_rows_to_sqlite";
import { ensure_run_store_sqlite_schema_ready } from "../../run_store/initialize_run_store_sqlite_schema";
import { expect_that, finish_the_check_and_set_the_exit_code } from "./support_for_offline_checks_that_run_instrumented_samples";

/* ---------- the lines ---------- */

function a_line(
  id: string,
  call: string,
  called_by: string,
  position: number,
  moment: "function_went_in" | "function_came_out" | "changed",
  where = "10",
): DevLogLineRow {
  return {
    run: "a_recording",
    call,
    called_by,
    position: String(position),
    part: "Sample Part",
    where,
    moment,
    logical_line_id: id,
    fragment_index: 0,
    fragment_count: 1,
    payload: { name: `call_${call}` },
  };
}

const went_in = (call: string, called_by: string, position: number) => a_line(`${call}_went_in`, call, called_by, position, "function_went_in");
const came_out = (call: string, called_by: string, position: number) => a_line(`${call}_came_out`, call, called_by, position, "function_came_out");

/** Call 1 with ten calls inside it (2 to 11), each going in and coming out: 22 lines in tree order. */
function call_one_with_ten_calls_inside(): DevLogLineRow[] {
  const lines: DevLogLineRow[] = [went_in("1", "0", 0)];
  for (let call = 2; call <= 11; call += 1) {
    lines.push(went_in(String(call), "1", call), came_out(String(call), "1", call));
  }
  lines.push(came_out("1", "0", 0));
  return lines;
}

const order_of_call_one_with_ten_calls_inside = [
  "1_went_in",
  ...Array.from({ length: 10 }, (_, index) => [`${index + 2}_went_in`, `${index + 2}_came_out`]).flat(),
  "1_came_out",
];

/* ---------- a real SQLite, with every statement and every touched row recorded ---------- */

type StatementSeen = {
  kind: string;
  rows_changed: number;
  text: string;
  params: unknown[];
  inside_the_transaction: boolean;
};

const one_line = (query: string) => query.replace(/\s+/g, " ").trim();

function make_a_real_sqlite_run_store() {
  const database = new DatabaseSync(":memory:");
  const statements: StatementSeen[] = [];
  let inside_the_transaction = false;
  const sql = {
    exec(query: string, ...params: unknown[]) {
      const kind = query.trim().split(/\s+/)[0]!.toUpperCase();
      const statement = database.prepare(query);
      if (kind === "SELECT") {
        const rows = statement.all(...(params as never[])) as Array<Record<string, unknown>>;
        statements.push({ kind, rows_changed: 0, text: one_line(query), params, inside_the_transaction });
        return { toArray: () => rows };
      }
      const result = statement.run(...(params as never[]));
      statements.push({ kind, rows_changed: Number(result.changes), text: one_line(query), params, inside_the_transaction });
      return { toArray: () => [] as Array<Record<string, unknown>> };
    },
  };
  const storage = {
    transactionSync(work: () => void) {
      database.exec("BEGIN");
      inside_the_transaction = true;
      try {
        work();
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      } finally {
        inside_the_transaction = false;
      }
    },
  };
  ensure_run_store_sqlite_schema_ready(sql);
  database.exec(`
    CREATE TABLE rows_touched_by_an_update (
      logical_line_id TEXT NOT NULL,
      number_before INTEGER NOT NULL,
      number_after INTEGER NOT NULL
    );
    CREATE TRIGGER log_every_row_an_update_touches
    AFTER UPDATE ON tier_1_dev_log_lines
    BEGIN
      INSERT INTO rows_touched_by_an_update (logical_line_id, number_before, number_after)
      VALUES (OLD.logical_line_id, OLD.display_line_number, NEW.display_line_number);
    END;
  `);
  return { database, sql, storage, statements };
}

type RealRunStore = ReturnType<typeof make_a_real_sqlite_run_store>;

function append_a_batch(store: RealRunStore, lines: DevLogLineRow[]) {
  store.statements.length = 0;
  store.database.exec("DELETE FROM rows_touched_by_an_update");
  append_tier_1_line_rows_to_sqlite(store.sql, store.storage, "a_recording", lines);
  const touched = store.database
    .prepare("SELECT logical_line_id, number_before, number_after FROM rows_touched_by_an_update ORDER BY rowid")
    .all() as Array<{ logical_line_id: string; number_before: number; number_after: number }>;
  return {
    statements_seen: [...store.statements],
    update_statements: store.statements.filter((statement) => statement.kind === "UPDATE").length,
    insert_statements: store.statements.filter((statement) => statement.kind === "INSERT").length,
    rows_changed_by_updates: store.statements
      .filter((statement) => statement.kind === "UPDATE")
      .reduce((sum, statement) => sum + statement.rows_changed, 0),
    touched,
    touched_ids: [...new Set(touched.map((row) => row.logical_line_id))].sort(),
  };
}

/** What one batch did, short enough to read when a check fails. */
function summary_of(batch: ReturnType<typeof append_a_batch>) {
  return {
    update_statements: batch.update_statements,
    insert_statements: batch.insert_statements,
    rows_changed_by_updates: batch.rows_changed_by_updates,
    row_touches: batch.touched.length,
    different_rows_touched: batch.touched_ids.length,
  };
}

function read_the_stored_order(store: RealRunStore): Array<{ id: string; number: number }> {
  return (
    store.database
      .prepare("SELECT logical_line_id AS id, display_line_number AS number FROM tier_1_dev_log_lines ORDER BY display_line_number")
      .all() as Array<{ id: string; number: number }>
  );
}

const as_text = (value: unknown) => JSON.stringify(value);
const ids_in = (order: Array<{ id: string }>) => order.map((row) => row.id);
const numbers_are_one_to_n = (order: Array<{ number: number }>) => order.every((row, index) => row.number === index + 1);

/* ---------- the real SQLite: a batch that comes after everything ---------- */
{
  const store = make_a_real_sqlite_run_store();
  const first = append_a_batch(store, [went_in("1", "0", 0), a_line("1_changed", "1", "0", 0, "changed", "5")]);
  expect_that(
    "Real SQLite, first batch into an empty table: no UPDATE statement and no row touched by an UPDATE; the lines are stored as 1, 2",
    first.update_statements === 0 && first.touched.length === 0 && as_text(read_the_stored_order(store)) === as_text([{ id: "1_went_in", number: 1 }, { id: "1_changed", number: 2 }]),
    as_text({ ...summary_of(first), stored: read_the_stored_order(store) }),
  );
  const second = append_a_batch(store, [came_out("1", "0", 0)]);
  expect_that(
    "Real SQLite, a batch whose line comes after every stored line (call 1 comes out): zero UPDATE statements, zero rows touched by an UPDATE, one INSERT, stored as 1, 2, 3",
    second.update_statements === 0 &&
      second.touched.length === 0 &&
      second.insert_statements === 1 &&
      as_text(ids_in(read_the_stored_order(store))) === as_text(["1_went_in", "1_changed", "1_came_out"]) &&
      numbers_are_one_to_n(read_the_stored_order(store)),
    as_text({ ...summary_of(second), stored: read_the_stored_order(store) }),
  );
  const third = append_a_batch(store, [went_in("2", "0", 0), came_out("2", "0", 0)]);
  expect_that(
    "Real SQLite, a second root call after the first: zero UPDATE statements, zero rows touched, two INSERTs, stored as 1 to 5 in tree order",
    third.update_statements === 0 &&
      third.touched.length === 0 &&
      third.insert_statements === 2 &&
      as_text(ids_in(read_the_stored_order(store))) === as_text(["1_went_in", "1_changed", "1_came_out", "2_went_in", "2_came_out"]) &&
      numbers_are_one_to_n(read_the_stored_order(store)),
    as_text({ ...summary_of(third), stored: read_the_stored_order(store) }),
  );
  const again = append_a_batch(store, [went_in("2", "0", 0)]);
  expect_that(
    "Real SQLite, a batch that holds only a line already stored (a retry): nothing inserted and nothing updated",
    again.update_statements === 0 && again.insert_statements === 0 && again.touched.length === 0 && read_the_stored_order(store).length === 5,
    as_text(summary_of(again)),
  );
}

/* ---------- the real SQLite: a line that belongs near the end ---------- */
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, call_one_with_ten_calls_inside());
  const before = read_the_stored_order(store);
  const batch = append_a_batch(store, [went_in("12", "1", 12), came_out("12", "1", 12)]);
  const after = read_the_stored_order(store);
  const expected_order = [...order_of_call_one_with_ten_calls_inside.slice(0, -1), "12_went_in", "12_came_out", "1_came_out"];
  const rows_below_the_place_are_the_same = before
    .filter((row) => row.number < 22)
    .every((row) => after.find((candidate) => candidate.id === row.id)?.number === row.number);
  expect_that(
    "Real SQLite, two lines (call 12 goes in and comes out) that belong after call 11 and before call 1 comes out, in a table of 22 lines: the table ends in tree order with numbers 1 to 24",
    as_text(ids_in(after)) === as_text(expected_order) && numbers_are_one_to_n(after) && before.length === 22,
    as_text(ids_in(after)),
  );
  expect_that(
    "Real SQLite, the same batch: two INSERTs and four UPDATE statements (two bulk statements for each of the two incoming lines), not an UPDATE for every stored row",
    batch.insert_statements === 2 && batch.update_statements === 4,
    `inserts ${batch.insert_statements}; updates ${batch.update_statements}`,
  );
  expect_that(
    "Real SQLite, the same batch: SQLite touched only the row that was at or after the place of the first new line (the row where call 1 comes out): four touches of that one row, and no other row; the 21 rows before the place keep their numbers",
    as_text(batch.touched_ids) === as_text(["1_came_out"]) &&
      batch.touched.length === 4 &&
      batch.rows_changed_by_updates === 4 &&
      rows_below_the_place_are_the_same &&
      after.find((row) => row.id === "1_came_out")?.number === 24 &&
      after.find((row) => row.id === "12_went_in")?.number === 22 &&
      after.find((row) => row.id === "12_came_out")?.number === 23,
    as_text(summary_of(batch)),
  );
  const writes = batch.statements_seen.filter((statement) => statement.kind !== "SELECT");
  const the_move_up = "UPDATE tier_1_dev_log_lines SET display_line_number = -(display_line_number + 1) WHERE display_line_number >= ?";
  const the_flip_back = "UPDATE tier_1_dev_log_lines SET display_line_number = -display_line_number WHERE display_line_number < 0";
  expect_that(
    "Real SQLite, the same batch: the statements sent, in order, are exactly: move-up for rank 22, flip-back, INSERT at 22, move-up for rank 23, flip-back, INSERT at 23 (the rank is the number the new line is stored under)",
    writes.length === 6 &&
      writes[0]!.text === the_move_up && as_text(writes[0]!.params) === as_text([22]) &&
      writes[1]!.text === the_flip_back && writes[1]!.params.length === 0 &&
      writes[2]!.kind === "INSERT" && writes[2]!.params[writes[2]!.params.length - 1] === 22 &&
      writes[3]!.text === the_move_up && as_text(writes[3]!.params) === as_text([23]) &&
      writes[4]!.text === the_flip_back &&
      writes[5]!.kind === "INSERT" && writes[5]!.params[writes[5]!.params.length - 1] === 23,
    as_text(writes.map((statement) => ({ text: statement.text.slice(0, 60), params: statement.params.slice(-1) }))),
  );
  expect_that(
    "Real SQLite, the same batch: every UPDATE and INSERT ran inside the one transaction the writer opened",
    writes.every((statement) => statement.inside_the_transaction),
    as_text(writes.map((statement) => statement.inside_the_transaction)),
  );
}

/* ---------- the real SQLite: a batch that fails half way leaves the table as it was ---------- */
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, call_one_with_ten_calls_inside());
  const before = read_the_stored_order(store);
  store.statements.length = 0;
  let message_of_the_failure = "";
  try {
    // The same line twice in one batch: the shift makes room, the first copy is stored, the second copy cannot be.
    append_tier_1_line_rows_to_sqlite(store.sql, store.storage, "a_recording", [
      went_in("12", "1", 12),
      came_out("12", "1", 12),
      went_in("12", "1", 12),
    ]);
  } catch (error) {
    message_of_the_failure = String((error as Error).message);
  }
  const updates_that_ran = store.statements.filter((statement) => statement.kind === "UPDATE").length;
  const after = read_the_stored_order(store);
  expect_that(
    "Real SQLite, a shifting batch that fails at its last INSERT (the same line twice): the writer throws, at least one UPDATE had already run, and afterwards the stored lines and numbers are exactly what they were before the batch",
    message_of_the_failure !== "" && updates_that_ran >= 1 && as_text(after) === as_text(before),
    as_text({ message_of_the_failure, updates_that_ran, rows_before: before.length, rows_after: after.length }),
  );
}

/* ---------- the real SQLite: a stored table with a hole in its numbers still ends in tree order ---------- */
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, call_one_with_ten_calls_inside());
  store.database.exec("DELETE FROM tier_1_dev_log_lines WHERE logical_line_id = '5_came_out'");
  const held_numbers_with_a_hole = read_the_stored_order(store).map((row) => row.number);
  append_a_batch(store, [went_in("12", "1", 12), came_out("12", "1", 12)]);
  const after = read_the_stored_order(store);
  const expected_order = order_of_call_one_with_ten_calls_inside
    .filter((id) => id !== "5_came_out")
    .flatMap((id) => (id === "1_came_out" ? ["12_went_in", "12_came_out", id] : [id]));
  expect_that(
    "Real SQLite, a stored table where one line (call 5 comes out) is missing so the stored numbers have a hole: after call 12 arrives the table is in tree order and the numbers are exactly 1 to 23",
    held_numbers_with_a_hole.includes(22) && !held_numbers_with_a_hole.includes(9) &&
      as_text(ids_in(after)) === as_text(expected_order) && numbers_are_one_to_n(after),
    as_text(ids_in(after)),
  );
}

/* ---------- the real SQLite: a line that belongs near the start ---------- */
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, call_one_with_ten_calls_inside());
  const batch = append_a_batch(store, [a_line("1_changed", "1", "0", 0, "changed", "7")]);
  const after = read_the_stored_order(store);
  const expected_order = ["1_went_in", "1_changed", ...order_of_call_one_with_ten_calls_inside.slice(1)];
  expect_that(
    "Real SQLite, one line written inside call 1 itself (it belongs right after call 1 goes in), in a table of 22 lines: the table ends in tree order with numbers 1 to 23",
    as_text(ids_in(after)) === as_text(expected_order) && numbers_are_one_to_n(after),
    as_text(ids_in(after)),
  );
  expect_that(
    "Real SQLite, the same batch: one INSERT and two UPDATE statements, each of the two touching the 21 rows at or after the place (42 touches), and the first line is never touched",
    batch.insert_statements === 1 &&
      batch.update_statements === 2 &&
      batch.touched.length === 42 &&
      batch.rows_changed_by_updates === 42 &&
      !batch.touched_ids.includes("1_went_in") &&
      batch.touched_ids.length === 21,
    as_text({ inserts: batch.insert_statements, updates: batch.update_statements, touches: batch.touched.length, ids: batch.touched_ids.length }),
  );
}

/* ---------- the real SQLite: a batch that changes the order of rows already numbered ---------- */
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, [went_in("1", "0", 0), came_out("1", "0", 0), went_in("6", "5", 1), went_in("7", "5", 2)]);
  const before = read_the_stored_order(store);
  const batch = append_a_batch(store, [went_in("5", "1", 1)]);
  const after = read_the_stored_order(store);
  expect_that(
    "Real SQLite, call 5 arrives after the calls it made (6 and 7 were stored with an unknown caller): the table ends in tree order, 1 goes in, 5 goes in, 6 goes in, 7 goes in, 1 comes out, numbers 1 to 5",
    as_text(ids_in(before)) === as_text(["1_went_in", "1_came_out", "6_went_in", "7_went_in"]) &&
      as_text(ids_in(after)) === as_text(["1_went_in", "5_went_in", "6_went_in", "7_went_in", "1_came_out"]) &&
      numbers_are_one_to_n(after),
    as_text({ before: ids_in(before), after: ids_in(after) }),
  );
  expect_that(
    "Real SQLite, the same batch: only the one row whose number really changes (the row where call 1 comes out, 2 to 5) is touched by an UPDATE, in two phases (two touches); rows 1 goes in, 6 goes in and 7 goes in are not touched",
    as_text(batch.touched_ids) === as_text(["1_came_out"]) &&
      batch.touched.length === 2 &&
      batch.update_statements === 2 &&
      batch.insert_statements === 1 &&
      batch.touched[batch.touched.length - 1]!.number_after === 5 &&
      batch.touched[0]!.number_before === 2,
    as_text({ ...summary_of(batch), touched_ids: batch.touched_ids }),
  );
}

/* ---------- the real SQLite: one batch of many lines that all belong near the start (shifting would touch more rows than the table holds) ---------- */
const ten_lines_written_inside_call_one = Array.from({ length: 10 }, (_, index) =>
  a_line(`c${index + 1}`, "1", "0", 0, "changed", String(index + 1)),
);
const order_after_ten_lines_inside_call_one = [
  "1_went_in",
  ...ten_lines_written_inside_call_one.map((line) => line.logical_line_id),
  ...order_of_call_one_with_ten_calls_inside.slice(1),
];
{
  const store = make_a_real_sqlite_run_store();
  append_a_batch(store, call_one_with_ten_calls_inside());
  const batch = append_a_batch(store, ten_lines_written_inside_call_one);
  const after = read_the_stored_order(store);
  expect_that(
    "Real SQLite, ten lines written inside call 1 in one batch, in a table of 22 lines: the table ends in tree order with numbers 1 to 32",
    as_text(ids_in(after)) === as_text(order_after_ten_lines_inside_call_one) && numbers_are_one_to_n(after),
    as_text(ids_in(after)),
  );
  expect_that(
    "Real SQLite, the same batch: ten INSERTs; the 21 stored rows after the first line are renumbered in two phases (21 touches, then one bulk statement over the same 21 rows: 22 UPDATE statements, 42 touches); the first line is never touched; shifting once for each of the ten lines (20 UPDATE statements touching about 400 rows) is not what runs",
    batch.insert_statements === 10 &&
      batch.update_statements === 22 &&
      batch.touched.length === 42 &&
      batch.touched_ids.length === 21 &&
      !batch.touched_ids.includes("1_went_in"),
    as_text(summary_of(batch)),
  );
}

/* ---------- the real SQLite: lines arriving in several batches end in the same order as one batch ---------- */
{
  const all_lines = [...call_one_with_ten_calls_inside(), went_in("12", "1", 12), came_out("12", "1", 12), a_line("1_changed", "1", "0", 0, "changed", "7")];
  const store_one_batch = make_a_real_sqlite_run_store();
  append_a_batch(store_one_batch, all_lines);
  const one_batch_order = ids_in(read_the_stored_order(store_one_batch));
  const store_reversed = make_a_real_sqlite_run_store();
  for (const line of [...all_lines].reverse()) {
    append_a_batch(store_reversed, [line]);
  }
  const store_in_pairs = make_a_real_sqlite_run_store();
  for (let start = 0; start < all_lines.length; start += 2) {
    append_a_batch(store_in_pairs, all_lines.slice(start, start + 2));
  }
  expect_that(
    "Real SQLite, 25 lines sent one at a time in reverse order, and in pairs in tree order, end in the same stored order and numbers 1 to 25 as the same lines sent in one batch",
    as_text(ids_in(read_the_stored_order(store_reversed))) === as_text(one_batch_order) &&
      as_text(ids_in(read_the_stored_order(store_in_pairs))) === as_text(one_batch_order) &&
      numbers_are_one_to_n(read_the_stored_order(store_reversed)) &&
      numbers_are_one_to_n(read_the_stored_order(store_in_pairs)) &&
      one_batch_order.length === 25,
    as_text({ one_batch_order, reversed: ids_in(read_the_stored_order(store_reversed)) }),
  );
}

/* ---------- the scratch bucket (in memory): the rows that must not change stay the very same objects ---------- */
function the_bucket_rows_by_id(key: string) {
  return new Map(read_ephemeral_bucket_rows_internal(key).map((row) => [row.logical_line_id, row]));
}
const bucket_order = (key: string) => read_ephemeral_bucket_rows_internal(key).map((row) => row.logical_line_id);
const bucket_numbers_are_one_to_n = (key: string) =>
  read_ephemeral_bucket_rows_internal(key).every((row, index) => row.display_line_number === index + 1);

{
  const key = "scratch_bucket_check_fast";
  delete_ephemeral_scratch_bucket_map_entry(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, [went_in("1", "0", 0), a_line("1_changed", "1", "0", 0, "changed", "5")]);
  const held_before = the_bucket_rows_by_id(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, [came_out("1", "0", 0)]);
  const held_after = the_bucket_rows_by_id(key);
  expect_that(
    "Scratch bucket, a line that comes after every held line: every row held before is still the very same object with the same number, and the new line is number 3",
    [...held_before.entries()].every(([id, row]) => held_after.get(id) === row && row.display_line_number === (id === "1_went_in" ? 1 : 2)) &&
      held_after.get("1_came_out")?.display_line_number === 3 &&
      as_text(bucket_order(key)) === as_text(["1_went_in", "1_changed", "1_came_out"]),
    as_text(bucket_order(key)),
  );
}
{
  const key = "scratch_bucket_check_shift";
  delete_ephemeral_scratch_bucket_map_entry(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, call_one_with_ten_calls_inside());
  const held_before = the_bucket_rows_by_id(key);
  const number_before_by_id = new Map([...held_before.entries()].map(([id, row]) => [id, row.display_line_number]));
  append_tier_2_line_rows_to_ephemeral_bucket(key, [went_in("12", "1", 12), came_out("12", "1", 12)]);
  const held_after = the_bucket_rows_by_id(key);
  const rows_before_the_place = [...held_before.keys()].filter((id) => number_before_by_id.get(id)! < 22);
  expect_that(
    "Scratch bucket, two lines that belong after call 11 and before call 1 comes out, in a bucket of 22 lines: the bucket ends in tree order with numbers 1 to 24",
    as_text(bucket_order(key)) === as_text([...order_of_call_one_with_ten_calls_inside.slice(0, -1), "12_went_in", "12_came_out", "1_came_out"]) &&
      bucket_numbers_are_one_to_n(key),
    as_text(bucket_order(key)),
  );
  expect_that(
    "Scratch bucket, the same batch: the 21 rows before the place are still the very same objects with the numbers they had before the batch, and the row where call 1 comes out has number 24",
    rows_before_the_place.length === 21 &&
      rows_before_the_place.every(
        (id) => held_after.get(id) === held_before.get(id) && held_after.get(id)!.display_line_number === number_before_by_id.get(id),
      ) &&
      held_after.get("1_came_out")?.display_line_number === 24,
    as_text(bucket_order(key)),
  );
}
{
  const key = "scratch_bucket_check_fallback";
  delete_ephemeral_scratch_bucket_map_entry(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, [went_in("1", "0", 0), came_out("1", "0", 0), went_in("6", "5", 1), went_in("7", "5", 2)]);
  const held_before = the_bucket_rows_by_id(key);
  const number_before_by_id = new Map([...held_before.entries()].map(([id, row]) => [id, row.display_line_number]));
  append_tier_2_line_rows_to_ephemeral_bucket(key, [went_in("5", "1", 1)]);
  const held_after = the_bucket_rows_by_id(key);
  expect_that(
    "Scratch bucket, call 5 arrives after the calls it made: the bucket ends in tree order with numbers 1 to 5, and the rows whose number does not change (1 goes in, 6 goes in, 7 goes in) are still the very same objects",
    as_text(bucket_order(key)) === as_text(["1_went_in", "5_went_in", "6_went_in", "7_went_in", "1_came_out"]) &&
      bucket_numbers_are_one_to_n(key) &&
      ["1_went_in", "6_went_in", "7_went_in"].every(
        (id) => held_after.get(id) === held_before.get(id) && held_after.get(id)!.display_line_number === number_before_by_id.get(id),
      ) &&
      held_after.get("1_came_out")?.display_line_number === 5,
    as_text(bucket_order(key)),
  );
}
{
  const key = "scratch_bucket_check_many_near_the_start";
  delete_ephemeral_scratch_bucket_map_entry(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, call_one_with_ten_calls_inside());
  const held_before = the_bucket_rows_by_id(key);
  append_tier_2_line_rows_to_ephemeral_bucket(key, ten_lines_written_inside_call_one);
  const held_after = the_bucket_rows_by_id(key);
  expect_that(
    "Scratch bucket, ten lines written inside call 1 in one batch: the bucket ends in tree order with numbers 1 to 32, and the first line is still the very same object with number 1",
    as_text(bucket_order(key)) === as_text(order_after_ten_lines_inside_call_one) &&
      bucket_numbers_are_one_to_n(key) &&
      held_after.get("1_went_in") === held_before.get("1_went_in") &&
      held_after.get("1_went_in")?.display_line_number === 1,
    as_text(bucket_order(key)),
  );
  delete_ephemeral_scratch_bucket_map_entry(key);
}
{
  const key = "scratch_bucket_check_reversed";
  delete_ephemeral_scratch_bucket_map_entry(key);
  const all_lines = [...call_one_with_ten_calls_inside(), went_in("12", "1", 12), came_out("12", "1", 12), a_line("1_changed", "1", "0", 0, "changed", "7")];
  const one_batch_key = "scratch_bucket_check_one_batch";
  delete_ephemeral_scratch_bucket_map_entry(one_batch_key);
  append_tier_2_line_rows_to_ephemeral_bucket(one_batch_key, all_lines);
  for (const line of [...all_lines].reverse()) {
    append_tier_2_line_rows_to_ephemeral_bucket(key, [line]);
  }
  expect_that(
    "Scratch bucket, 25 lines sent one at a time in reverse order end in the same order and numbers 1 to 25 as the same lines sent in one batch",
    as_text(bucket_order(key)) === as_text(bucket_order(one_batch_key)) && bucket_numbers_are_one_to_n(key) && bucket_order(key).length === 25,
    as_text(bucket_order(key)),
  );
  delete_ephemeral_scratch_bucket_map_entry(key);
  delete_ephemeral_scratch_bucket_map_entry(one_batch_key);
}

console.log(`(node ${process.version})`);
finish_the_check_and_set_the_exit_code();
