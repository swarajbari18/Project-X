import type { SituationVersionRow } from "../shapes/version_row_contract";

/**
 * R3: where an arrival for this situation should go.
 *
 * While a situation is completed with outcome continues_in, arrivals
 * addressed to it pass on to the situation it continues in. A situation that
 * closed as continues-in may reopen whole; then passing on stops and the
 * arrival stays with it.
 *
 * The answer is read from the situation’s own newest version, so a reopened
 * version (which clears the outcome) ends the pass-on by itself.
 */
export function where_an_arrival_for_this_situation_should_go(input: {
  situation_id: string;
  versions: SituationVersionRow[];
}): string {
  const newest = input.versions[input.versions.length - 1];
  if (newest === undefined) {
    return input.situation_id;
  }
  const continues_in = newest.partners.continues_in_situation_id;
  const closed_as_continues_in =
    newest.partners.outcome === "continues_in" &&
    typeof continues_in === "string" &&
    continues_in.length > 0 &&
    newest.where_the_work_stands === "completed";
  return closed_as_continues_in ? continues_in : input.situation_id;
}
