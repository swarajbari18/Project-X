import workbenchProgram from "../../workbench_program/serve_workbench_program_worker";
import {
  a_delivery,
  a_line,
  append_a_delivery,
  record_a_marked_attempt_row,
  type GateEnvForSeeding,
} from "./harness_for_run_store_rows";

/** The poll answer the gate reads: the map slice and the inside lines it carries. */
export type PollAnswerForGate = {
  run_map_layout_slice?: {
    recording_key: string;
    layout: { boxes: Array<{ box_id: string }>; steps: Array<{ box_id: string }> };
    lines_inside_the_call_whose_inside_is_open?: Array<{ display_line_number?: number; number?: number }>;
  };
  per_tab_new_watch_lines?: Record<
    string,
    { new_dev_log_lines: Array<{ program?: string; number?: number; display_line_number?: number }> }
  >;
};

export async function seed_a_run_with_two_calls(
  env: GateEnvForSeeding,
  recordingKey: string,
  thingName: string,
): Promise<void> {
  await record_a_marked_attempt_row(env, thingName, recordingKey);
  const delivery = a_delivery([
    a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" }),
    a_line({ number: 2, moment: "function_went_in", call: "2", called_by: "1", position: "1" }),
    a_line({ number: 3, moment: "changed", call: "2", position: "2", data: { field_name_in_product_words: "x" } }),
    a_line({ number: 4, moment: "function_came_out", call: "2", position: "3" }),
    a_line({ number: 5, moment: "function_came_out", call: "1", position: "4" }),
  ]);
  const response = await append_a_delivery(
    env.RUN_STORE.get(env.RUN_STORE.idFromName(recordingKey)),
    delivery,
  );
  if (!response.ok) {
    throw new Error("Seeding the run for the inside reads failed.");
  }
}

/** One watch tab as the page sends it, with the inside fields only when a call is open. */
export function one_open_tab(
  recordingKey: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: recordingKey,
    display_line_number_after_which_to_read: 0,
    client_known_line_identities: [],
    ...over,
  };
}

/** One real poll through the workbench program's own handler. */
export async function poll_the_workbench_program(
  env: unknown,
  over: Record<string, unknown> = {},
  options: { leave_out_time_zone?: boolean } = {},
): Promise<{ status: number; answer: PollAnswerForGate | null }> {
  const body: Record<string, unknown> = {
    poll_client_request_version: 1,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [],
    ...(options.leave_out_time_zone ? {} : { laptop_time_zone_for_civil_day: "UTC" }),
    ...over,
  };
  const response = await workbenchProgram.fetch(
    new Request("http://bench.test/workbench/poll_tick", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env as never,
  );
  return {
    status: response.status,
    answer: response.status === 200 ? ((await response.json()) as PollAnswerForGate) : null,
  };
}

export function inside_numbers_of(answer: PollAnswerForGate | null): number[] {
  return (answer?.run_map_layout_slice?.lines_inside_the_call_whose_inside_is_open ?? [])
    .map((line) => Number(line.display_line_number ?? 0))
    .sort((left, right) => left - right);
}

/** The inside of call 2 is exactly its own lines: 2, 3 and 4. */
export function assert_only_the_open_calls_lines(numbers: readonly number[]): void {
  if (numbers.join(",") !== "2,3,4") {
    throw new Error(`The inside of call 2 is exactly lines 2, 3 and 4; got ${numbers.join(",")}.`);
  }
}

export function highest_number_held(numbers: readonly number[]): number {
  return numbers.length === 0 ? 0 : Math.max(...numbers);
}

export function assert_no_line_was_resent(
  first: readonly number[],
  second: readonly number[],
): void {
  const firstNumbers = new Set(first);
  const resent = second.filter((number) => firstNumbers.has(number));
  if (resent.length > 0) {
    throw new Error(
      `The inside of a call must not be re-sent whole; got ${resent.join(",")} again.`,
    );
  }
}
