/**
 * Binding adapter: load forever-kept home rows and running tier-1 tabs from the catalog DO.
 */

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

export type HomeCatalogQueryEnv = {
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
};

export type HomeAndRunningBarFromCatalog = {
  home_rows: Array<{
    thing_name: string;
    attempt_tiles: Array<{
      recording_key: string;
      attempt_number_for_thing: number;
      outcome: string | null;
    }>;
  }>;
  running_attempts: Array<{
    thing_name: string;
    attempt_number_for_thing: number;
    recording_key: string;
  }>;
  forever_kept_attempts: Array<{
    recording_key: string;
    thing_name: string;
    attempt_number_for_thing: number;
    outcome: string | null;
    started_at: string;
    how_started?: string | null;
    note_plain_text?: string;
  }>;
};

export async function call_home_catalog_for_home_and_running_bar(
  env: HomeCatalogQueryEnv,
): Promise<HomeAndRunningBarFromCatalog> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  const response = await stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      operation: "list_forever_kept_and_running_for_home_and_bar",
    }),
  });
  if (!response.ok) {
    throw new Error(
      "Home catalog refused to list forever-kept attempts and running tabs for the whiteboard home and bar.",
    );
  }
  const body = (await response.json()) as HomeAndRunningBarFromCatalog;
  return {
    home_rows: body.home_rows ?? [],
    running_attempts: body.running_attempts ?? [],
    forever_kept_attempts: body.forever_kept_attempts ?? [],
  };
}

/** One attempt row as the catalog keeps it, for the store choice and the ending. */
export type AttemptRowFromHomeCatalog = {
  recording_key: string;
  thing_name: string;
  attempt_number_for_thing: number;
  started_at: string;
  how_started: string | null;
  terminal_start_id: string;
  run_kept_in: string;
  outcome: string | null;
  outcome_error_message: string | null;
  note_plain_text: string;
};

/**
 * Read one attempt row by its recording key. A row the catalog does not hold answers `null`
 * (a missing row); a catalog that cannot be read throws, so the caller can show the failure
 * instead of treating it as a missing row (point E, RS9).
 */
export async function call_home_catalog_for_one_attempt_row_by_recording_key(
  env: HomeCatalogQueryEnv,
  recording_key: string,
): Promise<AttemptRowFromHomeCatalog | null> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  const response = await stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      operation: "read_attempt_row_for_recording_key",
      recording_key,
    }),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(
      `Home catalog refused to read the attempt row of recording key ${recording_key}.`,
    );
  }
  const row = (await response.json()) as Record<string, unknown>;
  return {
    recording_key: String(row.recording_key ?? ""),
    thing_name: String(row.thing_name ?? ""),
    attempt_number_for_thing: Number(row.attempt_number_for_thing ?? 0),
    started_at: String(row.started_at ?? ""),
    how_started: row.how_started == null ? null : String(row.how_started),
    terminal_start_id: String(row.terminal_start_id ?? ""),
    run_kept_in: String(row.run_kept_in ?? ""),
    outcome: row.outcome == null ? null : String(row.outcome),
    outcome_error_message:
      row.outcome_error_message == null ? null : String(row.outcome_error_message),
    note_plain_text: String(row.note_plain_text ?? ""),
  };
}
