export type WorkbenchProgramBindingEnv = {
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
};

export async function call_workbench_program_for_next_attempt_number(
  env: WorkbenchProgramBindingEnv,
  thing_name: string,
): Promise<number> {
  const response = await env.WORKBENCH_PROGRAM.fetch(
    new Request(
      "https://workbench-program/workbench/give_next_attempt_number_for_thing",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ thing_name }),
      },
    ),
  );
  if (!response.ok) {
    throw new Error(
      `Workbench program refused next attempt number for thing ${thing_name}.`,
    );
  }
  const body = (await response.json()) as { attempt_number_for_thing?: number };
  return Number(body.attempt_number_for_thing);
}
