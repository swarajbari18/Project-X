/**
 * With the temporary registrar copy running, edit the words of the /health answer in the
 * COPY's own entry file (never the real registrar). The program's log must show exactly one new
 * rebuild line, /health must show the new words, and 3 seconds later there must still be only
 * that one new line.
 */
import fs from "node:fs";
import path from "node:path";

import type { PrivateWorld } from "./start_the_private_programs_around_a_temporary_registrar_copy";
import {
  fetch_text_and_status,
  list_compile_pipeline_rebuild_lines_in_a_program_log,
  wait_for_something_to_appear,
  wait_three_seconds_then_look_once,
  type LiveRowResult,
} from "./small_helpers_for_live_rows";
import { PRIVATE_PORTS } from "./start_and_stop_wrangler_programs_on_private_ports";

const PATTERN_OF_THE_HEALTH_WORDS = /note:\s*"([^"]*)"/;

export async function run_row_one_edit_to_an_original_file_gives_exactly_one_rebuild_and_the_running_program_shows_it(
  world: PrivateWorld,
  log_file_of_the_running_registrar_copy_absolute: string,
): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const row_in_words = "One edit to an original file gives exactly one rebuild and the running program shows it";
  const entry_in_copy = path.join(world.registrar_copy_root_absolute, "registrar_watched_worker_entry.ts");
  const original_text = fs.readFileSync(entry_in_copy, "utf8");
  const found = PATTERN_OF_THE_HEALTH_WORDS.exec(original_text);
  if (!found) {
    seen_lines.push("The health words (note: \"...\") were not found in the copy's entry file.");
    return { row_in_words, passed: false, seen_lines };
  }
  const new_words = `Health words changed by the live check at ${Date.now()}.`;
  const lines_before = list_compile_pipeline_rebuild_lines_in_a_program_log(log_file_of_the_running_registrar_copy_absolute).length;
  seen_lines.push(`Rebuild lines in the log before the edit: ${lines_before}`);
  fs.writeFileSync(entry_in_copy, original_text.replace(PATTERN_OF_THE_HEALTH_WORDS, `note: "${new_words}"`), "utf8");
  seen_lines.push(`Edited the copy's entry file: the health words are now "${new_words}"`);

  const one_new_line = await wait_for_something_to_appear(() => {
    const now = list_compile_pipeline_rebuild_lines_in_a_program_log(log_file_of_the_running_registrar_copy_absolute).length;
    return now > lines_before ? now : undefined;
  });
  if (one_new_line === undefined) {
    seen_lines.push("No new rebuild line appeared in the log within 10 seconds.");
    return { row_in_words, passed: false, seen_lines };
  }
  const health = await wait_for_something_to_appear(async () => {
    const answer = await fetch_text_and_status(`http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`).catch(() => undefined);
    return answer && answer.text.includes(new_words) ? answer : undefined;
  });
  seen_lines.push(`GET /health after the edit: ${health ? `${health.status} ${health.text}` : "never showed the new words within 10 seconds"}`);
  const lines_three_seconds_later = await wait_three_seconds_then_look_once(
    () => list_compile_pipeline_rebuild_lines_in_a_program_log(log_file_of_the_running_registrar_copy_absolute).length,
  );
  seen_lines.push(`Rebuild lines in the log 3 seconds later: ${lines_three_seconds_later} (new since the edit: ${lines_three_seconds_later - lines_before})`);
  const passed = health !== undefined && lines_three_seconds_later - lines_before === 1;
  return { row_in_words, passed, seen_lines };
}
