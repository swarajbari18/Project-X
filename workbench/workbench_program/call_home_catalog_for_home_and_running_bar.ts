/**
 * Binding adapter: load forever-kept home rows and running tier-1 tabs from the catalog DO.
 */

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

export type HomeCatalogQueryEnv = {
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
};

/**
 * One row of the alarm's join (DL42, :422): the alarm a story set, the story it belongs to, and
 * the kept run the alarm got when it rang. `alarm_recording_key` and `rang_at` are empty until
 * it rings. It is kept in the workbench's home catalog, never in the business's storage (RS2).
 */
export type LateAlarmJoinRow = {
  join_id: string;
  alarm_object_id: string;
  alarm_object_name: string;
  alarm_fire_at_epoch_ms: number;
  joined_to_recording_key: string;
  joined_to_attempt_number: number;
  set_at: string;
  alarm_recording_key: string;
  rang_at: string;
  made_at: string;
};

/** What claiming a late alarm's kept run answers: the join, and the run's own attempt. */
export type LateAlarmKeptRunClaim = {
  join: LateAlarmJoinRow;
  thing_name: string;
  attempt_number_for_thing: number;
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
  /** Every alarm join the catalog holds, newest first (DL42, :422). */
  late_alarm_joins: LateAlarmJoinRow[];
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
    late_alarm_joins: body.late_alarm_joins ?? [],
  };
}

/* ---------- the alarm's join (DL42, :422) ---------- */

async function ask_the_home_catalog(
  env: HomeCatalogQueryEnv,
  body: Record<string, unknown>,
): Promise<Response> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Records the alarm a story set: the object it is on, the instant it is for, the story's
 * recording key and attempt number, and when it was set. Called from the story's own recording
 * after the product set the alarm; a failure never reaches the product (DL4).
 */
export async function record_late_alarm_join_in_the_home_catalog(
  env: HomeCatalogQueryEnv,
  fields: {
    alarm_object_id: string;
    alarm_object_name: string;
    alarm_fire_at_epoch_ms: number;
    joined_to_recording_key: string;
    joined_to_attempt_number: number;
    set_at: string;
  },
): Promise<void> {
  const response = await ask_the_home_catalog(env, {
    operation: "record_late_alarm_join",
    ...fields,
  });
  if (!response.ok) {
    throw new Error(
      `The home catalog refused the alarm join for ${fields.alarm_object_id}: ${await response.text()}`,
    );
  }
}

/** Forgets a pending join whose alarm the product cleared before it rang. */
export async function forget_late_alarm_join_in_the_home_catalog(
  env: HomeCatalogQueryEnv,
  fields: { alarm_object_id: string; alarm_fire_at_epoch_ms: number },
): Promise<void> {
  const response = await ask_the_home_catalog(env, {
    operation: "forget_late_alarm_join",
    ...fields,
  });
  if (!response.ok) {
    throw new Error(
      `The home catalog refused to forget the alarm join of ${fields.alarm_object_id}.`,
    );
  }
}

/**
 * Claims the kept run of a ringing alarm in one catalog call: it opens the next attempt of the
 * story's thing, records its row, and writes the run's recording key and the instant it rang
 * on the join. It answers `undefined` when no pending join is for this object, so the alarm runs
 * as temporary work. A join that already rang answers with its kept run, so a retried alarm
 * rings into the same run (RS10 keeps the first ending).
 */
export async function claim_late_alarm_kept_run_in_the_home_catalog(
  env: HomeCatalogQueryEnv,
  fields: {
    alarm_object_id: string;
    /** 0 when the platform did not say the alarm's instant. */
    alarm_fire_at_epoch_ms: number;
    alarm_recording_key: string;
    rang_at: string;
  },
): Promise<LateAlarmKeptRunClaim | undefined> {
  const response = await ask_the_home_catalog(env, {
    operation: "claim_late_alarm_kept_run",
    ...fields,
  });
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    throw new Error(
      `The home catalog refused the alarm's kept run for ${fields.alarm_object_id}: ${await response.text()}`,
    );
  }
  return (await response.json()) as LateAlarmKeptRunClaim;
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
