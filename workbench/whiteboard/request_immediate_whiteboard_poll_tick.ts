import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import type { ActionFetch } from "./handle_notes_and_run_again_actions";

/**
 * Avoid circular imports between painters and the poll loop:
 * boot registers the real tick runner; click handlers only call this.
 */

type ImmediatePollRunner = (
  doc: MinimalDocument,
  fetch_impl: ActionFetch,
) => void | Promise<void>;

let registered_runner: ImmediatePollRunner | null = null;

export function register_immediate_whiteboard_poll_tick_runner(
  runner: ImmediatePollRunner,
): void {
  registered_runner = runner;
}

export function request_immediate_whiteboard_poll_tick(
  doc: MinimalDocument,
  fetch_impl: ActionFetch,
): void {
  if (!registered_runner) {
    return;
  }
  void registered_runner(doc, fetch_impl);
}
