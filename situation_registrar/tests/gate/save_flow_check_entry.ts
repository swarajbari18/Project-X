/**
 * The live save-flow check’s own entry (test code).
 *
 * It is the Worker the check runs under its own wrangler file. It exports the
 * registrar’s four store classes unchanged, and it wraps the business register
 * object’s fetch with one injected fault: the first number write for the
 * number the check names answers as a failed write. That is the one register
 * failure the check needs (R64 / R65), and it lives here, in test code.
 *
 * Product code has no switch and imports nothing from this file (R96).
 */

import {
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  AddressEntryStoreDurableObject,
  SituationStoreDurableObject,
} from "../../situation_durable_object";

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
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    // The situation object is reached by binding; this Worker serves nothing.
    void env;
    void ctx;
    return new Response(`The save-flow check entry has no route for ${new URL(request.url).pathname}.`, {
      status: 404,
    });
  },
};
