import net from "node:net";

import { register_the_one_broken_version_hooks_for_plain_tsx } from "../load_one_broken_version_in_memory";
import {
  assert_the_replaced_code_ran_in_this_thread,
  read_the_one_broken_version_from_environment,
  run_one_row_with_its_broken_version,
} from "../one_broken_version_in_memory";

/**
 * The fixture row that proves GT3's one-broken-version helper in the plain-tsx way of loading
 * the product: Node's own module hooks, registered before the product is imported, in the same
 * thread as the row. Its own check runner starts it once per case.
 */
const wanted = read_the_one_broken_version_from_environment();
await register_the_one_broken_version_hooks_for_plain_tsx(wanted);

const which_case =
  process.env.WB_BROKEN_VERSION_HELPER_CHECK_CASE ||
  "the_row_passes_without_the_broken_version";

const port_the_check_holds = Number(process.env.WB_HELPER_CHECK_BUSY_PORT ?? "0");

if (which_case === "the_named_file_was_never_loaded") {
  // The named file is never imported: nothing is replaced, and the row says it ran to its end.
  console.log("[one broken version] the row ended");
} else {
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      if (which_case === "a_run_stopped_by_its_time_limit") {
        // A timer keeps the event loop alive, so the run's own limit stops it instead of Node
        // ending on an unsettled top-level await.
        setInterval(() => {}, 1000);
        await new Promise(() => {});
      }
      if (which_case === "a_type_error_in_preparation") {
        throw new TypeError("the preparation read a field of nothing");
      }
      if (which_case === "a_failed_preparation") {
        throw new Error("the preparation could not open its store");
      }
      if (which_case === "a_preparation_failure_after_the_replaced_code_ran") {
        const { dedupe_watch_line_fragments_after_display_shift } = await import(
          "../../../workbench_program/dedupe_watch_line_fragments_after_display_shift"
        );
        dedupe_watch_line_fragments_after_display_shift([{ program: "p-", number: 1 }], []);
        throw new TypeError("the preparation failed after the replaced code ran");
      }
      if (which_case === "a_busy_port") {
        await new Promise<void>((resolve, reject) => {
          const server = net.createServer();
          server.once("error", reject);
          server.listen(port_the_check_holds, () => {
            server.close();
            resolve();
          });
        });
      }
    },
    expect_the_row: async () => {
      if (which_case === "a_type_error_inside_the_expectation") {
        const { dedupe_watch_line_fragments_after_display_shift } = await import(
          "../../../workbench_program/dedupe_watch_line_fragments_after_display_shift"
        );
        dedupe_watch_line_fragments_after_display_shift([{ program: "p-", number: 1 }], []);
        throw new TypeError("the expectation read a field of nothing");
      }
      // Imported after the hooks are set, so the loader sees the replaced text. In the
      // never-ran case the file is loaded and the function is not called.
      const { dedupe_watch_line_fragments_after_display_shift } = await import(
        "../../../workbench_program/dedupe_watch_line_fragments_after_display_shift"
      );
      if (which_case === "the_replaced_code_never_ran") {
        return;
      }
      const kept = dedupe_watch_line_fragments_after_display_shift(
        [{ program: "p-", number: 1 }],
        [{ program: "p-", number: 1 }],
      );
      if (kept.length !== 0) {
        throw new Error(
          `A line the page already holds must be dropped; got ${JSON.stringify(kept)}.`,
        );
      }
    },
  });
}

// The same thread can see the counter, so a replaced piece that never ran is caught here,
// outside the row's own expectation, and never looks like a passing or a failing row.
assert_the_replaced_code_ran_in_this_thread(
  which_case === "the_named_file_was_never_loaded" ? undefined : wanted,
);
