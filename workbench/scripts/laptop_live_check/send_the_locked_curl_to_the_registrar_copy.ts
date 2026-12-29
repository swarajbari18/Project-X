/**
 * Sends the curl the law locks, with only the port changed to the temporary registrar copy's
 * private port. It is run by the real `curl` program through a shell so the command is the same
 * text the law gives.
 */
import { spawnSync } from "node:child_process";

import { PRIVATE_PORTS } from "./start_and_stop_wrangler_programs_on_private_ports";

/** The law's locked curl, with `{PORT}` where the law has 8789 and `{EXTRA_HEADER}` empty unless a row forges a header. */
const LOCKED_CURL_TEXT =
  `N=$(date +%s%N); curl -sS -X POST http://localhost:{PORT}/situation/accept_write -H 'content-type: application/json' {EXTRA_HEADER}-d '{"when":"t1","raw_write":{"shape_version":3,"situation_id":"S-bloom-curl-'$N'","built_on_version":0,"idempotency_key":"idem-bloom-curl-'$N'","written_by":"conversation_manager","change_kind":"arrival_needs_work","belongs_to_person_id":"person-bloom-meera","caused_by":{"kind":"person","person_id":"person-bloom-meera"},"numbers_first_recorded":[],"why":"new_arrival","partners":{},"payload":{"arrival_reference":"arr-1"}}}'`;

export type AnswerToTheCurl = { command_text: string; exit_code: number | null; answer_text: string; error_text: string };

export function send_the_locked_curl_to_the_registrar_copy(options?: {
  /** For a row that forges the recording door header. Never used by the plain curl rows. */
  extra_header_line?: string;
}): AnswerToTheCurl {
  const extra = options?.extra_header_line ? `-H '${options.extra_header_line}' ` : "";
  const command_text = LOCKED_CURL_TEXT.replace("{PORT}", String(PRIVATE_PORTS.registrar_copy.port)).replace("{EXTRA_HEADER}", extra);
  const run = spawnSync("bash", ["-c", command_text], { encoding: "utf8" });
  return { command_text, exit_code: run.status, answer_text: run.stdout ?? "", error_text: run.stderr ?? "" };
}
