import {
  call_run_store_binding_for_tier_1_read_after_n,
  type RunStoreReadEnv,
} from "./call_run_store_binding_for_tier_1_read_after_n";
import {
  call_dev_log_service_scratch_read_lines_after_display_number,
  type DevLogServiceBindingEnv,
} from "./call_dev_log_service_binding_for_tier_2_read_or_delete";
import {
  dedupe_watch_line_fragments_after_display_shift,
  type WatchLineFragmentIdentity,
} from "./dedupe_watch_line_fragments_after_display_shift";
import { apply_run_ended_outcome_to_attempt_metadata } from "./apply_run_ended_outcome_to_attempt_metadata";
import { join_the_fragments_of_each_dev_log_line_into_one_line } from "./join_the_fragments_of_each_dev_log_line_into_one_line";

/**
 * Facade orchestration for watch lines (ST5): tier adapter → RS4b dedupe → JSON rows for poll.
 * Rejected: page holding run-store or scratch bindings; poll on storage_insert_seq.
 */

export type WatchLinesReadEnv = RunStoreReadEnv &
  DevLogServiceBindingEnv & {
    WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  };

export type OpenWatchTabReadRequest = {
  which_watched_recording_tier: "tier_1" | "tier_2";
  recording_key_for_tier_1?: string;
  ephemeral_watch_key_for_tier_2?: string;
  display_line_number_after_which_to_read: number;
  client_known_logical_line_fragment_pairs: WatchLineFragmentIdentity[];
};

export type WatchLineRowForPage = Record<string, unknown> & {
  logical_line_id: string;
  fragment_index: number;
  display_line_number?: number;
  moment?: string;
  outcome?: string | null;
  outcome_error_message?: string | null;
};

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

async function apply_run_ended_via_catalog(
  env: WatchLinesReadEnv,
  recording_key: string,
  outcome: string,
  outcome_error_message?: string | null,
): Promise<void> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  await stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      operation: "apply_run_ended_outcome_to_attempt_metadata",
      recording_key,
      outcome,
      outcome_error_message: outcome_error_message ?? null,
    }),
  });
}

/**
 * The error words a `run ended` line carries when its outcome is `error` (DL18). The starter writes
 * them in the line's payload as `error_message`; the catalog keeps them as `outcome_error_message`.
 */
export function error_message_on_run_ended_row(row: Record<string, unknown>): string | null {
  if (row.outcome_error_message != null && String(row.outcome_error_message)) {
    return String(row.outcome_error_message);
  }
  let payload: unknown = row.payload;
  if ((payload == null || typeof payload !== "object") && typeof row.payload_json === "string") {
    try {
      payload = JSON.parse(row.payload_json);
    } catch {
      payload = null;
    }
  }
  const words = payload && typeof payload === "object" ? (payload as Record<string, unknown>).error_message : null;
  return typeof words === "string" && words ? words : null;
}

function is_run_ended_row(row: WatchLineRowForPage): boolean {
  const moment = String(row.moment ?? "");
  return moment === "run ended" || moment === "run_ended";
}

/** The stored rows of one tab after display number `after`: one row per fragment, as stored. Throws when the store cannot be reached. */
async function read_the_stored_rows_of_a_tab_after(
  env: WatchLinesReadEnv,
  tab: OpenWatchTabReadRequest,
  watch_key: string,
  after: number,
): Promise<WatchLineRowForPage[]> {
  if (tab.which_watched_recording_tier === "tier_1") {
    return (await call_run_store_binding_for_tier_1_read_after_n(env, watch_key, after)) as WatchLineRowForPage[];
  }
  return (await call_dev_log_service_scratch_read_lines_after_display_number(env, watch_key, after)) as WatchLineRowForPage[];
}

export async function read_tier_1_or_tier_2_watch_lines_for_page(
  env: WatchLinesReadEnv,
  tab: OpenWatchTabReadRequest,
): Promise<{
  watch_key: string;
  new_dev_log_lines: WatchLineRowForPage[];
  /** Lines that were cut and have not fully arrived, each as one row that says so in plain words. Never in `new_dev_log_lines`. */
  lines_still_arriving: WatchLineRowForPage[];
  highest_display_line_number_in_batch?: number;
  run_store_reachable: boolean;
  dev_log_service_reachable: boolean;
}> {
  const known = tab.client_known_logical_line_fragment_pairs ?? [];
  const after = tab.display_line_number_after_which_to_read;
  const watch_key = String(
    (tab.which_watched_recording_tier === "tier_1" ? tab.recording_key_for_tier_1 : tab.ephemeral_watch_key_for_tier_2) ?? "",
  );
  let raw: WatchLineRowForPage[] = [];
  let run_store_reachable = true;
  let dev_log_service_reachable = true;

  const note_that_the_store_could_not_be_reached = () => {
    if (tab.which_watched_recording_tier === "tier_1") {
      run_store_reachable = false;
    } else {
      dev_log_service_reachable = false;
    }
  };
  try {
    raw = await read_the_stored_rows_of_a_tab_after(env, tab, watch_key, after);
  } catch {
    note_that_the_store_could_not_be_reached();
    raw = [];
  }

  /* A line that was cut has its fragments side by side, but the page may have read up to a number
     in the middle of them: the rest of its fragments are read from the start, so the line is joined
     from all the fragments stored, not from the ones after the page's number. */
  let rows_to_join = raw;
  const ids_of_cut_lines_in_the_new_rows = new Set(
    raw.filter((row) => Number(row.fragment_count ?? 1) > 1).map((row) => row.logical_line_id),
  );
  if (ids_of_cut_lines_in_the_new_rows.size > 0 && after > 0) {
    try {
      const whole_record = await read_the_stored_rows_of_a_tab_after(env, tab, watch_key, 0);
      // The second read is the only source from here on, so the poll is one snapshot: a line stored
      // between the two reads moves the numbers, and the first read's numbers would no longer fit.
      const ids_of_cut_lines_after_the_page_number = new Set(
        whole_record
          .filter((row) => Number(row.fragment_count ?? 1) > 1 && Number(row.display_line_number ?? 0) > after)
          .map((row) => row.logical_line_id),
      );
      rows_to_join = whole_record.filter((row) =>
        Number(row.fragment_count ?? 1) > 1
          ? ids_of_cut_lines_after_the_page_number.has(row.logical_line_id)
          : Number(row.display_line_number ?? 0) > after,
      );
    } catch {
      note_that_the_store_could_not_be_reached();
    }
  }
  const joined = join_the_fragments_of_each_dev_log_line_into_one_line(rows_to_join);
  const lines_still_arriving = joined.lines_still_arriving;

  const new_dev_log_lines = dedupe_watch_line_fragments_after_display_shift(
    joined.whole_lines,
    known,
  ).sort(
    (a, b) =>
      Number(a.display_line_number ?? 0) - Number(b.display_line_number ?? 0),
  );

  if (tab.which_watched_recording_tier === "tier_1") {
    for (const row of new_dev_log_lines) {
      if (is_run_ended_row(row)) {
        await apply_run_ended_via_catalog(
          env,
          watch_key,
          String(row.outcome ?? "finished"),
          error_message_on_run_ended_row(row),
        );
      }
    }
  }

  let highest: number | undefined;
  for (const row of new_dev_log_lines) {
    const n = Number(row.display_line_number ?? 0);
    if (highest === undefined || n > highest) {
      highest = n;
    }
  }

  /* The page's number never moves past a line that has not fully arrived: the rest of that line
     will be stored next to the pieces already stored, and the page must still be asking from before it. */
  if (highest !== undefined && lines_still_arriving.length > 0) {
    const number_just_before_the_first_line_still_arriving =
      Math.min(...lines_still_arriving.map((row) => Number(row.display_line_number ?? 0))) - 1;
    highest = Math.min(highest, number_just_before_the_first_line_still_arriving);
  }
  if (highest !== undefined && highest <= after) {
    highest = undefined;
  }

  return {
    watch_key,
    new_dev_log_lines,
    lines_still_arriving,
    highest_display_line_number_in_batch: highest,
    run_store_reachable,
    dev_log_service_reachable,
  };
}

/** Exported for catalog DO wiring — SQL path used inside the DO. */
export { apply_run_ended_outcome_to_attempt_metadata };
