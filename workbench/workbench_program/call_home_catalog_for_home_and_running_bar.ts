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
