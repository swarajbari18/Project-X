/**
 * SD4-a (with waitUntil half): against a deployed simulation base URL, a watched
 * fetch that registers waitUntil flush must leave those lines in the run store.
 */

export const REQUIRES_SIMULATION_ENV = "WORKBENCH_SIMULATION_BASE_URL";

/**
 * Prefer the host/shell env (and Vitest `test.env` passthrough). When the Workers
 * pool only exposes the value as a binding, callers may pass that string in.
 */
export function read_simulation_base_url_from_env(
  binding_value?: string | null,
): string | undefined {
  const from_process = process.env[REQUIRES_SIMULATION_ENV]?.trim();
  const from_binding = binding_value?.trim();
  const raw =
    from_process && from_process.length > 0
      ? from_process
      : from_binding && from_binding.length > 0
        ? from_binding
        : undefined;
  return raw ? raw.replace(/\/$/, "") : undefined;
}

export function assert_simulation_run_store_holds_watched_lines(args: {
  lines: Array<{ moment: string; run: string }>;
  recording_key: string;
}): void {
  const for_recording = args.lines.filter(
    (line) => line.run === args.recording_key,
  );
  const went_in = for_recording.some(
    (line) => line.moment === "function_went_in",
  );
  const came_out = for_recording.some(
    (line) => line.moment === "function_came_out",
  );
  if (!went_in || !came_out) {
    throw new Error(
      "Deployed simulation waitUntil flush must leave function_went_in and function_came_out in the run store for the recording.",
    );
  }
}
