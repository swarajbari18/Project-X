/** Same path string as clocks/named_clock_durable_object_alarm_bridge (keep in sync). */
const WORKBENCH_FIRE_NAMED_CLOCK_ALARM_PATH =
  "/workbench_fire_alarm_due_to_named_clock";

/**
 * Probe Durable Object for SD3: counts how many times its alarm handler ran.
 * The workbench named-clock bridge fires it through a dedicated POST path.
 * Lives beside the gate Worker entry so clock test imports do not reload it.
 */
export class NamedClockAlarmProbeDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  private async bump_alarm_run_count(): Promise<number> {
    const current =
      (await this.state.storage.get<number>("alarm_handler_run_count")) ?? 0;
    const next = current + 1;
    await this.state.storage.put("alarm_handler_run_count", next);
    return next;
  }

  async alarm(): Promise<void> {
    await this.bump_alarm_run_count();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (
      request.method === "POST" &&
      url.pathname === WORKBENCH_FIRE_NAMED_CLOCK_ALARM_PATH
    ) {
      const count = await this.bump_alarm_run_count();
      return Response.json({ alarm_handler_run_count: count });
    }
    if (
      request.method === "GET" &&
      url.pathname === "/alarm_handler_run_count"
    ) {
      const count =
        (await this.state.storage.get<number>("alarm_handler_run_count")) ?? 0;
      return Response.json({ alarm_handler_run_count: count });
    }
    return new Response("named clock alarm probe route not found", {
      status: 404,
    });
  }
}

export default NamedClockAlarmProbeDurableObject;
