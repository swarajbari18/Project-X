# Engineering lesson 9: Worker `fetch`, and AsyncLocalStorage

**Taught on:** 27 November 2026, during workbench plan 1 dev log planning.

**Why this lesson exists.** Swaraj needed to see how two overlapping API calls (`/api1` and `/api2`) keep separate dev logs when the code uses **one** `AsyncLocalStorage` object in the module.

**Labels:** **Fact** (from Cloudflare docs and plan 1 rules), **Plan** (workbench behaviour locked in plan 1).

---

## 1. What happens when you `curl` the dev server

**Step 1.** Your machine sends an HTTP request: URL, method, headers, body.

**Step 2.** Cloudflare (or `wrangler dev` locally) chooses a **Worker script** that is wired to that URL.

**Step 3.** The runtime calls **your** function:

```text
fetch(request, env, ctx)
```

That is **not** `fetch` as in “call a URL from JavaScript”. It is the **name Cloudflare uses for the front door** of the Worker.

**Step 4.** **You** wrote that function. **You** decide what `/api1` and `/api2` do, usually by reading the path:

```text
const path = new URL(request.url).pathname
if (path === "/api1") { ... }
if (path === "/api2") { ... }
```

There is no FastAPI-style list of decorated routes unless **you** build a router inside `fetch`.

**Plan (PR9, PR11):** Each watched component has one `main` file. That file exports `fetch` (often wrapped once by workbench machinery).

---

## 2. What `request`, `env`, and `ctx` are

| Argument | Plain meaning | Example |
|---|---|---|
| **`request`** | This one HTTP message | URL `http://127.0.0.1:8787/api1`, method `POST`, JSON body |
| **`env`** | Named handles from `wrangler.toml` | `env.RUN_STORE` to call the run-store Durable Object namespace; secrets and vars |
| **`ctx`** | This one request’s lifetime hooks | `ctx.waitUntil(promise)` keeps the isolate alive after the response is sent so a dev log batch can finish (**DL6**) |

Cloudflare creates `request` and `ctx` **per HTTP call**. You do not create them.

---

## 3. Worker, isolate, and “parallel” requests

**Worker** = the whole uploaded script (front door `fetch` + exported Durable Object classes).

**Isolate** = one JavaScript engine sandbox running that script.

**Fact (Cloudflare):** One isolate has **one thread** for your JavaScript. Many requests can be **in flight**, but they **take turns** running code unless they are **waiting** on I/O (`await fetch`, Durable Object call, and similar).

**Fact (Cloudflare):** You are **not** told whether two curls use the same isolate or two isolates. Do not rely on either for correctness.

**Not the same as AWS Lambda:** Lambda often gives you a fresh execution environment per concurrent invocation. Workers **may** run many requests on one isolate.

**Not Docker “drop when full”:** Workers hit different limits (daily requests, CPU time per request, memory per isolate, subrequest count). Behaviour depends on which limit breaks.

---

## 4. Why module globals are dangerous

This module loads **once**:

```text
let currentRun = null   // BAD for per-request identity
```

Two overlapping `fetch` calls can overwrite `currentRun`. Dev logs mix.

**Plan (DL9 measured fact):** A plain module variable linked **183 of 240** calls under load. **AsyncLocalStorage** linked **240 of 240**.

---

## 5. AsyncLocalStorage — one object, many requests

**AsyncLocalStorage** is a Node/Workers API.

**You create one instance** in a module:

```text
const als = new AsyncLocalStorage()
```

That object is **shared** by every request that hits this isolate.

**Per request**, workbench code does:

```text
als.run(contextForThisRequest, () => {
  // handle the HTTP request and all async continuations started here
})
```

While code runs inside that callback (and async work it started),:

```text
als.getStore()  →  contextForThisRequest
```

Another request’s `als.run(otherContext, ...)` gets **otherContext** when **its** code runs.

**So:**

| Wrong picture | Right picture |
|---|---|
| One new `AsyncLocalStorage` per API | **One** `als` variable; **many** `run()` calls with **different** context values |
| Map keyed by recording key inside ALS | `getStore()` returns **one whole context object** for **this** request chain |
| Recording key in ALS is how you “look up” the run | Logging reads the context; the **recording key is a field inside** that object (tier 1) |

**Plan:** `read_watched_recording_context.ts` holds the single `AsyncLocalStorage` instance. `run_inside_watched_recording_context.ts` calls `als.run`. `hold_dev_log_lines_until_send.ts` keeps the batch buffer for the **same** active `run`, not a global array.

---

## 6. Durable Objects and another isolate

When the Worker calls a Durable Object, that object runs in a **different** isolate.

`getStore()` from the Worker **does not** automatically exist inside the DO.

**Plan (WR7):** Serialize `WatchedRecordingContext` on the call, deserialize at the DO door, call `als.run` again there.

---

## 7. Tier 2 scratch and concurrent curls

Two curls → two `fetch` calls → (when tier 2 is allowed) two `als.run` chains → two batch buffers → two **ephemeral watch keys** on the envelopes.

**Plan (DL33, DL34):** Tier 2 must **not** merge logs because `run` is empty on lines or because batches arrived close together in time.

---

## Connections

- Builds on **lesson 6** (`fetch` as front door, bindings in `env`).
- Builds on **lesson 5** (event loop, `await`).
- Used by workbench plan 1 **DL17**, **wrap_worker_handler_for_watched_run**, dev log batching.