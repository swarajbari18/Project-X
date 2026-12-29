/**
 * The `data` of a moment_cap_reached line (table 1.4, DL29, DL40): what was limited - by default
 * the lines made directly by one call, or the unsent lines one program held - the limit, and how
 * many lines had been made when it was reached.
 */
export function make_the_data_of_a_moment_cap(input: {
  limit: number;
  lines_made: number;
  limited?: string;
}): Record<string, unknown> {
  return {
    limited: input.limited ?? "lines made directly by one call",
    limit: input.limit,
    lines_made: input.lines_made,
  };
}
