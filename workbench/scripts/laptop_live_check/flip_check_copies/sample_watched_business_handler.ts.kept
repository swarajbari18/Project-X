import { record_dev_log_moment } from "../../../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";

/**
 * Sample watched consumer: one business call that records went in and came out
 * when a tier-1 ceremony is already open (hand stories / open item 9).
 */
export function handle_one_finished_watched_shop_call(): Response {
  record_dev_log_moment(
    "function_went_in",
    { name: "handle_one_finished_watched_shop_call" },
    "10",
  );
  try {
    return Response.json({
      outcome: "ok",
      sample_watched_entry: "one_finished_watched_call",
    });
  } finally {
    record_dev_log_moment(
      "function_came_out",
      { name: "handle_one_finished_watched_shop_call" },
      "10",
    );
  }
}
