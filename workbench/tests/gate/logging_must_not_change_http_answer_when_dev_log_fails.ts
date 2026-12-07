export const locked_http_body_when_logging_probe_runs =
  '{"outcome":"ok","gate_probe":"dl4_logging_must_not_change_http_answer"}';

export function assert_http_body_unchanged_when_dev_log_path_misbehaves(
  actualBody: string,
): void {
  if (actualBody !== locked_http_body_when_logging_probe_runs) {
    throw new Error(
      `Business HTTP body must stay byte-identical when dev log push fails or succeeds. Expected ${locked_http_body_when_logging_probe_runs}; got ${actualBody}.`,
    );
  }
}

export function wrong_body_that_would_pass_a_loose_gate(): string {
  return '{"outcome":"ok","gate_probe":"wrong_probe_value"}';
}