/**
 * Offline checks for one call tree across programs.
 *
 * - The program that opened the recording numbers its calls 1, 2, 3. A program entered through
 *   the recording door numbers its calls <calling call>.<position>-<n> and hangs its first call
 *   under the calling call at the position the door reserved.
 * - Each crossing reserves its own position. Sending lines never starts the numbering again.
 * - Display order of lines walks called_by, then position, then the number after the last "-"
 *   as a number, so "-9" comes before "-10", and the order does not depend on which row of a
 *   call is read first or on arrival order.
 * - The map numbers calls 1, 2, 3 in tree order, never from the call id.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_calls_in_two_programs_hang_in_one_tree_and_numbers_follow_tree_order.ts
 */
import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  open_a_call_in_this_flow,
  place_of_a_line_made_now_in_this_flow,
  reserve_position_for_call_into_another_program,
  run_inside_the_frame_of_a_call,
  with_call_tree_entered_through_recording_door,
  with_call_tree_for_recording_scope,
} from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import {
  assign_display_line_number_for_incoming_dev_log_rows,
  type RowWithDisplayLineNumber,
} from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { read_recorded_run_from_dev_log_lines } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";

const failures: string[] = [];
function expect_that(description: string, condition: boolean, detail: string) {
  if (condition) {
    console.log(`PASS: ${description}`);
  } else {
    console.log(`FAIL: ${description} -- ${detail}`);
    failures.push(description);
  }
}
function show(value: unknown): string {
  return JSON.stringify(value);
}

function row(call: string, called_by: string, position: string, moment: string, where: string, fragment_index = 0): DevLogLineRow {
  return {
    run: "",
    call,
    called_by,
    position,
    part: "Situation Registrar",
    where,
    moment,
    logical_line_id: `${call}|${moment}|${where}|${fragment_index}`,
    fragment_index,
    fragment_count: 1,
    payload: moment === "function_went_in" ? { name: `function_of_call_${call}` } : {},
  };
}

function numbered(rows: DevLogLineRow[], first_number = 1): RowWithDisplayLineNumber[] {
  return rows.map((one, index) => ({ ...one, display_line_number: first_number + index }));
}

function calls_in_display_order(rows: RowWithDisplayLineNumber[]): string {
  return rows.map((one) => `${one.call}:${one.moment === "function_went_in" ? "in" : one.moment === "function_came_out" ? "out" : one.moment}`).join(" ");
}

async function main() {
  // ---- numbering in the program that opened the recording ----
  with_call_tree_for_recording_scope(() => {
    const a = open_a_call_in_this_flow("Situation Registrar");
    const { b, first_crossing, second_crossing } = run_inside_the_frame_of_a_call(a, () => {
      const b = open_a_call_in_this_flow("Situation Registrar");
      return {
        b,
        first_crossing: reserve_position_for_call_into_another_program(),
        second_crossing: reserve_position_for_call_into_another_program(),
      };
    });
    expect_that(
      "The program that opened the recording numbers its calls 1 then 2, the second under the first at position 1",
      a.call_id === "1" && a.called_by === "0" && b.call_id === "2" && b.called_by === "1" && b.position === "1",
      show({ a, b }),
    );
    expect_that(
      "Two crossings out of call 1 reserve positions 2 and 3 under call 1, so they never share a position",
      first_crossing.calling_call_id === "1" &&
        first_crossing.position_under_calling_call === 2 &&
        second_crossing.calling_call_id === "1" &&
        second_crossing.position_under_calling_call === 3,
      show({ first_crossing, second_crossing }),
    );
  });
  with_call_tree_for_recording_scope(() => {
    const crossing = reserve_position_for_call_into_another_program();
    expect_that(
      "A crossing made while no call is open reserves position 1 under call 0",
      crossing.calling_call_id === "0" && crossing.position_under_calling_call === 1,
      show(crossing),
    );
  });

  // ---- numbering in a program entered through the door ----
  with_call_tree_entered_through_recording_door({ calling_call_id: "7", position_under_calling_call: 2 }, () => {
    const first = open_a_call_in_this_flow("Situation Registrar");
    const { inner, branch_on_inner, branch_on_first } = run_inside_the_frame_of_a_call(first, () => {
      const inner = open_a_call_in_this_flow("Situation Registrar");
      const branch_on_inner = run_inside_the_frame_of_a_call(inner, () => place_of_a_line_made_now_in_this_flow(""));
      return { inner, branch_on_inner, branch_on_first: place_of_a_line_made_now_in_this_flow("") };
    });
    const second = open_a_call_in_this_flow("Situation Registrar");
    expect_that(
      "A program entered through the door at call 7 position 2 numbers its first call 7.2-1 under call 7 at position 2",
      first.call_id === "7.2-1" && first.called_by === "7" && first.position === "2",
      show(first),
    );
    expect_that(
      "A call made inside the door program is 7.2-2, under 7.2-1 at position 1",
      inner.call_id === "7.2-2" && inner.called_by === "7.2-1" && inner.position === "1",
      show(inner),
    );
    expect_that(
      "A moment on the first call of the door program names call 7 as its caller, and a moment on the inner call names 7.2-1",
      branch_on_inner.call === "7.2-2" && branch_on_inner.called_by === "7.2-1" && branch_on_first.call === "7.2-1" && branch_on_first.called_by === "7",
      show({ branch_on_inner, branch_on_first }),
    );
    expect_that(
      "A second first-level call in the door program is 7.2-3 under call 7 at the same position 2",
      second.call_id === "7.2-3" && second.called_by === "7" && second.position === "2",
      show(second),
    );
  });

  // ---- sending lines never starts the numbering again ----
  {
    const sent: number[] = [];
    const env = {
      DEV_LOG_SERVICE: {
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
          const request = input instanceof Request ? input : new Request(String(input), init);
          const envelope = (await request.json()) as { lines: unknown[] };
          sent.push(envelope.lines.length);
          return Response.json({ accepted_line_count: envelope.lines.length });
        }) as typeof fetch,
      },
    };
    const context = WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "scratch-key-for-offline-check",
      thing_name_for_home_row: "scratch_http_fetch",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
    });
    const call_ids_seen_in_rows: string[] = [];
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(context, async () => {
          run_call_inside_its_frame("function_went_in", { name: "first_call", part: "Situation Registrar" }, "1", () => undefined);
          await flush_dev_log_batch_to_service(env);
          call_ids_seen_in_rows.push(
            run_call_inside_its_frame(
              "function_went_in",
              { name: "call_after_a_send", part: "Situation Registrar" },
              "3",
              () => place_of_a_line_made_now_in_this_flow("").call,
            ),
          );
        }),
      ),
    );
    expect_that(
      "A call made after a send gets call id 2, not 1 again",
      sent.length === 1 && call_ids_seen_in_rows[0] === "2",
      show({ sent, call_ids_seen_in_rows }),
    );
  }

  // ---- display order ----
  {
    const rows = [
      row("1", "0", "0", "function_went_in", "10"),
      row("1.2-9", "1", "2", "function_went_in", "20"),
      row("1.2-9", "1", "0", "function_came_out", "21"),
      row("1.2-10", "1", "2", "function_went_in", "30"),
      row("1.2-10", "1", "0", "function_came_out", "31"),
      row("1", "0", "0", "function_came_out", "90"),
    ];
    const outcome = assign_display_line_number_for_incoming_dev_log_rows([], [...rows].reverse());
    expect_that(
      "Calls under the same caller at the same position are ordered by the number after the last dash as a number (9 before 10)",
      calls_in_display_order(outcome.all_rows_in_display_order) === "1:in 1.2-9:in 1.2-9:out 1.2-10:in 1.2-10:out 1:out",
      calls_in_display_order(outcome.all_rows_in_display_order),
    );
  }
  {
    const rows = [
      row("2", "1", "0", "function_came_out", "18"),
      row("2", "1", "2", "function_went_in", "17"),
      row("9", "1", "0", "branch_taken", "15"),
      row("9", "1", "0", "function_came_out", "16"),
      row("9", "1", "1", "function_went_in", "14"),
      row("1", "0", "0", "function_went_in", "10"),
      row("1", "0", "0", "function_came_out", "19"),
    ];
    const outcome = assign_display_line_number_for_incoming_dev_log_rows([], rows);
    expect_that(
      "A call's place comes from its went-in line even when its other lines are read first (position 0 on a later line does not move the call)",
      calls_in_display_order(outcome.all_rows_in_display_order) === "1:in 9:in 9:branch_taken 9:out 2:in 2:out 1:out",
      calls_in_display_order(outcome.all_rows_in_display_order),
    );
  }
  {
    const caller_lines = [row("1", "0", "0", "function_went_in", "10"), row("1", "0", "0", "function_came_out", "90")];
    const door_lines = [
      row("1.2-1", "1", "2", "function_went_in", "20"),
      row("1.2-1", "1", "0", "function_came_out", "21"),
    ];
    const orphan_first = assign_display_line_number_for_incoming_dev_log_rows([], door_lines);
    const then_caller = assign_display_line_number_for_incoming_dev_log_rows(orphan_first.all_rows_in_display_order, caller_lines);
    expect_that(
      "Lines that arrive before their caller's lines are placed under the caller once it arrives",
      calls_in_display_order(then_caller.all_rows_in_display_order) === "1:in 1.2-1:in 1.2-1:out 1:out",
      calls_in_display_order(then_caller.all_rows_in_display_order),
    );
    const same_orphans_twice = assign_display_line_number_for_incoming_dev_log_rows([], [...door_lines].reverse());
    const orphans_other_order = assign_display_line_number_for_incoming_dev_log_rows([], door_lines);
    expect_that(
      "The place given to lines whose caller is not on record does not depend on arrival order",
      calls_in_display_order(same_orphans_twice.all_rows_in_display_order) === calls_in_display_order(orphans_other_order.all_rows_in_display_order),
      `${calls_in_display_order(same_orphans_twice.all_rows_in_display_order)} versus ${calls_in_display_order(orphans_other_order.all_rows_in_display_order)}`,
    );
    const two_orphan_calls = [
      row("1.2-10", "1", "2", "function_went_in", "30"),
      row("1.2-9", "1", "2", "function_went_in", "20"),
      row("1.2-9", "1", "0", "function_came_out", "21"),
      row("1.2-10", "1", "0", "function_came_out", "31"),
    ];
    const one_way = assign_display_line_number_for_incoming_dev_log_rows([], two_orphan_calls);
    const other_way = assign_display_line_number_for_incoming_dev_log_rows([], [...two_orphan_calls].reverse());
    expect_that(
      "Two calls whose caller is not on record are ordered by position and the number after the last dash, whatever the arrival order",
      calls_in_display_order(one_way.all_rows_in_display_order) === "1.2-9:in 1.2-9:out 1.2-10:in 1.2-10:out" &&
        calls_in_display_order(other_way.all_rows_in_display_order) === "1.2-9:in 1.2-9:out 1.2-10:in 1.2-10:out",
      `${calls_in_display_order(one_way.all_rows_in_display_order)} versus ${calls_in_display_order(other_way.all_rows_in_display_order)}`,
    );
  }

  // ---- a caller that arrives after the calls it made, with other lines already numbered ----
  {
    const first_batch = assign_display_line_number_for_incoming_dev_log_rows(
      [],
      [
        row("1", "0", "0", "function_went_in", "10"),
        row("1", "0", "0", "function_came_out", "90"),
        row("5.1-1", "5", "1", "function_went_in", "40"),
        row("5.1-1", "5", "0", "function_came_out", "41"),
      ],
    );
    const second_batch = assign_display_line_number_for_incoming_dev_log_rows(first_batch.all_rows_in_display_order, [
      row("5", "1", "1", "function_went_in", "20"),
      row("5", "1", "0", "function_came_out", "80"),
    ]);
    expect_that(
      "A caller that arrives after both its own caller's closing line and the calls it made is placed in true tree order",
      calls_in_display_order(second_batch.all_rows_in_display_order) === "1:in 5:in 5.1-1:in 5.1-1:out 5:out 1:out",
      `${second_batch.which_assignment_path_ran}: ${calls_in_display_order(second_batch.all_rows_in_display_order)}`,
    );
    const numbers_are_one_to_n = second_batch.all_rows_in_display_order.every((one, index) => one.display_line_number === index + 1);
    expect_that("After that arrival the display numbers are 1 to 6 with no gap or repeat", numbers_are_one_to_n, show(second_batch.all_rows_in_display_order.map((one) => one.display_line_number)));
  }
  {
    const first_batch = assign_display_line_number_for_incoming_dev_log_rows(
      [],
      [row("1", "0", "0", "function_went_in", "10"), row("1", "0", "0", "function_came_out", "90")],
    );
    const second_batch = assign_display_line_number_for_incoming_dev_log_rows(first_batch.all_rows_in_display_order, [
      row("2", "1", "1", "function_went_in", "20"),
      row("2", "1", "0", "function_came_out", "21"),
    ]);
    expect_that(
      "A child line inserted in the middle of lines whose order does not change still takes the shift path, not the renumber",
      second_batch.which_assignment_path_ran === "shift_on_insert" &&
        calls_in_display_order(second_batch.all_rows_in_display_order) === "1:in 2:in 2:out 1:out",
      `${second_batch.which_assignment_path_ran}: ${calls_in_display_order(second_batch.all_rows_in_display_order)}`,
    );
  }

  // ---- a new call's lines arriving together in the middle of lines already numbered ----
  {
    const first_batch = assign_display_line_number_for_incoming_dev_log_rows(
      [],
      [
        row("1", "0", "0", "function_went_in", "10"),
        row("2", "1", "1", "function_went_in", "20"),
        row("2", "1", "0", "function_came_out", "21"),
        row("1", "0", "0", "function_came_out", "90"),
      ],
    );
    for (const arrival_order of ["went_in_first", "came_out_first"]) {
      const new_call = [row("3", "1", "2", "function_went_in", "30"), row("3", "1", "0", "function_came_out", "31")];
      const second_batch = assign_display_line_number_for_incoming_dev_log_rows(
        first_batch.all_rows_in_display_order,
        arrival_order === "went_in_first" ? new_call : [...new_call].reverse(),
      );
      expect_that(
        `A new call's went-in and came-out lines arriving together after call 2 are placed after call 2 and before call 1 comes out (${arrival_order})`,
        second_batch.which_assignment_path_ran === "shift_on_insert" &&
          calls_in_display_order(second_batch.all_rows_in_display_order) === "1:in 2:in 2:out 3:in 3:out 1:out",
        `${second_batch.which_assignment_path_ran}: ${calls_in_display_order(second_batch.all_rows_in_display_order)}`,
      );
    }
  }

  // ---- many random trees, each sent in random batches, must end in the order of the whole tree ----
  {
    let seed = 20261217;
    const next_random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    let mismatches = 0;
    let first_mismatch = "";
    for (let case_number = 0; case_number < 300; case_number += 1) {
      const all_rows: DevLogLineRow[] = [];
      const calls: { id: string; parent: string; position: number }[] = [];
      const child_counts = new Map<string, number>();
      const call_count = 2 + Math.floor(next_random() * 7);
      for (let index = 0; index < call_count; index += 1) {
        const parent = index === 0 ? "0" : calls[Math.floor(next_random() * calls.length)]!.id;
        const position = index === 0 ? 0 : (child_counts.get(parent) ?? 0) + 1;
        child_counts.set(parent, position);
        const id = next_random() < 0.4 && index > 0 ? `${parent}.${position}-${1 + Math.floor(next_random() * 12)}` : String(index + 1);
        if (calls.some((existing) => existing.id === id)) {
          continue;
        }
        calls.push({ id, parent, position });
      }
      for (const call of calls) {
        all_rows.push(row(call.id, call.parent, String(call.position), "function_went_in", `${100 + all_rows.length}`));
        if (next_random() < 0.5) {
          all_rows.push(row(call.id, call.parent, "0", "branch_taken", `${100 + all_rows.length}`));
        }
        all_rows.push(row(call.id, call.parent, "0", "function_came_out", `${100 + all_rows.length}`));
      }
      const shuffled = [...all_rows].sort(() => next_random() - 0.5);
      let stored: RowWithDisplayLineNumber[] = [];
      let cursor = 0;
      while (cursor < shuffled.length) {
        const size = 1 + Math.floor(next_random() * 4);
        stored = assign_display_line_number_for_incoming_dev_log_rows(stored, shuffled.slice(cursor, cursor + size)).all_rows_in_display_order;
        cursor += size;
      }
      const all_at_once = assign_display_line_number_for_incoming_dev_log_rows([], shuffled).all_rows_in_display_order;
      const one_by_one = calls_in_display_order(stored);
      const together = calls_in_display_order(all_at_once);
      const numbers_ok = stored.every((one, index) => one.display_line_number === index + 1);
      if (one_by_one !== together || !numbers_ok) {
        mismatches += 1;
        first_mismatch ||= `case ${case_number}: in batches ${one_by_one} versus all at once ${together}`;
      }
    }
    expect_that(
      "300 random trees sent in random batches in random order end in the same order as the whole tree sorted at once, numbered 1 to n",
      mismatches === 0,
      `${mismatches} mismatches; first: ${first_mismatch}`,
    );
  }

  // ---- the map's call numbers ----
  {
    const lines = numbered([
      row("1", "0", "0", "function_went_in", "10"),
      row("2", "1", "1", "function_went_in", "30"),
      row("2", "1", "0", "function_came_out", "31"),
      row("1.2-1", "1", "2", "function_went_in", "20"),
      row("1.2-2", "1.2-1", "1", "function_went_in", "21"),
      row("1.2-2", "1.2-1", "0", "function_came_out", "22"),
      row("1.2-1", "1", "0", "function_came_out", "23"),
      row("1", "0", "0", "function_came_out", "90"),
    ]);
    const run = read_recorded_run_from_dev_log_lines(lines.map((one) => ({ ...one, payload: one.payload })));
    const numbers = run.calls_in_tree_order.map((call) => `${call.call_id}=${call.call_number}`).join(" ");
    expect_that(
      "The map numbers calls 1, 2, 3, 4 in tree order and never from the call id (call 2 hangs first at position 1, the door program at position 2)",
      numbers === "1=1 2=2 1.2-1=3 1.2-2=4",
      numbers,
    );
    const step_numbers = run.steps.map((step) => `${step.call_number}${step.kind[0]}`).join(" ");
    expect_that(
      "Every step of the walk carries its call's tree-order number",
      step_numbers === "1w 2w 2c 3w 4w 4c 3c 1c",
      step_numbers,
    );
    const by_id = new Map(run.steps.map((step) => [`${step.call_id}:${step.kind}`, step.call_number]));
    expect_that(
      "The step where the door program's first call goes in says call 3",
      by_id.get("1.2-1:went in") === 3 && by_id.get("1.2-2:went in") === 4 && by_id.get("2:went in") === 2,
      show([...by_id.entries()]),
    );
  }
  {
    const lines = numbered([
      row("1", "0", "0", "function_went_in", "10"),
      row("1.2-10", "1", "2", "function_went_in", "20"),
      row("1.2-10", "1", "0", "function_came_out", "21"),
      row("1.2-9", "1", "2", "function_went_in", "22"),
      row("1.2-9", "1", "0", "function_came_out", "23"),
      row("1", "0", "0", "function_came_out", "90"),
    ]);
    const run = read_recorded_run_from_dev_log_lines(lines);
    const order = run.calls_in_tree_order.map((call) => call.call_id).join(" ");
    expect_that(
      "The map orders calls at the same position by the number after the last dash as a number (9 before 10)",
      order === "1 1.2-9 1.2-10",
      order,
    );
  }

  console.log(failures.length === 0 ? "\nAll one-call-tree checks passed." : `\n${failures.length} one-call-tree check(s) failed.`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

await main();
