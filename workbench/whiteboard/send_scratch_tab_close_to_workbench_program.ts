import type { ActionFetch } from "./handle_notes_and_run_again_actions";

export const WORKBENCH_SCRATCH_DELETE_PATH = "/workbench/scratch_delete_bucket";

/**
 * Ask the workbench program to delete one temporary run's lines. The tab stays on the page
 * until this answer returns. A failed answer leaves the tab open.
 */
export async function send_scratch_tab_close_to_workbench_program(
  ephemeral_watch_key_for_tier_2: string,
  fetch_impl: ActionFetch = fetch,
): Promise<boolean> {
  try {
    const response = await fetch_impl(WORKBENCH_SCRATCH_DELETE_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ephemeral_watch_key_for_tier_2 }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
