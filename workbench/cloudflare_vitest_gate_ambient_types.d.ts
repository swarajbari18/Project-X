/// <reference types="@cloudflare/vitest-pool-workers" />

interface Env {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  NAMED_CLOCK_ALARM_PROBE: DurableObjectNamespace;
  NAMED_CLOCK_ALARM_SCHEDULE_LEDGER: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  /** Host passthrough for requires_simulation gate rows (empty when unset). */
  WORKBENCH_SIMULATION_BASE_URL?: string;
}

declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {}
}

/** Text files imported as text by the gate (Vite's `?raw`). */
declare module "*?raw" {
  const text: string;
  export default text;
}
