export function assert_went_in_and_came_out_rows_for_recording_key(
  recording_key: string,
  lines: Array<{
    run: string;
    call: string;
    called_by: string;
    position: string;
    part: string;
    where: string;
    moment: string;
  }>,
): void {
  const went_in = lines.filter((row) => row.moment === "function_went_in");
  const came_out = lines.filter((row) => row.moment === "function_came_out");
  if (went_in.length < 1 || came_out.length < 1) {
    throw new Error(
      `A watched call must leave at least one function_went_in and one function_came_out in the run store; got went_in=${went_in.length}, came_out=${came_out.length}.`,
    );
  }
  for (const row of [...went_in, ...came_out]) {
    if (row.run !== recording_key) {
      throw new Error(
        `Stored line run field must equal the attempt recording key ${recording_key}; got ${row.run}.`,
      );
    }
    for (const field of [
      "call",
      "called_by",
      "position",
      "part",
      "where",
      "moment",
    ] as const) {
      if (!String(row[field]).length) {
        throw new Error(
          `Stored ${row.moment} line is missing core field ${field}.`,
        );
      }
    }
  }
}
