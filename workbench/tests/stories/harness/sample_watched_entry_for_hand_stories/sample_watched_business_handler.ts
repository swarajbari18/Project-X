import { run_call_inside_its_frame } from "../../../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";

/**
 * Sample watched consumer: one business call that is opened and closed when a tier-1 ceremony is
 * already open (hand stories / open item 9). It opens and closes its call itself, only through the
 * frame helper, under the part named in the harness's workbench.toml.
 */
export function handle_one_finished_watched_shop_call(): Response {
  return run_call_inside_its_frame(
    { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
    0,
    "handle_one_finished_watched_shop_call",
    undefined,
    false,
    () => [],
    () =>
      Response.json({
        outcome: "ok",
        sample_watched_entry: "one_finished_watched_call",
      }),
  );
}
