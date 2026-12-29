/**
 * Small helpers the live rows share: the result shape, the two wait rules, and reading the
 * rebuild lines the compile pipeline prints into a program's log.
 *
 * Wait rules: a row that expects something to appear polls every 200 ms for up to 10 seconds
 * and a timeout is a failure. A row that expects nothing waits 3 seconds after the request was
 * answered and then checks once.
 */
import fs from "node:fs";

export type LiveRowResult = {
  row_in_words: string;
  passed: boolean;
  /** Raw lines that show what was seen. Printed in the report whether the row passed or not. */
  seen_lines: string[];
  /** Said when the row was run through the tee probe instead of the workbench's own reader. */
  how_it_was_read?: string;
};

export const SECONDS_TO_WAIT_FOR_SOMETHING_TO_APPEAR = 10;
export const MILLISECONDS_BETWEEN_LOOKS = 200;
export const SECONDS_TO_WAIT_WHEN_EXPECTING_NOTHING = 3;

export function sleep_for_milliseconds(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Polls every 200 ms for up to 10 s. Returns the value the first time it is not undefined, or undefined on timeout. */
export async function wait_for_something_to_appear<T>(
  look: () => Promise<T | undefined> | T | undefined,
): Promise<T | undefined> {
  const deadline = Date.now() + SECONDS_TO_WAIT_FOR_SOMETHING_TO_APPEAR * 1000;
  for (;;) {
    const found = await look();
    if (found !== undefined) {
      return found;
    }
    if (Date.now() >= deadline) {
      return undefined;
    }
    await sleep_for_milliseconds(MILLISECONDS_BETWEEN_LOOKS);
  }
}

export async function wait_three_seconds_then_look_once<T>(look: () => Promise<T> | T): Promise<T> {
  await sleep_for_milliseconds(SECONDS_TO_WAIT_WHEN_EXPECTING_NOTHING * 1000);
  return look();
}

const REBUILD_LINE_PATTERN = /workbench compile pipeline: [^\n]*holds \d+ file\(s\), \d+ instrumented, \d+ copied as written/g;

export function list_compile_pipeline_rebuild_lines_in_a_program_log(log_file_absolute: string): string[] {
  const text = fs.existsSync(log_file_absolute) ? fs.readFileSync(log_file_absolute, "utf8") : "";
  return text.match(REBUILD_LINE_PATTERN) ?? [];
}

export async function fetch_text_and_status(url: string, init?: RequestInit): Promise<{ status: number; text: string }> {
  const response = await fetch(url, init);
  return { status: response.status, text: await response.text() };
}
