/** Locked program-relative action routes (ST5). */
export const WORKBENCH_RUN_AGAIN_PATH = "/workbench/run_again";
export const WORKBENCH_RUN_WITH_EDITED_INPUT_PATH =
  "/workbench/run_with_edited_input";
export const WORKBENCH_ATTEMPT_NOTE_READ_PATH = "/workbench/attempt_note_read";
export const WORKBENCH_ATTEMPT_NOTE_SAVE_PATH = "/workbench/attempt_note_save";

export type ActionFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export async function post_run_again_to_workbench_program(
  thing_name: string,
  fetch_impl: ActionFetch = fetch,
): Promise<Response> {
  return fetch_impl(WORKBENCH_RUN_AGAIN_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ thing_name }),
  });
}

export async function post_run_with_edited_input_to_workbench_program(
  thing_name: string,
  edited_input_json: unknown,
  fetch_impl: ActionFetch = fetch,
): Promise<Response> {
  return fetch_impl(WORKBENCH_RUN_WITH_EDITED_INPUT_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ thing_name, edited_input_json }),
  });
}

export async function post_attempt_note_read_to_workbench_program(
  recording_key_for_tier_1: string,
  fetch_impl: ActionFetch = fetch,
): Promise<Response> {
  return fetch_impl(WORKBENCH_ATTEMPT_NOTE_READ_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recording_key_for_tier_1 }),
  });
}

export async function post_attempt_note_save_to_workbench_program(
  recording_key_for_tier_1: string,
  note_plain_text: string,
  fetch_impl: ActionFetch = fetch,
): Promise<Response> {
  return fetch_impl(WORKBENCH_ATTEMPT_NOTE_SAVE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recording_key_for_tier_1, note_plain_text }),
  });
}
