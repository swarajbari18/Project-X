/**
 * Offline checks on the display numbering (assigner) and on the map built from the whole record:
 *
 *  - One real-shaped tree of two programs (the Worker's calls and the saving program's calls
 *    under a crossing) numbered from forward lines, reversed lines, one row per batch forwards,
 *    one row per batch backwards and one row per batch shuffled: every feed ends in the same
 *    display order, numbered 1 to n.
 *  - The saving program's lines (342 of them) are stored first; then the Worker sends its six
 *    lines in one batch. They go in at the places the whole tree gives them, above rows that
 *    were already numbered. The map built from the whole record read from display number 0
 *    draws every call and holds none back. The same with a bucket the size of a scratch tab.
 *  - Rows already stored in an order the whole tree no longer gives (as an earlier numbering
 *    left them) are not left that way by a new row that ranks after all of them: the fast path
 *    needs both that every new row ranks after all stored rows and that the new rows do not
 *    change the order of rows already numbered.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_display_numbers_follow_the_whole_tree_whatever_order_lines_arrive_in_and_the_map_draws_every_call.ts
 */
import {
  assign_display_line_number_for_incoming_dev_log_rows,
  type RowWithDisplayLineNumber,
} from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { read_recorded_run_from_dev_log_lines } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { expect_that, finish_the_check_and_set_the_exit_code } from "./support_for_offline_checks_that_run_instrumented_samples";

let line_counter = 0;
function row(call: string, called_by: string, position: string, moment: string, name = ""): DevLogLineRow {
  line_counter += 1;
  return {
    run: "",
    call,
    called_by,
    position,
    part: "Situation Registrar",
    where: String(line_counter),
    moment,
    logical_line_id: `line-${line_counter}`,
    fragment_index: 0,
    fragment_count: 1,
    payload: moment === "function_went_in" ? { name: name || `call_${call}` } : {},
  };
}

function a_call(call: string, called_by: string, position: number, name: string, middle: DevLogLineRow[] = []): DevLogLineRow[] {
  return [row(call, called_by, String(position), "function_went_in", name), ...middle, row(call, called_by, "0", "function_came_out")];
}

function in_display_order(rows: RowWithDisplayLineNumber[]): string {
  return rows.map((one) => `${one.call}:${one.moment === "function_went_in" ? "in" : one.moment === "function_came_out" ? "out" : one.moment}`).join(" ");
}

function numbers_are_one_to_n(rows: RowWithDisplayLineNumber[]): boolean {
  return rows.every((one, index) => one.display_line_number === index + 1);
}

function feed(batches: DevLogLineRow[][]): RowWithDisplayLineNumber[] {
  let stored: RowWithDisplayLineNumber[] = [];
  for (const batch of batches) {
    stored = assign_display_line_number_for_incoming_dev_log_rows(stored, batch).all_rows_in_display_order;
  }
  return stored;
}

function shuffled_with_seed(rows: DevLogLineRow[], seed_start: number): DevLogLineRow[] {
  let seed = seed_start;
  const next_random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const copy = [...rows];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(next_random() * (index + 1));
    [copy[index], copy[other]] = [copy[other]!, copy[index]!];
  }
  return copy;
}

/** The shape of the locked curl's tree: the Worker's calls, and the saving program's calls under a crossing at position 1. */
function the_registrar_tree(): { rows: DevLogLineRow[]; expected_order: string } {
  const rows: DevLogLineRow[] = [
    // Worker program
    row("1", "0", "0", "function_went_in", "handle_registrar_watched_request"),
    row("1", "0", "0", "function_came_out"),
    // Saving program under the crossing at position 1 of call 1
    ...a_call("1.1-1", "1", 1, "fetch", [
      ...a_call("1.1-2", "1.1-1", 1, "handle_accept_write", [
        ...a_call("1.1-3", "1.1-2", 1, "accept_situation_write"),
        ...a_call("1.1-4", "1.1-2", 2, "list_pending_acting_hearers_for_version"),
        ...a_call("1.1-5", "1.1-2", 3, "list_pending_freshness_hearers_for_version"),
        ...a_call("1.1-6", "1.1-2", 4, "read_tip_snapshot_for_situation"),
        ...a_call("1.1-7", "1.1-2", 5, "delivery_retry_wake_is_armed"),
        ...a_call("1.1-8", "1.1-2", 6, "version_held_for_situation"),
      ]),
    ]),
    // Another Worker call at position 2
    ...a_call("2", "1", 2, "describe_the_answer"),
  ];
  // The two lines of call 1 are first and last in the tree; the rest sit between them.
  const expected_order = [
    "1:in",
    "1.1-1:in",
    "1.1-2:in",
    "1.1-3:in 1.1-3:out",
    "1.1-4:in 1.1-4:out",
    "1.1-5:in 1.1-5:out",
    "1.1-6:in 1.1-6:out",
    "1.1-7:in 1.1-7:out",
    "1.1-8:in 1.1-8:out",
    "1.1-2:out",
    "1.1-1:out",
    "2:in 2:out",
    "1:out",
  ].join(" ");
  return { rows, expected_order };
}

async function main() {
  /* ---- the same order from every way of feeding the lines ---- */
  {
    const { rows, expected_order } = the_registrar_tree();
    const feeds: Record<string, DevLogLineRow[][]> = {
      "all lines at once, forward": [rows],
      "all lines at once, reversed": [[...rows].reverse()],
      "one row per batch, forward": rows.map((one) => [one]),
      "one row per batch, reversed": [...rows].reverse().map((one) => [one]),
      "one row per batch, shuffled (seed 1)": shuffled_with_seed(rows, 1).map((one) => [one]),
      "one row per batch, shuffled (seed 2)": shuffled_with_seed(rows, 2).map((one) => [one]),
      "the Worker's lines after the saving program's lines": [rows.filter((one) => one.call.includes("-")), rows.filter((one) => !one.call.includes("-"))],
      "the Worker's lines before the saving program's lines": [rows.filter((one) => !one.call.includes("-")), rows.filter((one) => one.call.includes("-"))],
    };
    for (const [how, batches] of Object.entries(feeds)) {
      const stored = feed(batches);
      expect_that(
        `Fed as ${how}: lines end in the order of the whole tree, numbered 1 to ${rows.length}`,
        in_display_order(stored) === expected_order && numbers_are_one_to_n(stored) && stored.length === rows.length,
        `${in_display_order(stored)}; numbered 1 to n: ${numbers_are_one_to_n(stored)}`,
      );
    }
  }

  /* ---- rows below the cursor ---- */
  for (const how_many_calls_in_the_saving_program of [171, 1500]) {
    const saving_rows: DevLogLineRow[] = [];
    saving_rows.push(row("1.1-1", "1", "1", "function_went_in", "fetch"));
    for (let index = 2; index <= how_many_calls_in_the_saving_program; index += 1) {
      saving_rows.push(...a_call(`1.1-${index}`, "1.1-1", index - 1, `work_${index}`));
    }
    saving_rows.push(row("1.1-1", "1", "0", "function_came_out"));
    const worker_rows = [
      row("1", "0", "0", "function_went_in", "handle_registrar_watched_request"),
      ...a_call("2", "1", 2, "describe_the_answer"),
      ...a_call("3", "1", 3, "answer_the_caller"),
      row("1", "0", "0", "function_came_out"),
    ];
    // The saving program's lines arrive in batches of a handful of rows (its flushes).
    const saving_batches: DevLogLineRow[][] = [];
    for (let at = 0; at < saving_rows.length; at += 7) {
      saving_batches.push(saving_rows.slice(at, at + 7));
    }
    const stored_before_the_worker = feed(saving_batches);
    const cursor_of_a_page_that_has_read_everything_so_far = stored_before_the_worker.length;
    const stored = assign_display_line_number_for_incoming_dev_log_rows(stored_before_the_worker, worker_rows);
    const all_at_once = assign_display_line_number_for_incoming_dev_log_rows([], [...saving_rows, ...worker_rows]);
    expect_that(
      `${saving_rows.length} saving-program rows stored, then the Worker's 6 rows: they go in at their places in the whole tree and everything is numbered 1 to ${saving_rows.length + 6}`,
      in_display_order(stored.all_rows_in_display_order) === in_display_order(all_at_once.all_rows_in_display_order) &&
        numbers_are_one_to_n(stored.all_rows_in_display_order) &&
        stored.all_rows_in_display_order.length === saving_rows.length + 6,
      `path ${stored.which_assignment_path_ran}; first rows: ${in_display_order(stored.all_rows_in_display_order.slice(0, 4))}; last rows: ${in_display_order(stored.all_rows_in_display_order.slice(-4))}`,
    );
    const rows_a_cursor_would_read = stored.all_rows_in_display_order.filter((one) => one.display_line_number > cursor_of_a_page_that_has_read_everything_so_far);
    const whole_record = stored.all_rows_in_display_order;
    const map = read_recorded_run_from_dev_log_lines(
      whole_record.map((one) => ({ ...one, payload: one.payload })) as never,
    );
    const expected_call_count = how_many_calls_in_the_saving_program + 3;
    expect_that(
      `The map built from the whole record read from display number 0 draws all ${expected_call_count} calls, in tree order, with the Worker's call 1 first`,
      map.calls_in_tree_order.length === expected_call_count && map.calls_in_tree_order[0]?.call_id === "1" && map.calls_in_tree_order[1]?.call_id === "1.1-1",
      `calls drawn: ${map.calls_in_tree_order.length}; first calls: ${map.calls_in_tree_order.slice(0, 3).map((call) => call.call_id).join(" ")}`,
    );
    const map_from_only_the_rows_after_the_cursor = read_recorded_run_from_dev_log_lines(
      rows_a_cursor_would_read.map((one) => ({ ...one, payload: one.payload })) as never,
    );
    console.log(
      `Measured: a page that had read ${cursor_of_a_page_that_has_read_everything_so_far} rows and asked only for rows after that number would get ${rows_a_cursor_would_read.length} of the ${whole_record.length} rows and could draw ${map_from_only_the_rows_after_the_cursor.calls_in_tree_order.length} of ${expected_call_count} calls.`,
    );
  }

  /* ---- the fast path needs both conditions ---- */
  {
    const stored_in_an_order_the_tree_no_longer_gives: RowWithDisplayLineNumber[] = [
      { ...row("2", "1", "1", "function_went_in", "child"), display_line_number: 1 },
      { ...row("2", "1", "0", "function_came_out"), display_line_number: 2 },
      { ...row("1", "0", "0", "function_went_in", "parent"), display_line_number: 3 },
    ];
    const outcome = assign_display_line_number_for_incoming_dev_log_rows(stored_in_an_order_the_tree_no_longer_gives, [row("1", "0", "0", "function_came_out")]);
    expect_that(
      "A new row that ranks after every stored row does not take the fast path when the stored rows are no longer in the order of the whole tree: the result is in tree order, numbered 1 to 4",
      in_display_order(outcome.all_rows_in_display_order) === "1:in 2:in 2:out 1:out" &&
        numbers_are_one_to_n(outcome.all_rows_in_display_order) &&
        outcome.which_assignment_path_ran !== "fast_tail_append",
      `${outcome.which_assignment_path_ran}: ${in_display_order(outcome.all_rows_in_display_order)}`,
    );
    const stored_in_tree_order = feed([[...a_call("1", "0", 0, "parent", a_call("2", "1", 1, "child"))]]);
    const tail = assign_display_line_number_for_incoming_dev_log_rows(stored_in_tree_order, a_call("3", "0", 0, "next_root_call"));
    expect_that(
      "A new row that ranks after every stored row, with the stored rows in tree order, still takes the fast tail path",
      tail.which_assignment_path_ran === "fast_tail_append" && numbers_are_one_to_n(tail.all_rows_in_display_order),
      `${tail.which_assignment_path_ran}: ${in_display_order(tail.all_rows_in_display_order)}`,
    );
  }
  /* ---- the moments of one call: by source line as a number, and the same whatever arrived first ---- */
  {
    const moment_on = (where: string, logical_line_id: string): DevLogLineRow => ({
      ...row("1", "0", "0", "changed"),
      where,
      logical_line_id,
    });
    const went_in = { ...row("1", "0", "0", "function_went_in", "the_call"), where: "1" };
    const came_out = { ...row("1", "0", "0", "function_came_out"), where: "99" };
    const by_line_number = feed([[went_in, came_out, moment_on("10", "b")], [moment_on("9", "a")]]);
    expect_that(
      "Two moments of one call on source lines 9 and 10 are shown in the order 9, 10 (the line is compared as a number)",
      by_line_number.map((one) => one.where).join(",") === "1,9,10,99",
      by_line_number.map((one) => one.where).join(","),
    );
    const early = moment_on("5", "earlier");
    const late = moment_on("5", "later");
    const late_arrives_first = feed([[went_in, came_out, late], [early]]);
    const early_arrives_first = feed([[went_in, came_out, early], [late]]);
    const all_at_once = feed([[late, early, came_out, went_in]]);
    const ids = (rows: RowWithDisplayLineNumber[]) => rows.map((one) => one.logical_line_id).join(",");
    expect_that(
      "Two moments of one call on the same source line are in the same order whichever arrived first, and when all arrive together",
      ids(late_arrives_first) === ids(early_arrives_first) && ids(early_arrives_first) === ids(all_at_once),
      `${ids(late_arrives_first)} | ${ids(early_arrives_first)} | ${ids(all_at_once)}`,
    );
  }
  /* ---- one total order for the moments of a call: mixed where values, and fragments stay together ---- */
  {
    const went_in = { ...row("1", "0", "0", "function_went_in", "the_call"), where: "1" };
    const mixed = ["2", "10", "1x", "9"].map((where, index) => ({ ...row("1", "0", "0", "changed"), where, logical_line_id: `m${index}` }));
    const orders = new Set<string>();
    const permute = (rest: DevLogLineRow[], chosen: DevLogLineRow[]) => {
      if (rest.length === 0) {
        orders.add(feed([[went_in, ...chosen]]).map((one) => one.where).join(","));
        return;
      }
      rest.forEach((one, index) => permute([...rest.slice(0, index), ...rest.slice(index + 1)], [...chosen, one]));
    };
    permute(mixed, []);
    expect_that(
      "Moments whose source line is a number, or text mixed with numbers, come out in one order whatever the arrival order (numbers first, as numbers; then text)",
      orders.size === 1 && [...orders][0] === "1,2,9,10,1x",
      [...orders].join(" | "),
    );
    const fragment = (line: string, index: number) => ({ ...row("1", "0", "0", "changed"), where: "5", logical_line_id: line, fragment_index: index, fragment_count: 2 });
    const together = feed([[went_in, fragment("B", 0), fragment("A", 1), fragment("B", 1), fragment("A", 0)]]);
    expect_that(
      "The fragments of one logical line stay together and in fragment order",
      together.slice(1).map((one) => `${one.logical_line_id}${one.fragment_index}`).join(",") === "A0,A1,B0,B1",
      together.map((one) => `${one.logical_line_id}${one.fragment_index}`).join(","),
    );
  }

  /* ---- very long digit strings in `where` still give one order ---- */
  {
    const went_in = { ...row("1", "0", "0", "function_went_in", "the_call"), where: "1" };
    const huge = (digit: string) => digit.repeat(400);
    const rows = [huge("2"), huge("1"), huge("3")].map((where, index) => ({ ...row("1", "0", "0", "changed"), where, logical_line_id: `h${index}` }));
    const orders = new Set<string>();
    const permute = (rest: DevLogLineRow[], chosen: DevLogLineRow[]) => {
      if (rest.length === 0) {
        orders.add(feed([[went_in, ...chosen]]).map((one) => one.where.slice(0, 1)).join(","));
        return;
      }
      rest.forEach((one, index) => permute([...rest.slice(0, index), ...rest.slice(index + 1)], [...chosen, one]));
    };
    permute(rows, []);
    expect_that(
      "Digit strings too long for a number are ordered the same whatever the arrival order",
      orders.size === 1 && [...orders][0] === "1,1,2,3",
      [...orders].join(" | "),
    );
  }

  finish_the_check_and_set_the_exit_code();
}

await main();
