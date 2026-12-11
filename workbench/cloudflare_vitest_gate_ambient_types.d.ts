/// <reference types="@cloudflare/vitest-pool-workers" />

interface Env {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  DEV_LOG_COORDINATOR: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
}

declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {}
}
