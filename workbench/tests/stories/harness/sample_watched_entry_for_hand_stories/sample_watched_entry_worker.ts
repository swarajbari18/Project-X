import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { handle_one_finished_watched_shop_call } from "./sample_watched_business_handler";

const settings_for_the_hand_story_sample: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["password", "secret", "token", "authorization", "cookie"],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

const wrapped = watch_one_fetch_handler(
  async (_request, _env, _ctx) => handle_one_finished_watched_shop_call(),
  settings_for_the_hand_story_sample,
);

/**
 * Sample watched Worker entry for hand stories (not under gate harness).
 */
export default {
  async fetch(
    request: Request,
    env: Parameters<typeof wrapped>[1],
    ctx: ExecutionContext,
  ): Promise<Response> {
    return wrapped(request, env, ctx);
  },
};
