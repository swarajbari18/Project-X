import type { ScratchReadAnswer, ScratchReadQuestion } from "../dev_log_service/ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number";

/**
 * Binding adapter to the dev log service Worker for tier-2 scratch read-after-N and delete
 * (WR11, ST5). Rejected: browser calling the log service; HTTP batch append from the workbench
 * program.
 */

export type DevLogServiceBindingEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

export async function call_dev_log_service_scratch_read_lines_after_display_number(
  env: DevLogServiceBindingEnv,
  ephemeral_watch_key: string,
  question: ScratchReadQuestion,
): Promise<ScratchReadAnswer> {
  if (!ephemeral_watch_key) {
    throw new Error("Scratch read needs a non-empty ephemeral watch key for the open tier-2 tab.");
  }
  const response = await env.DEV_LOG_SERVICE.fetch(
    new Request("https://dev-log-service/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operation: "scratch_read_lines_after_display_number",
        ephemeral_watch_key,
        after_display_number: question.after_display_number,
        ...(question.call_id_whose_inside_is_open
          ? { call_id_whose_inside_is_open: question.call_id_whose_inside_is_open }
          : {}),
        ...(question.highest_display_line_number_page_holds_inside_the_open_call !== undefined
          ? {
              highest_display_line_number_page_holds_inside_the_open_call:
                question.highest_display_line_number_page_holds_inside_the_open_call,
            }
          : {}),
        ...(question.value_numbers_the_page_does_not_hold
          ? { value_numbers_the_page_does_not_hold: question.value_numbers_the_page_does_not_hold }
          : {}),
      }),
    }),
  );
  if (!response.ok) {
    throw new Error(
      `Dev log service scratch read failed for ephemeral watch key ${ephemeral_watch_key}.`,
    );
  }
  const body = (await response.json()) as Partial<ScratchReadAnswer>;
  return {
    lines: Array.isArray(body.lines) ? body.lines : [],
    places: Array.isArray(body.places) ? body.places : [],
    trigger_words_for_temporary_run:
      typeof body.trigger_words_for_temporary_run === "string"
        ? body.trigger_words_for_temporary_run
        : "",
    part: typeof body.part === "string" ? body.part : "",
    values: Array.isArray(body.values) ? body.values : [],
  };
}

export async function call_dev_log_service_scratch_delete_bucket(
  env: DevLogServiceBindingEnv,
  ephemeral_watch_key: string,
): Promise<void> {
  if (!ephemeral_watch_key) {
    throw new Error("Scratch delete needs a non-empty ephemeral watch key for the closed tier-2 tab.");
  }
  const response = await env.DEV_LOG_SERVICE.fetch(
    new Request("https://dev-log-service/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operation: "scratch_delete_bucket",
        ephemeral_watch_key,
      }),
    }),
  );
  if (!response.ok) {
    throw new Error(
      `Dev log service scratch delete failed for ephemeral watch key ${ephemeral_watch_key}.`,
    );
  }
}
