/**
 * The `data` of a moment_cap_reached line (table 1.4, DL29, DL40): what was limited - the lines
 * made directly by one call - the limit, and how many lines had been made when it was reached.
 */
export function make_the_data_of_a_moment_cap(input: {
  limit: number;
  lines_made: number;
}): Record<string, unknown> {
  return {
    limited: "lines made directly by one call",
    limit: input.limit,
    lines_made: input.lines_made,
  };
}
