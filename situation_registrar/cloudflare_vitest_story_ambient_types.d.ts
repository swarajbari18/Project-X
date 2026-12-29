/// <reference types="@cloudflare/vitest-pool-workers" />

interface RegistrarStoryEnv {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  SITUATION_STORE: DurableObjectNamespace;
  PERSON_FILE_STORE: DurableObjectNamespace;
  ADDRESS_ENTRY_STORE: DurableObjectNamespace;
  BUSINESS_REGISTER_STORE: DurableObjectNamespace;
  TEND_SHOP: string;
  TEND_AUTHOR: string;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
}

declare module "cloudflare:test" {
  interface ProvidedEnv extends RegistrarStoryEnv {}
}
