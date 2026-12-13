import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import type { ActionFetch } from "./handle_notes_and_run_again_actions";

export const WORKBENCH_SCRATCH_DELETE_PATH = "/workbench/scratch_delete_bucket";

export async function send_scratch_tab_close_to_workbench_program(
  ephemeral_watch_key_for_tier_2: string,
  fetch_impl: ActionFetch = fetch,
): Promise<void> {
  await fetch_impl(WORKBENCH_SCRATCH_DELETE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ephemeral_watch_key_for_tier_2 }),
  });
  const session = get_whiteboard_client_session();
  session.open_watch_tabs = session.open_watch_tabs.filter(
    (tab) =>
      tab.ephemeral_watch_key_for_tier_2 !== ephemeral_watch_key_for_tier_2,
  );
}
