import type { WorkbenchProgramBindingEnv } from "./call_workbench_program_for_next_attempt_number";

export async function register_tier_1_attempt_metadata_with_workbench_program(
  env: WorkbenchProgramBindingEnv,
  metadata: {
    thing_name: string;
    attempt_number_for_thing: number;
    recording_key: string;
    started_at: string;
    how_started: string;
  },
): Promise<void> {
  const response = await env.WORKBENCH_PROGRAM.fetch(
    new Request(
      "https://workbench-program/workbench/record_tier_1_attempt_metadata",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(metadata),
      },
    ),
  );
  if (!response.ok) {
    throw new Error(
      `Workbench program refused to record attempt metadata for thing ${metadata.thing_name}.`,
    );
  }
}
