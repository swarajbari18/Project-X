import {
  snapshot_for_poll_request,
  get_whiteboard_client_session,
} from "./hold_open_tabs_and_poll_cursor_state";
import {
  apply_poll_tick_json_to_screen,
  read_scratch_close_did_not_finish_words,
  type PollTickJsonForScreen,
} from "./apply_poll_tick_json_to_screen";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";

/** Locked program-relative poll route (ST5). */
export const WORKBENCH_POLL_TICK_PATH = "/workbench/poll_tick";

export type PollFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

const UNREACHABLE_WORDS = "Poll to the workbench program failed; try again when the bench is up.";

/* Ticks overlap: the timer and a click can each start one. Each gets the next number, and an answer
   is painted only when it is newer than the last one painted, so an old answer never paints over
   a newer screen. */
let last_tick_number_started = 0;
let last_tick_number_painted = 0;

function say_unreachable(doc: MinimalDocument): void {
  const reach = doc.getElementById("whiteboard-reachability");
  if (reach) {
    const close_words = read_scratch_close_did_not_finish_words();
    reach.textContent = close_words ? `${close_words} ${UNREACHABLE_WORDS}` : UNREACHABLE_WORDS;
  }
}

/**
 * One poll tick against the workbench program only (ST5). When the program cannot be reached, the
 * screen says so and keeps what it showed (screen §3.41).
 * Rejected: fetching run-store or log-service URLs from the page.
 */
export async function run_one_poll_tick_against_workbench_program(
  doc: MinimalDocument,
  fetch_impl: PollFetch = fetch,
): Promise<void> {
  const tick_number = ++last_tick_number_started;
  let tick: PollTickJsonForScreen;
  try {
    const response = await fetch_impl(WORKBENCH_POLL_TICK_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(snapshot_for_poll_request()),
    });
    if (!response.ok) {
      if (tick_number > last_tick_number_painted) {
        say_unreachable(doc);
      }
      return;
    }
    tick = (await response.json()) as PollTickJsonForScreen;
  } catch {
    if (tick_number > last_tick_number_painted) {
      say_unreachable(doc);
    }
    return;
  }
  if (tick_number < last_tick_number_painted) {
    return;
  }
  last_tick_number_painted = tick_number;
  apply_poll_tick_json_to_screen(doc, tick);
}

export function start_poll_loop_against_workbench_program(
  doc: MinimalDocument,
  fetch_impl: PollFetch = fetch,
): { stop: () => void } {
  const session = get_whiteboard_client_session();
  const interval_ms =
    session.profile_flags?.how_many_milliseconds_between_whiteboard_polls ??
    500;
  const handle = setInterval(() => {
    void run_one_poll_tick_against_workbench_program(doc, fetch_impl);
  }, interval_ms);
  return {
    stop() {
      clearInterval(handle);
    },
  };
}
