/**
 * The live save-flow check’s own entry (test code).
 *
 * It is the Worker the check runs under its own wrangler file
 * (tests/gate/wrangler_for_save_flow_check.toml). It exports the registrar’s
 * four store classes - the business register as one subclass with a single
 * injected fault: the first number write for the number the check names
 * answers as a failed write. That is the one register failure the check needs
 * (R64 / R65), and it lives here, in test code.
 *
 * Its default fetch forwards to the real watched consumer entry
 * (handle_registrar_watched_request in registrar_watched_worker_entry.ts), so
 * the check exercises the real routes, the real settings header and the real
 * store addressing.
 *
 * Product code has no switch and imports nothing from this file (R96).
 */

import {
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  AddressEntryStoreDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";
import {
  handle_registrar_watched_request,
  type RegistrarWatchedWorkerEnv,
} from "../../registrar_watched_worker_entry";

export {
  SituationStoreDurableObject,
  PersonFileStoreDurableObject,
  AddressEntryStoreDurableObject,
};

const NUMBER_WHOSE_WRITE_FAILS_ONCE = "REGISTER-WRITE-FAILS-ONCE";

export class BusinessRegisterStoreDurableObjectWithOneInjectedFailure extends BusinessRegisterStoreDurableObject {
  private already_failed = false;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (
      !this.already_failed &&
      request.method === "POST" &&
      url.pathname === "/list_situation_under_number"
    ) {
      const body = (await request.clone().json()) as { number?: string };
      if (body.number === NUMBER_WHOSE_WRITE_FAILS_ONCE) {
        this.already_failed = true;
        return new Response("the check’s one injected register failure", {
          status: 503,
        });
      }
    }
    return super.fetch(request);
  }
}

export default {
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return handle_registrar_watched_request(request, env, ctx);
  },
};
