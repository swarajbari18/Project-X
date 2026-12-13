import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { create_empty_whiteboard_client_session } from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { apply_finished_run_walk_step_to_dom } from "../../whiteboard/handle_walk_and_map_keyboard";

/** Large finished-run walk payload for WB13-a latency probe. */
export function locked_large_finished_run_walk_payload() {
  const boxes = Array.from({ length: 120 }, (_, index) => ({
    call_id: `call-${index + 1}`,
    label: `fn_${index + 1}`,
    column_depth: index % 5,
  }));
  return {
    thing_name: "walk_latency_probe_thing",
    attempt_number_for_thing: 1,
    layout: { boxes },
  };
}

export function assert_finished_run_walk_apply_path_within_100_ms(
  elapsed_ms: number,
): void {
  if (!(elapsed_ms <= 100)) {
    throw new Error(
      `Finished-run walk apply path took ${elapsed_ms} ms; locked threshold is 100 ms from handler entry to DOM patch complete.`,
    );
  }
}

export function measure_finished_run_walk_apply_path_ms(): number {
  create_empty_whiteboard_client_session();
  const doc = create_minimal_whiteboard_document();
  const payload = locked_large_finished_run_walk_payload();
  const started = Date.now();
  apply_finished_run_walk_step_to_dom(doc, payload, "next");
  const elapsed = Date.now() - started;
  const walk = doc.getElementById("whiteboard-walk-step");
  if (!walk || !String(walk.textContent).includes("step")) {
    throw new Error(
      "Walk apply path did not patch the walk-step DOM node; timing without a DOM patch is not the locked proof.",
    );
  }
  return elapsed;
}
