export function assert_went_in_and_came_out_rows_for_recording_key(
  recording_key: string,
  lines: Array<{
    program: string;
    number: number;
    call: string;
    called_by: string;
    position: string;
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
  if (!recording_key) {
    throw new Error("The attempt must have a recording key: the run store object is named by it.");
  }
  for (const row of [...went_in, ...came_out]) {
    if (!row.program) {
      throw new Error(`Stored ${row.moment} line is missing its program prefix.`);
    }
    if (!Number.isInteger(row.number) || row.number < 1) {
      throw new Error(`Stored ${row.moment} line is missing its positive number.`);
    }
    for (const field of ["call", "called_by", "position", "moment"] as const) {
      if (!String(row[field]).length) {
        throw new Error(`Stored ${row.moment} line is missing core field ${field}.`);
      }
    }
  }
  const programs = new Set([...went_in, ...came_out].map((row) => row.program));
  if (programs.size !== 1) {
    throw new Error(`The lines of one attempt must share one program prefix; got ${[...programs].join(", ")}.`);
  }
}
