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
  type WatchLineIdentity,
} from "./dedupe_watch_line_fragments_after_display_shift";
import { apply_run_ended_outcome_to_attempt_metadata } from "./apply_run_ended_outcome_to_attempt_metadata";
import { join_the_fragments_of_each_dev_log_line_into_one_line } from "./join_the_fragments_of_each_dev_log_line_into_one_line";
import type { DevLogPlaceRow, DevLogValuePiece } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * Facade orchestration for watch lines (ST5): tier adapter -> RS4b dedupe -> JSON rows for poll.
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
  /** The lines the page already holds, as `{ program, number }` (RS4b). */
  client_known_line_identities?: WatchLineIdentity[];
  call_id_whose_inside_is_open?: string;
  highest_display_line_number_page_holds_inside_the_open_call?: number;
  value_numbers_the_page_does_not_hold?: Array<{ program: string; value_number: number }>;
};

export type WatchLineRowForPage = Record<string, unknown> & {
  program?: string;
  number?: number;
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
 * The error words a `run ended` line carries when its outcome is `error` (DL18): `data.error_message`
 * in the new line shape; `payload.error_message` in an old saved run.
 */
export function error_message_on_run_ended_row(row: Record<string, unknown>): string | null {
  if (row.outcome_error_message != null && String(row.outcome_error_message)) {
    return String(row.outcome_error_message);
  }
  const data = row.data;
  if (data && typeof data === "object") {
    const words = (data as Record<string, unknown>).error_message;
    if (typeof words === "string" && words) {
      return words;
    }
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

function is_run_ended_row(row: Record<string, unknown>): boolean {
  const moment = String(row.moment ?? "");
  return moment === "run ended" || moment === "run_ended";
}

function is_an_old_form_row(row: Record<string, unknown>): boolean {
  return "logical_line_id" in row;
}

export type WatchLinesReadResult = {
  watch_key: string;
  new_dev_log_lines: WatchLineRowForPage[];
  /** Lines that were cut and have not fully arrived, in the old form only. Never in `new_dev_log_lines`. */
  lines_still_arriving: WatchLineRowForPage[];
  highest_display_line_number_in_batch?: number;
  run_store_reachable: boolean;
  dev_log_service_reachable: boolean;
  places: DevLogPlaceRow[];
  values: DevLogValuePiece[];
  trigger_words_for_temporary_run: string;
  part: string;
};

export async function read_tier_1_or_tier_2_watch_lines_for_page(
  env: WatchLinesReadEnv,
  tab: OpenWatchTabReadRequest,
): Promise<WatchLinesReadResult> {
  const known = tab.client_known_line_identities ?? [];
  const after = tab.display_line_number_after_which_to_read;
  const watch_key = String(
    (tab.which_watched_recording_tier === "tier_1" ? tab.recording_key_for_tier_1 : tab.ephemeral_watch_key_for_tier_2) ?? "",
  );
  let raw: WatchLineRowForPage[] = [];
  let places: DevLogPlaceRow[] = [];
  let values: DevLogValuePiece[] = [];
  let trigger_words = "";
  let part = "";
  let run_store_reachable = true;
  let dev_log_service_reachable = true;

  try {
    if (tab.which_watched_recording_tier === "tier_1") {
      const answer = await call_run_store_binding_for_tier_1_read_after_n(env, watch_key, {
        display_number_n: after,
        call_id_whose_inside_is_open: tab.call_id_whose_inside_is_open,
        highest_display_line_number_page_holds_inside_the_open_call:
          tab.highest_display_line_number_page_holds_inside_the_open_call,
        value_numbers_the_page_does_not_hold: tab.value_numbers_the_page_does_not_hold,
      });
      raw = answer.lines as WatchLineRowForPage[];
      places = answer.places;
      values = answer.values;
    } else {
      const answer = await call_dev_log_service_scratch_read_lines_after_display_number(
        env,
        watch_key,
        {
          after_display_number: after,
          call_id_whose_inside_is_open: tab.call_id_whose_inside_is_open,
          highest_display_line_number_page_holds_inside_the_open_call:
            tab.highest_display_line_number_page_holds_inside_the_open_call,
          value_numbers_the_page_does_not_hold: tab.value_numbers_the_page_does_not_hold,
        },
      );
      raw = answer.lines as WatchLineRowForPage[];
      places = answer.places;
      values = answer.values;
      trigger_words = answer.trigger_words_for_temporary_run;
      part = answer.part;
    }
  } catch {
    if (tab.which_watched_recording_tier === "tier_1") {
      run_store_reachable = false;
    } else {
      dev_log_service_reachable = false;
    }
    raw = [];
  }

  /* An old saved run's rows are fragments of the old table. They are joined by the old joiner,
     which never reads a run in the new form (RS9, T17). */
  let lines_still_arriving: WatchLineRowForPage[] = [];
  let whole_lines: WatchLineRowForPage[];
  if (raw.some(is_an_old_form_row)) {
    const joined = join_the_fragments_of_each_dev_log_line_into_one_line(raw as never);
    lines_still_arriving = joined.lines_still_arriving as WatchLineRowForPage[];
    const seen_old_lines = new Set<string>();
    whole_lines = (joined.whole_lines as WatchLineRowForPage[]).filter((row) => {
      const id = String(row.logical_line_id ?? "");
      if (seen_old_lines.has(id)) {
        return false;
      }
      seen_old_lines.add(id);
      return true;
    });
  } else {
    whole_lines = raw;
  }

  const new_dev_log_lines = dedupe_watch_line_fragments_after_display_shift(
    whole_lines as Array<WatchLineIdentity & Record<string, unknown>>,
    known,
  ).sort((a, b) => Number(a.display_line_number ?? 0) - Number(b.display_line_number ?? 0)) as WatchLineRowForPage[];

  if (tab.which_watched_recording_tier === "tier_1") {
    for (const row of new_dev_log_lines) {
      if (is_run_ended_row(row)) {
        const data = (row.data ?? {}) as Record<string, unknown>;
        await apply_run_ended_via_catalog(
          env,
          watch_key,
          String(data.outcome ?? row.outcome ?? "finished"),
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
  /* The page's number never moves past a line that has not fully arrived. */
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
    places,
    values,
    trigger_words_for_temporary_run: trigger_words,
    part,
  };
}

/** Exported for catalog DO wiring - SQL path used inside the DO. */
export { apply_run_ended_outcome_to_attempt_metadata };
