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

export async function read_tier_1_or_tier_2_watch_lines_for_page(
  env: WatchLinesReadEnv,
  tab: OpenWatchTabReadRequest,
): Promise<{
  watch_key: string;
  new_dev_log_lines: WatchLineRowForPage[];
  highest_display_line_number_in_batch?: number;
  run_store_reachable: boolean;
  dev_log_service_reachable: boolean;
}> {
  const known = tab.client_known_logical_line_fragment_pairs ?? [];
  let raw: WatchLineRowForPage[] = [];
  let watch_key = "";
  let run_store_reachable = true;
  let dev_log_service_reachable = true;

  if (tab.which_watched_recording_tier === "tier_1") {
    watch_key = String(tab.recording_key_for_tier_1 ?? "");
    try {
      const lines = await call_run_store_binding_for_tier_1_read_after_n(
        env,
        watch_key,
        tab.display_line_number_after_which_to_read,
      );
      raw = lines as WatchLineRowForPage[];
    } catch {
      run_store_reachable = false;
      raw = [];
    }
  } else {
    watch_key = String(tab.ephemeral_watch_key_for_tier_2 ?? "");
    try {
      const lines =
        await call_dev_log_service_scratch_read_lines_after_display_number(
          env,
          watch_key,
          tab.display_line_number_after_which_to_read,
        );
      raw = lines as WatchLineRowForPage[];
    } catch {
      dev_log_service_reachable = false;
      raw = [];
    }
  }

  const new_dev_log_lines = dedupe_watch_line_fragments_after_display_shift(
    raw,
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

  return {
    watch_key,
    new_dev_log_lines,
    highest_display_line_number_in_batch: highest,
    run_store_reachable,
    dev_log_service_reachable,
  };
}

/** Exported for catalog DO wiring — SQL path used inside the DO. */
export { apply_run_ended_outcome_to_attempt_metadata };
