import type {
  Tier1EndingStateAnswer,
  Tier1ReadAnswer,
  Tier1ReadQuestion,
} from "../run_store/read_tier_1_lines_after_display_number";

export type RunStoreReadEnv = {
  RUN_STORE: DurableObjectNamespace;
  /** This program's own run-store class, for an attempt saved before the shared store (point E). */
  OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM?: DurableObjectNamespace;
};

/**
 * Binding adapter to the tier-1 run-store Durable Object (RS1, ST5). Given the run-store
 * namespace the attempt row chose, a recording key and the question (display number N, the
 * call whose inside is open and the highest number the page holds for it, the value numbers
 * the page asks for), it invokes the store's read path and returns the lines, the places of
 * their build, and the value pieces. Rejected: browser HTTP to the run store; SQL opened from
 * product code; resolving the namespace here instead of from the attempt row's mark.
 */
export async function call_run_store_binding_for_tier_1_read_after_n(
  run_store_binding: DurableObjectNamespace,
  recording_key: string,
  question: Tier1ReadQuestion,
): Promise<Tier1ReadAnswer> {
  const id = run_store_binding.idFromName(recording_key);
  const stub = run_store_binding.get(id);
  const response = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(question),
  });
  if (!response.ok) {
    throw new Error(
      `Run store read after display number ${question.display_number_n} failed for recording key ${recording_key}.`,
    );
  }
  const body = (await response.json()) as Partial<Tier1ReadAnswer>;
  return {
    lines: Array.isArray(body.lines) ? body.lines : [],
    places: Array.isArray(body.places) ? body.places : [],
    values: Array.isArray(body.values) ? body.values : [],
    build: typeof body.build === "string" ? body.build : "",
    build_by_program:
      body.build_by_program && typeof body.build_by_program === "object"
        ? (body.build_by_program as Record<string, string>)
        : {},
    // A store that did not say is never read as "nothing kept": only its own false shows the word.
    whether_any_line_of_the_run_is_kept: body.whether_any_line_of_the_run_is_kept !== false,
    // The gaps the store counted over the whole run (DL39). A store that did not say is 0.
    how_many_lines_of_the_run_were_not_saved:
      typeof body.how_many_lines_of_the_run_were_not_saved === "number"
        ? body.how_many_lines_of_the_run_were_not_saved
        : 0,
    // The later lines the store counted after the ending (RS10). A store that did not say is 0,
    // and the page then draws no note.
    how_many_later_lines_were_not_kept:
      typeof body.how_many_later_lines_were_not_kept === "number"
        ? body.how_many_later_lines_were_not_kept
        : 0,
  };
}

/**
 * The ending state of one kept run, through the same binding: its `run ended` rows, whether the
 * store holds any line of it (DL18), and the later-lines count (RS10). It never asks for the run's
 * whole record, so a poll watching many runs pays almost nothing for the ones still running.
 */
export async function call_run_store_binding_for_the_ending_state(
  run_store_binding: DurableObjectNamespace,
  recording_key: string,
): Promise<Tier1EndingStateAnswer> {
  const id = run_store_binding.idFromName(recording_key);
  const stub = run_store_binding.get(id);
  const response = await stub.fetch("https://run-store/read_the_ending_state", { method: "POST" });
  if (!response.ok) {
    throw new Error(`Run store ending state failed for recording key ${recording_key}.`);
  }
  const body = (await response.json()) as Partial<Tier1EndingStateAnswer>;
  return {
    ending_lines: Array.isArray(body.ending_lines) ? body.ending_lines : [],
    // A store that did not say is never read as "nothing kept": only its own false shows the word.
    whether_any_line_of_the_run_is_kept: body.whether_any_line_of_the_run_is_kept !== false,
    how_many_later_lines_were_not_kept:
      typeof body.how_many_later_lines_were_not_kept === "number"
        ? body.how_many_later_lines_were_not_kept
        : 0,
  };
}

/**
 * A cheap live reachability check of the chosen run-store binding, for a cached ended-attempt
 * answer (10.7): one small request to the store's own `/check_reachable` route, which reads no
 * row. An absent binding, a thrown fetch or a refused answer is unreachable; the other store
 * is never tried (point E, RS9).
 */
export async function call_run_store_binding_for_a_reachability_check(
  run_store_binding: DurableObjectNamespace | undefined,
  recording_key: string,
): Promise<boolean> {
  if (!run_store_binding) {
    return false;
  }
  try {
    const id = run_store_binding.idFromName(recording_key);
    const stub = run_store_binding.get(id);
    const response = await stub.fetch("https://run-store/check_reachable", {
      method: "POST",
    });
    return response.ok;
  } catch {
    return false;
  }
}
