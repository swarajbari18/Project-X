# Spec 01: Send times and saved steps

<!-- Sources: knowledge_base/architecture/shared_language_model_allowance/high_level_architecture.md; knowledge_base/architecture/section_7_boundary_model.md. Rule codes in comments below. Locked conversation: multi-allowance picture + three folders, 10 Dec 2026. -->

**Component.** Shared language-model allowance — how every Tend caller shares outside language-model cloud accounts without exceeding each account’s rate limit.

**What this Spec is for.** Many parts of Tend, working for many businesses, need answers from outside language-model services. Tend may use **more than one** cloud account (for example one NVIDIA account and one Cloudflare Workers AI account). Each cloud account has its own rate limit: at most **N** requests in any rolling 60 seconds for that account and model. Each request must get a time at which it may be sent on **that** account’s line. No request may be held in a shared place — only where it already lives, on the caller. <!-- HLD §1; multi-allowance lock 10 Dec 2026 -->

---

## Words used here

- **Tend.** The product. It does ongoing work for many businesses at once.
- **Situation.** One ongoing piece of work Tend does for one business.
- **Step.** One unit of work inside a caller that may need a model answer.
- **Prompt.** The text Tend sends to the model.
- **Provider.** An outside company whose language-model HTTP service Tend calls (for example NVIDIA cloud or Cloudflare Workers AI).
- **Cloud account.** One provider login / billing account Tend uses for model calls.
- **Allowance.** One cloud account paired with one model, and one configured number **N**: how many requests that pair accepts in any rolling 60 seconds. Example: NVIDIA main model with N = 40; Workers AI with N = 300. Tend may have many allowances at once.
- **Allowance name.** The unique label for one allowance. It is the only key the gateway uses to open the matching send-time counter. Examples of shape (not locked strings): `nvidia_main`, `workers_ai_main`.
- **N.** The rate-limit number for one allowance. The send-time counter for that allowance name holds the authoritative N. A caller never invents N on each invoke.
- **Provider profile.** In the ask-the-model module: allowance name plus the HTTP URL and secret used to call that provider after a booking. Profiles live with ask-the-model, not in the gateway or counter.
- **Cloudflare.** The company whose servers run Tend's code.
- **Durable Object.** A Cloudflare program of which exactly one copy runs at a time for each name. It handles one event at a time. It has its own SQLite store.
- **Cloudflare Worker.** A Cloudflare program that runs as many copies as needed. The copies share no memory.
- **Binding.** A setting that lets one Cloudflare program call another by name without the public internet. A **service binding** reaches a Cloudflare Worker. A **Durable Object binding** reaches one named Durable Object.
- **Caller.** A Durable Object that needs a model answer. <!-- HLD §14; section_7 parts -->
- **Situation worker.** The Durable Object that handles one situation. It is not a Cloudflare Worker. It is a caller.
- **Conversation manager.** The Durable Object that writes the reading of each arrival and makes a routing choice when fixed code cannot. It is a caller.
- **Communication layer.** The part that writes messages. It uses the model. It is a neighbour of this Spec.
- **Memory and knowledge (AI part).** The part that runs before each loop step and uses the model. It is a neighbour of this Spec.
- **Configuration path.** The only writer of the **allowed allowance names**, of each allowance’s **N**, and of the **safety margin**. A caller never writes those shared values. <!-- HLD §12 -->
- **Gateway worker.** One Cloudflare Worker program. It is the shared door for “when may I send?”. It does **not** store send times. It checks the allowance name, opens the send-time counter Durable Object for that name, returns the delay, and absorbs overloaded and retryable counter faults (pause rule C and attempt / wall-clock budgets).
- **Send-time counter.** One Durable Object **class**; **one instance per allowance name**. That instance stores exactly **N** send-time slots for **that** allowance and **updates** a slot in place on each booking (fixed ring — not an append-forever log). Two cloud accounts never share one counter instance.
- **Ask-the-model module.** One shared TypeScript folder imported into every caller. It is the only way a step calls a language model. It owns booking/wait/crash recovery **and** the cloud call. The step’s public entry is **`invoke`**.
- **Invoke.** The step’s one call: get a send-time permission, wait if needed, call the cloud through a transport strategy, return the answer (or book again on HTTP 429 / closed window / crash mid-call). The step never calls the gateway or the provider directly.
- **Conversation.** An ordered list of **messages** sent to the model.
- **Message.** One turn in a conversation: a **role** and **content**. Roles are **`system`**, **`user`**, **`assistant`**, and **`tool`** (a tool result also carries `tool_call_id`). This is the OpenAI-compatible chat shape. Tend does not use LangChain HumanMessage / AIMessage types.
- **Generation settings.** Thin knobs on one invoke: temperature, max_tokens (or max_completion_tokens where the cloud requires it), **stream** (default **false**), optional stop. Other knobs stay out until a Tend stage needs them.
- **Transport strategy.** One shared send contract with one implementation per cloud transport (OpenAI-compatible HTTP; Workers AI binding). The provider profile picks which strategy runs.
- **Booking.** One answer of a send-time counter. It books one send time and replies with the delay.
- **Send time.** An absolute moment, in milliseconds since 1 January 1970, at which one request may be sent on that allowance.
- **Delay.** A relative number of milliseconds: call the provider this long after the delay arrives.
- **Safety margin.** A configured number of milliseconds added into every booking. It covers Tend's own lateness and differences in how the provider counts.
- **Booking window.** The stretch from a booking's send time until that send time plus the safety margin. A booking may be used only inside its window. <!-- HLD A2 A3 -->
- **Saved step.** A row in the caller's own store: which step to resume, and the booking's send time. Its state is waiting, sending, or answered. A delay of 0 writes no saved step.
- **Alarm.** A wake-up time stored with a Durable Object. Each Durable Object has one alarm. It wakes the object even after Cloudflare removed the object from memory.
- **Output gate.** A Durable Object rule. Outgoing network messages are held until the last database write is confirmed. <!-- HLD §2; Cloudflare output gate -->
- **In-flight list.** In the caller's memory, never stored: the list of provider calls that have left and have not yet returned. One list for the whole object.
- **Wait 1.** Waiting for the delay answer. It is short.
- **Wait 2.** Waiting out a delay greater than 0. It may last hours. It lives only in a saved step and an alarm, never in a timer held in memory. <!-- HLD A6 -->
- **HTTP 429.** The provider's answer meaning too many requests.
- **Overloaded error.** Cloudflare's answer when too many calls arrive at a Durable Object at once.
- **Retryable error.** Cloudflare's answer for a passing fault when calling a Durable Object, such as a restart.
- **Newest-version rule.** Before Tend acts on a decision, it checks the newest version of the situation. A decision made on an older version is thrown away and remade. Just before an irreversible action, the version is checked once more. <!-- IB-20 -->

---

## Many allowances: what must not be misread

<!-- Multi-allowance lock 10 Dec 2026; HLD §2 §6 §7; level_3 one instance per allowance -->

1. Tend may use **many** allowances at the same time (many cloud accounts / models).
2. Each allowance has **exactly one** send-time counter Durable Object, named by its **allowance name**.
3. There is **exactly one** gateway worker **program**. It routes by allowance name. It is not itself the per-account counter.
4. The authoritative **N** for an allowance lives on **that** allowance’s counter (written only by the configuration path). Invoke must not treat a caller-supplied N as authoritative.
5. After a booking, the **ask-the-model** module calls the provider **URL** from the chosen **provider profile**. The gateway and counter never see the prompt, the URL call, or the provider secret. <!-- HLD A5 -->
6. Two allowances never share one booking line. NVIDIA’s N = 40 and Workers AI’s N = 300 are separate counters.

```mermaid
flowchart LR
  caller["Caller + ask_the_model"]
  gw["Gateway worker<br/>one program"]
  c1["Send-time counter<br/>allowance name A<br/>own N"]
  c2["Send-time counter<br/>allowance name B<br/>own N"]
  p1["Provider URL for A"]
  p2["Provider URL for B"]

  caller -->|"when may I send?<br/>allowance name only"| gw
  gw --> c1
  gw --> c2
  c1 -->|"delay"| gw
  c2 -->|"delay"| gw
  gw -->|"delay"| caller
  caller -->|"prompt after booking"| p1
  caller -->|"prompt after booking"| p2
```

**Numbered (same picture):**

1. Caller step → ask_the_model with prompt and which **provider profile** (hence which allowance name).
2. Ask_the_model → gateway over a **service binding**: allowance name only.
3. Gateway checks the name against its fixed allowed list. <!-- HLD A12 -->
4. Gateway opens the Durable Object for that name and asks it to book.
5. That counter returns a delay using **its** N.
6. Gateway returns the delay to ask_the_model.
7. Ask_the_model calls **that profile’s** HTTP URL with the prompt (immediately if delay 0, or after Wait 2).

---

## Folder structure

<!-- Subcomponent = responsibilities that change together. -->

A **folder** in this Spec is one **subcomponent**: a grouping of responsibilities that naturally change together. These three folders are the code layout for this Spec:

| Folder | Responsibilities that change together | Cloudflare form |
|---|---|---|
| **send_time_counter** | Book send times; store last N send times for one allowance; answer with delay | One Durable Object **class**; one **instance per allowance name** |
| **gateway_worker** | Check allowance name against fixed list; open the matching counter; absorb overloaded and retryable faults | One Cloudflare Worker program |
| **ask_the_model** | `invoke` facade; provider profiles; gateway client; Wait 2 / saved steps / alarm; universal conversation messages; generation settings; transport strategies (OpenAI-compatible HTTP and Workers AI binding); map provider errors; book again on 429 / closed window / crash | Shared TypeScript folder imported by every caller |

There is **no** separate code folder named configuration. Allowed names, each N, and the safety margin are written by the **configuration path** into the shared runtime the gateway and counters read. Provider URLs, binding names, and secrets live only in **ask_the_model** provider profiles.

**How code is shared across Tend components.** The ask_the_model folder is **one shared import** in this repository (not copy-pasted into each component). Each caller’s Wrangler config holds a **service binding** to the one gateway worker. Wrangler bundles whatever the caller entry imports. The gateway is **called**, not duplicated. Workbench packaging is a separate product surface and is not this Spec’s gateway.

**What ask_the_model is not.** It is not permission-only. It is not LangChain. Provider strategies are **files inside this folder**, not a separate top-level folder and not code the step owns.

**Folder interaction (sequence):**

```mermaid
sequenceDiagram
    participant Step as Caller step
    participant ATM as ask_the_model
    participant GW as gateway_worker
    participant STC as send_time_counter instance
    participant Prov as Provider URL

    Step->>ATM: invoke(conversation, profile, settings)
    ATM->>GW: when may I send? (allowance name only)
    GW->>STC: book for this name
    Note over STC: one DO instance for this allowance; uses its N
    STC-->>GW: delay
    GW-->>ATM: delay
    alt delay is 0
        ATM->>Prov: conversation via transport strategy
        Prov-->>ATM: answer
        ATM-->>Step: answer
    else delay greater than 0
        Note over ATM: saved step waiting plus alarm
        ATM-->>ATM: alarm wake inside booking window
        Note over ATM: write sending confirmed
        ATM->>Prov: conversation via transport strategy
        Prov-->>ATM: answer
        ATM-->>Step: answer
    end
```


---

## ask_the_model: mechanism

<!-- HLD §8 A4 A7; Strategy + Facade -->

**Product job.** Turn “I need a model answer” into one booked, safely timed cloud call, and hand the answer back to the step.

**Public surface.** The step calls **`invoke(conversation, provider profile, generation settings)`**. That call gets permission, waits if needed, sends through a transport strategy, and returns the answer. The step never talks to the gateway or to the provider. A separate “get permission only” entry is not the step’s API.

**Patterns.**

| Pattern | Problem | Check |
|---|---|---|
| Facade | The step wants one call | Step imports only `invoke` and the conversation / profile / settings types |
| Strategy | Same invoke, different cloud transports | New cloud = new strategy file + profile field; facade unchanged |
| State | Wait 2 and crash recovery | Saved-step states are waiting, sending, answered only |

**Universal conversation.** Every strategy accepts the same message list (`system` / `user` / `assistant` / `tool`). Strategies map that list to the wire (identity for OpenAI-compatible HTTP; small reshape for some Workers AI binding models).

**Generation settings (first ship).** temperature; max_tokens (or max_completion_tokens where required); stream default **false**; optional stop. Other knobs stay out until a Tend stage needs them.

**Transports.**

| Strategy | What runs | Used for |
|---|---|---|
| OpenAI-compatible HTTP | `fetch` to chat completions | NVIDIA NIM-style endpoints; Cloudflare Workers AI OpenAI-compatible REST |
| Workers AI binding | `env.AI.run(model, payload)` | In-Worker binding when the profile selects it |

Same model id on two clouds can use different strategies. The **provider profile** picks allowance name, transport kind, URL or binding, secrets, and default model.

**Rejected.**

- ask_the_model as permission-only, with the step or another folder owning the cloud call — step would see 429 and retries.
- LangChain message types and LangChain as the client.
- One fat file mixing wait/alarm with every cloud’s wire quirks.
- Caller-supplied N as authoritative on invoke — N lives on the send-time counter for the allowance name.

---

## ask_the_model: files

<!-- ask_the_model file map and module law -->

**Folder Given.** A caller Durable Object hosts this import; a service binding to the gateway exists; the step will call `invoke`.

| File | What it holds | Functions vs types |
|---|---|---|
| `invoke.ts` | Facade: permission → wait if needed → transport → answer; book-again; in-flight list in memory | Functions (orchestration) |
| `ask_gateway_for_send_time.ts` | Service binding: allowance name only → booking ok (delay + send time + margin), refuse, or lasting fault | Plain functions |
| `hold_wait_in_saved_step.ts` | Saved-step rows; waiting / sending / answered; alarm; sending before call; crash recovery; window uses booked send time + margin from the gateway | Functions + row type |
| `provider_profile.ts` | Allowance name; transport kind; base URL or binding name; secret/env refs; default model | Types + validate helpers |
| `conversation_messages.ts` | Message roles and conversation list | Types + small builders |
| `generation_settings.ts` | Thin knobs and defaults (stream false) | Types + defaults/validate |
| `provider_transport.ts` | Strategy send contract | Interface / type only |
| `call_openai_compatible_http.ts` | OpenAI-compatible `fetch` chat completions | Functions implementing the strategy |
| `call_workers_ai_binding.ts` | `env.AI.run` binding path | Functions implementing the strategy |
| `map_provider_errors.ts` | HTTP 429 → book again; other failures → typed outcomes for the facade | Plain functions |
| `index.ts` | Public exports: `invoke` + conversation / profile / settings types only | Re-exports |

### How the files interact

**Delay 0** means the gateway returns “call now”: ask_the_model does not write a saved-step row.  
**Wait 2** means the delay is greater than 0: ask_the_model writes a saved step, points the caller’s alarm, may leave memory, wakes later, and — when the wake is still inside the booking window — marks **sending** and calls the cloud on **that** booking. It does **not** wait for a later delay-0 answer before calling the provider.  
**Window closed → book again** is only the late-alarm failure path: the wake landed after send time plus the safety margin, so that booking must not be used; ask_the_model asks the gateway for a new delay.

Transports never call the gateway. The wait file never calls the provider. Only `invoke.ts` orchestrates.

#### Path 1 — delay 0

```mermaid
sequenceDiagram
    participant Step
    participant Inv as invoke_ts
    participant Prof as provider_profile_ts
    participant Msg as conversation_messages_ts
    participant Gen as generation_settings_ts
    participant GW as ask_gateway_for_send_time_ts
    participant T as provider_transport_ts
    participant HTTP as call_openai_compatible_http_ts
    participant Bind as call_workers_ai_binding_ts
    participant Err as map_provider_errors_ts
    participant Idx as index_ts

    Note over Idx: Step imported invoke via index_ts only
    Step->>Inv: invoke conversation profile settings
    Inv->>Prof: resolve and validate profile
    Inv->>Msg: validate conversation
    Inv->>Gen: apply defaults stream false
    Inv->>GW: allowance name only
    GW-->>Inv: delay 0
    Note over Inv: hold_wait_in_saved_step_ts not used on this path
    alt profile says OpenAI-compatible HTTP
        Inv->>T: send
        T->>HTTP: fetch chat completions
        HTTP-->>Err: status and body
    else profile says Workers AI binding
        Inv->>T: send
        T->>Bind: env.AI.run
        Bind-->>Err: result or fault
    end
    alt 429
        Err-->>Inv: book again
        Inv->>GW: allowance name only again
    else ok
        Err-->>Inv: assistant text
        Inv-->>Step: answer
    end
```

**Numbered (Path 1):**

1. Step imports `invoke` through `index.ts` only.
2. Step → `invoke.ts` with conversation, profile, and settings.
3. `invoke.ts` → `provider_profile.ts`: resolve and validate.
4. `invoke.ts` → `conversation_messages.ts`: validate conversation.
5. `invoke.ts` → `generation_settings.ts`: apply defaults (stream false).
6. `invoke.ts` → `ask_gateway_for_send_time.ts`: allowance name only → delay 0.
7. `hold_wait_in_saved_step.ts` is not called on this path.
8. `invoke.ts` → `provider_transport.ts` → `call_openai_compatible_http.ts` or `call_workers_ai_binding.ts`.
9. Result → `map_provider_errors.ts`: 429 → book again (back to step 6); success → assistant text to the step.

#### Path 2 — Wait 2, book and wait

```mermaid
sequenceDiagram
    participant Step
    participant Inv as invoke_ts
    participant Prof as provider_profile_ts
    participant Msg as conversation_messages_ts
    participant Gen as generation_settings_ts
    participant GW as ask_gateway_for_send_time_ts
    participant Wait as hold_wait_in_saved_step_ts
    participant Alarm as Caller_alarm

    Step->>Inv: invoke conversation profile settings
    Inv->>Prof: resolve profile
    Inv->>Msg: validate conversation
    Inv->>Gen: apply defaults
    Inv->>GW: allowance name only
    GW-->>Inv: delay greater than zero
    Inv->>Wait: write waiting with send time
    Inv->>Wait: point alarm at earliest due
    Note over Inv,Alarm: Wait 2 may last hours
    Alarm->>Inv: alarm fires
    Inv->>Wait: load due rows
```

#### Path 2 — after wake, inside booking window (happy path)

After a timely alarm, permission for this booking already exists. Ask_the_model marks **sending**, then calls the provider. It does not ask the gateway again first, and it does not require delay 0.

```mermaid
sequenceDiagram
    participant Inv as invoke_ts
    participant Wait as hold_wait_in_saved_step_ts
    participant T as provider_transport_ts
    participant HTTP as call_openai_compatible_http_ts
    participant Bind as call_workers_ai_binding_ts
    participant Err as map_provider_errors_ts
    participant Step

    Inv->>Wait: write sending confirmed
    Inv->>T: send
    alt OpenAI-compatible HTTP
        T->>HTTP: fetch chat completions
        HTTP-->>Err: outcome
    else Workers AI binding
        T->>Bind: AI run
        Bind-->>Err: outcome
    end
    alt outcome ok
        Inv->>Wait: write answered then remove
        Inv-->>Step: answer
    else outcome book again
        Note over Inv: invoke asks gateway again
    end
```

#### Path 2 — after wake, booking window closed (late-alarm failure only)

```mermaid
sequenceDiagram
    participant Inv as invoke_ts
    participant Wait as hold_wait_in_saved_step_ts
    participant GW as ask_gateway_for_send_time_ts

    Inv->>Wait: due row window closed
    Inv->>GW: book again
    GW-->>Inv: new delay
```

**Numbered (full Path 2):**

1. Step → `invoke.ts`: conversation, profile, settings.
2. `invoke.ts` → `provider_profile.ts`: resolve profile.
3. `invoke.ts` → `conversation_messages.ts`: validate conversation.
4. `invoke.ts` → `generation_settings.ts`: apply defaults (stream false).
5. `invoke.ts` → `ask_gateway_for_send_time.ts`: allowance name only.
6. Gateway client returns ok with delay greater than 0, absolute send time T, and safety margin.
7. `invoke.ts` → `hold_wait_in_saved_step.ts`: write **waiting** with that send time T and margin.
8. `invoke.ts` → `hold_wait_in_saved_step.ts`: point the alarm at the earliest due time.
9. Wait 2 runs (may last hours; the object may leave memory).
10. Alarm → `invoke.ts`: alarm handler runs.
11. `invoke.ts` → `hold_wait_in_saved_step.ts`: load due rows.
12. If the booking window is **open**: write **sending** (confirmed), then `provider_transport.ts` → HTTP `fetch` or `AI.run`. This is the normal wake.
13. If the booking window is **closed**: that booking is spent; `invoke.ts` → gateway client → book again → new delay. This is only the late-alarm failure path.
14. Transport result → `map_provider_errors.ts`.
15. If ok: write **answered**, remove the row, return the answer to the step.
16. If 429, or a crash left a **sending** row with nothing in flight: book again via the gateway.

### Folder principles

- **Facade.** The step wants one call and must never manage rate limits or HTTP 429. Only `invoke` and the conversation / profile / settings types are public through `index.ts`.
- **Strategy.** NVIDIA-style HTTP and Workers AI binding are different wires for the same job. One send contract; the provider profile picks the implementation file.
- **State.** A long delay must survive the object leaving memory. Saved-step states are waiting → sending → answered only.
- **No extra surface until a stage needs it.** No LangChain. No full hyperparameter zoo. Stream stays false on first ship; transports reject `stream: true`.

### Security (six questions for this folder)

1. Which security branches? (secrets, AI/agent, isolation, network allowlist, overload, logging, hardening)
2. Whose data moves?
3. Cross-shop failure?
4. AI as attacker (hostile text in messages)?
5. Kill switch?
6. New reach (new URL / binding / field)?

**Shared answers for this folder.**

- Conversation may hold business content. The shared gateway and send-time counters never see it.
- Cross-shop failure does not travel through gateway or counter content. A runaway invoke can still fill a shared allowance line; a hard per-step cap is not part of this folder’s file law.
- Model output is **data** for the step. This folder never treats it as instructions.
- Stop new bookings by removing names from the gateway’s allowed list / configuration path.
- Every provider URL or AI binding is new outbound reach. Profiles are allowlist-shaped config, not free caller strings without validation.

### Module law per file

#### `invoke.ts`

**Job.** Run the full product call: validate → permission → wait if needed → send → map errors → answer or book again.

**File Given.** The caller hosts ask_the_model; the gateway binding exists; the step called `invoke`.

**Data shapes.**

- **In-flight list** (memory only): set of ids for cloud calls that have left and have not yet returned; one list for the whole Durable Object.
- Orchestration locals: resolved profile, validated conversation, settings, current booking ok fields (`delay_ms`, `send_time_ms`, `safety_margin_ms`), optional saved-step id.

**Algorithm.** Validate → ask gateway for booking → on refused or lasting fault, surface to the step policy path without calling the provider → on ok: if `delay_ms` is 0, send now; if greater than 0, write waiting with **gateway** `send_time_ms` and `safety_margin_ms`, set alarm, and return control until the alarm. On wake, for each due row: closed window (`now` after send time + margin from that row) → book again; else write sending → send → on success answered and return; on 429 or crash leftover sending → book again. Always re-point the alarm. Catch errors before return so the next alarm is set. When several rows are due, send them **one after another** (not in parallel) so the allowance line stays safer.

**Calls.** provider_profile, conversation_messages, generation_settings, ask_gateway_for_send_time, hold_wait_in_saved_step, provider_transport, map_provider_errors.  
**Never.** Export transports to the step; wait with a timer held only in memory; call the cloud before **sending** is confirmed for a saved step; treat a caller-passed N as authoritative.

**Negative preparation.** Double invoke on the same step; lasting gateway failure; alarm late past the window; object crash mid-fetch; two due rows at once.

**Security.** Passes env to transport and does not log secrets. Returns model text as data. Network only through a strategy. Book-again absorbs overload from 429. Fail closed if the profile is invalid. New reach only through the profile’s transport.

#### `ask_gateway_for_send_time.ts`

**Job.** Ask the gateway for one booking for one allowance name.

**File Given.** A service binding to the gateway is on `env`.

**Data shapes.** Input: allowance name string only. Output matches the shared gateway envelope: ok with `delay_ms`, `send_time_ms`, and `safety_margin_ms`; or refused name; or lasting fault. No conversation fields.

**Algorithm.** Call the gateway over the service binding with **only** the allowance name. Parse the shared envelope. This client stays thin: the gateway absorbs overloaded and retryable faults. On lasting fault or refused name, return that typed outcome to `invoke`. On ok, hand `delay_ms`, `send_time_ms`, and `safety_margin_ms` to `invoke` (Wait 2 stores send time and margin from this booking).

**Calls.** Cloudflare service binding only.  
**Never.** Send prompt, business id, URL, secret, or N; invent send time from caller clock when the gateway already returned `send_time_ms`.

**Negative preparation.** Unknown name (gateway refuses); binding missing; malformed ok body (missing send time or margin).

**Security.** Isolation: no shop id on the wire. Network: binding, not the public internet. Logging: name only. Kill switch: empty allowed list fails at the gateway. New reach: only the bound gateway Worker.

#### `hold_wait_in_saved_step.ts`

**Job.** Persist Wait 2; mark sending before the cloud call; recover from crash; keep the alarm at the earliest due time.

**File Given.** Caller SQLite and one alarm are available; `invoke` asked to hold a wait or handle a wake; the booking’s `send_time_ms` and `safety_margin_ms` came from the gateway ok envelope.

**Data shapes — SavedStepRow.**

- `step_resume_id` — which step to continue
- `send_time_ms` — absolute send time from the gateway/counter booking (not recomputed from caller clock alone)
- `safety_margin_ms` — the safety margin that booking used (from the same gateway ok)
- `state` — `waiting` | `sending` | `answered`
- `answer` — optional text when answered
- `conversation` — the conversation blob needed on wake so the wake path does not invent messages
- `profile_name` — which profile to use on wake

**Algorithm.** Insert waiting with that send time and margin; set alarm to the minimum due time. On wake, load due rows. If now is after `send_time_ms + safety_margin_ms` → spent, signal book-again. If waiting and inside the window → write sending and return ready-to-send. If sending and not in the in-flight list → book-again. If answered → return the stored answer and delete the row.

**Calls.** Caller database and alarm API only.  
**Never.** Call the gateway or the provider.

**Negative preparation.** Deploy mid-wait (row shape must stay readable across deploys); alarm handler throws (set the next alarm before return); duplicate due rows.

**Security.** Row may hold conversation and lives only in that caller’s Durable Object. Do not dump prompts into Level A product traces. Stored text remains data at wake. New reach: none.

#### `provider_profile.ts`

**Job.** Name one cloud line: allowance plus how to call it.

**File Given.** Config and env are available to the caller.

**Data shapes — ProviderProfile.**

- `allowance_name` — gateway key
- `transport` — `openai_compatible_http` | `workers_ai_binding`
- `base_url` — for HTTP (required when transport is HTTP)
- `binding_name` — for example `AI` for `env.AI` (required when transport is binding)
- `secret_env_key` — name of the env secret, not the secret value in the type
- `default_model_id` — string the cloud expects

**Algorithm.** Load and validate. Reject unknown transport. Reject an HTTP profile without `base_url`. Reject a binding profile without binding.

**Calls.** Env and config read only.  
**Never.** Perform fetch or a gateway call.

**Negative preparation.** Missing secret; typo allowance name; transport mismatch.

**Security.** Types hold secret **refs** only; values come from env at send time. `base_url` comes from config, not from free text from the model or from shop CRM input. Registering a profile is new outbound reach and stays off until reviewed. Kill switch: remove the profile or fail validate.

#### `conversation_messages.ts`

**Job.** Universal conversation type every strategy accepts.

**File Given.** The step (or stage) built a conversation for `invoke`.

**Data shapes.**

- **Message:** `{ role: 'system' | 'user' | 'assistant' | 'tool', content: string, tool_call_id?: string }`
- **Conversation:** ordered `Message[]`
- Validate: tool messages require `tool_call_id`; content rules match product needs.

**Algorithm.** Validate shape. No wire mapping here (transports map).

**Calls.** None outbound.  
**Never.** Import LangChain message classes; invent “human” / “ai” roles.

**Negative preparation.** Empty conversation; hostile content in user or system text — still passed as data, not obeyed as code.

**Security.** Prompt injection lives in content; this file only types and validates. Control plane stays in Tend stages. No shop field here. Do not stringify full conversations into product traces by default. New reach: none.

#### `generation_settings.ts`

**Job.** Thin knobs and defaults.

**File Given.** `invoke` received optional settings.

**Data shapes — GenerationSettings.**

- `temperature?: number`
- `max_tokens?: number` (HTTP strategy maps to `max_completion_tokens` where the cloud requires it)
- `stream: boolean` — default **false**; first ship **rejects** `stream: true`
- `stop?: string | string[]`

**Algorithm.** Apply defaults. Reject unknown extra keys. Reject `stream: true` until a streaming strategy is Spec’d.

**Calls.** None.  
**Never.** Accept arbitrary extra keys onto the wire without an allowlist.

**Negative preparation.** Negative `max_tokens`; `stream: true`; huge `max_tokens`.

**Security.** Caps unbounded generation at the settings layer where product policy applies. Cross-shop: none. New reach: none.

#### `provider_transport.ts`

**Job.** Strategy contract only.

**File Given.** `invoke` is ready to send after permission (and after the sending mark when Wait 2).

**Data shapes.**

- **TransportSendInput:** conversation, settings, profile, `env`
- **TransportSendResult:** raw status and body, or binding result, for `map_provider_errors` (narrow union: ok text | http status | binding fault)

**Algorithm.** None — interface. Registry: `profile.transport` → implementation.

**Calls.** None itself.  
**Never.** Contain provider-specific JSON for one cloud.

**Security.** This is the only extension point for new outbound. A new strategy is a new reach review. Kill switch: do not register the strategy.

#### `call_openai_compatible_http.ts`

**Job.** `fetch` chat completions in OpenAI-shaped JSON.

**File Given.** Profile transport is HTTP; `invoke` called send.

**Data shapes.** Request body: `{ model, messages, temperature?, max_tokens?, stream: false, stop? }`. Messages map 1:1 from the conversation. Auth: `Authorization: Bearer` from the env secret named by the profile.

**Algorithm.** Build the URL from `profile.base_url`; `fetch`; return status and body to the error mapper. No stream parsing on first ship.

**Calls.** Outbound HTTPS only to the profile `base_url`.  
**Never.** Gateway; AI binding; log secrets.

**Negative preparation.** Non-JSON body; timeout (treat as may-have-been-counted → book-again through errors); 401/403 vs 429.

**Security.** Secrets, HTTPS to a fixed `base_url`, AI provider reach. URL is not taken from shop input. Response content is data. Kill switch: remove profile or secret.

#### `call_workers_ai_binding.ts`

**Job.** `env.AI.run(model, payload)` when the profile says binding.

**File Given.** `env` has the AI binding; the profile selects the binding transport.

**Data shapes.** Payload: prefer `{ messages: … }` when the model supports it; otherwise map the conversation to the model-specific input on an allowlist. Result: extract assistant text for the error mapper.

**Algorithm.** `env[profile.binding_name].run(model, payload)`. No stream on first ship.

**Calls.** Workers AI binding only.  
**Never.** Put an API token in code; call public REST when the profile said binding.

**Negative preparation.** Binding missing locally; model rejects the messages shape; stream requested.

**Security.** Keyless binding. New reach: the AI binding. Kill switch: remove the AI binding from Wrangler. Binding is account-level, same isolation story as the allowance line.

#### `map_provider_errors.ts`

**Job.** Turn cloud outcomes into orchestrator actions.

**File Given.** A transport returned a result.

**Data shapes — ProviderOutcome.**

- `{ kind: 'ok', text: string }`
- `{ kind: 'book_again' }` — HTTP 429, or timeout (assumed counted)
- `{ kind: 'fail', reason: string }` — lasting failures such as 401/403

**Algorithm.** 429 → `book_again`. 2xx with a parsed assistant message → `ok`. Timeout → `book_again`. Other lasting auth failures → `fail`. This file does not retry; `invoke` books again when the outcome is `book_again`.

**Calls.** None.  
**Never.** Retry inside this file.

**Negative preparation.** Body claims success but content is empty; repeated 429 storms.

**Security.** Reason codes, not full bodies, in logs. Fail reasons are not executed as code. New reach: none.

#### `index.ts`

**Job.** Public door of the folder.

**File Given.** A Tend caller imports ask_the_model.

**Data shapes.** Re-exports only: `invoke`; `Conversation` / `Message`; `ProviderProfile` (or a safe public view); `GenerationSettings`.

**Algorithm.** None.

**Calls.** None.  
**Never.** Export the gateway client, transports, wait internals, or the error mapper.

**Security.** Smallest public surface. If a step can import the HTTP client, the Facade check fails. New reach: none beyond what `invoke` already opens.

### Compliance for this folder

- Shared parts still see no multi-business request content.
- Model output is data, not authorization.
- Secrets are not in prompts, logs, or traces.
- Profiles and URLs are allowlisted config, not model-chosen destinations.

---

## gateway_worker: mechanism

<!-- HLD §7 A5 A7 A12; pause rule C; lasting budget -->

**Product job.** Carry “when may I send?” from ask-the-model to the correct send-time counter, and absorb that counter’s temporary failures so callers never see them.

**Public surface.** One Cloudflare Worker program reached only over a **service binding**. Input: allowance name only. Output uses the **shared booking envelope**: ok with `delay_ms`, `send_time_ms`, and `safety_margin_ms` (the values from the counter’s successful book); or typed refuse (name not allowed); or typed lasting fault. The Worker holds nothing between calls.

**What it never does.** Call the language-model provider; see a prompt or an answer; store send times; open a counter for a name that is not on the fixed allowed list; surface an overloaded error to ask-the-model.

**Pause after overloaded (rule C).** When the counter refuses with overloaded, the gateway waits a **uniform random** time in **\[floor, cap\]**, then asks again with a **fresh** Durable Object reference. Floor and cap depend on how many overloaded hits this booking ask has already seen:

| Overloaded hit | Floor | Cap |
|---|---|---|
| 1 | 200 ms | 1,200 ms |
| 2 | 200 ms | 2,400 ms |
| 3 | 400 ms | 4,800 ms |
| 4 | 800 ms | 9,600 ms |
| 5 or more | min(2,000 ms, grown floor) | min(12,200 ms, grown cap) |

Cap doubles each overloaded hit until **12,200 ms**. Floor stays **200 ms** for hits 1 and 2, then grows **400 → 800 → 1,600 → max 2,000 ms**. Floor must stay strictly below cap.

**Retryable faults.** Re-ask with a fresh reference and **no** pause. Retryable re-asks count toward the same budgets.

**Budgets (lasting fault).** Stop absorbing and return a typed lasting fault when either limit hits first: **12** counter calls for this booking ask, or **20 seconds** wall clock from the start of that ask inside the gateway. Ask-the-model does not invent its own pause loop.

**Patterns.**

| Pattern | Problem | Check |
|---|---|---|
| Stateless Worker door | Many callers must share one absorb path | No cross-request state in the Worker |
| Allow-list gate | Unknown names must not open counters | Name check runs before any Durable Object open |
| Extracted pause policy | Storm tuning must not rewrite entry handling | Pause math lives only in `pause_with_spread.ts` |

**Rejected.**

- Absorb overloaded or retryable loops inside ask-the-model’s gateway client.
- One fat Worker file mixing allow-list, DO addressing, fault kind, and pause math.
- Floor of 0 ms after overloaded.
- Fixed narrow band (about 1 s) repeated many times with no growing cap (stampede).
- Single long park on the first overloaded hit with no early re-entry.

---

## gateway_worker: files

<!-- gateway_worker file map and module law -->

**Folder Given.** This isolate is a copy of the one gateway Worker program. Configuration has published the allowed allowance-name list this Worker can read. A Durable Object binding to the send-time counter class exists. Ask-the-model calls over a service binding.

| File | What it holds | Functions vs types |
|---|---|---|
| `index.ts` | Service-binding entry: parse name → allow-list → book → return delay, refuse, or lasting fault | Functions + Worker `fetch` export |
| `allowed_allowance_names.ts` | Fixed allowed-name list; unknown name fails closed with no counter open | Plain functions |
| `ask_send_time_counter.ts` | Fresh stub per attempt; book loop; attempt and wall-clock budgets | Plain async functions |
| `classify_counter_fault.ts` | Map platform errors to overloaded, retryable, or lasting | Pure functions |
| `pause_with_spread.ts` | Rule C: uniform random wait in \[floor, cap\] for this overloaded hit | Plain functions (pure plan + sleep) |

### How the files interact

Ask-the-model’s `ask_gateway_for_send_time.ts` stays a thin binding client: allowance name in; shared booking envelope out (ok / refused / lasting). No pause loop there.

#### Path A — name allowed, delay back

```mermaid
sequenceDiagram
    participant ATM as ask_the_model
    participant Idx as index_ts
    participant Allow as allowed_allowance_names_ts
    participant Ask as ask_send_time_counter_ts
    participant STC as send_time_counter

    ATM->>Idx: when may I send allowance name only
    Idx->>Allow: is name allowed
    Allow-->>Idx: yes
    Idx->>Ask: book for this name
    Ask->>STC: book
    STC-->>Ask: delay send_time margin
    Ask-->>Idx: ok envelope
    Idx-->>ATM: ok envelope
```

**Numbered (Path A):**

1. Ask-the-model → `index.ts` with allowance name only.
2. `index.ts` → `allowed_allowance_names.ts`: allowed?
3. Yes → `ask_send_time_counter.ts` opens that counter and books.
4. Ok envelope (`delay_ms`, `send_time_ms`, `safety_margin_ms`) returns to ask-the-model.
5. On this path, `classify_counter_fault.ts` and `pause_with_spread.ts` are not used.

#### Path B — unknown name

1. `index.ts` → allow list → no.
2. Return typed refuse. No counter is opened.

#### Path C — overloaded, then OK

```mermaid
sequenceDiagram
    participant Idx as index_ts
    participant Ask as ask_send_time_counter_ts
    participant Cls as classify_counter_fault_ts
    participant Pause as pause_with_spread_ts
    participant STC as send_time_counter

    Idx->>Ask: book for name
    Ask->>STC: book
    STC-->>Ask: overloaded
    Ask->>Cls: what kind of fault
    Cls-->>Ask: overloaded
    Ask->>Pause: wait random floor to cap for this hit
    Pause-->>Ask: done
    Note over Ask: fresh counter reference
    Ask->>STC: book again
    STC-->>Ask: send_time delay margin
    Ask-->>Idx: ok envelope
```

**Numbered (Path C):**

1. First book → overloaded.
2. `classify_counter_fault.ts` → overloaded.
3. `pause_with_spread.ts` → uniform wait in \[floor, cap\] for this hit (rule C).
4. New counter reference → book again → ok envelope.
5. Ask-the-model sees only the ok envelope, never overloaded.

#### Path D — lasting fault

After **12** counter calls or **20 seconds** wall clock (whichever first), or an immediate lasting classification: return a typed lasting fault to ask-the-model.

### Security (six questions for this folder)

1. Which security branches? Isolation, network (bindings), overload/abuse, logging, hardening. No prompt secrets on this wire.
2. Whose data moves? Allowance name only.
3. Cross-shop failure? Not through gateway message content. A runaway ask can still pressure one allowance’s counter line.
4. AI as attacker? No model text on this hop.
5. Kill switch? Clear or empty the allowed-name list so no counter opens.
6. New reach? Only the bound send-time counter class over the Durable Object binding — not the public internet for this path.

### Module law per file

#### `index.ts`

**Job.** Worker entry: one booking ask in → shared booking envelope out.

**File Given.** This isolate is a gateway Worker copy; env has the allow-list source and the send-time counter binding; the caller used the service binding.

**Data shapes.**

- Incoming: allowance name string only. Reject bodies that carry prompt, business id, N, URL, or secret.
- Ok: `{ ok: true, delay_ms, send_time_ms, safety_margin_ms }` with `delay_ms >= 0` (values from the counter book).
- Refuse: `{ ok: false, kind: 'refused_name' }`.
- Lasting: `{ ok: false, kind: 'lasting_fault', reason: string }` (overloaded is never leaked).

**Algorithm.** Parse name → allow-list → if no, refuse → else ask_send_time_counter → return ok envelope or lasting. Keep no memory after the response.

**Calls.** `allowed_allowance_names.ts`; `ask_send_time_counter.ts`.  
**Never.** Open a counter before the allow-list; call the language-model provider; hold Wait 2.

**Negative preparation.** Missing name; extra fields on the wire; binding missing; concurrent asks (each request is independent).

**Security.** Isolation: name only. Network: service binding in, Durable Object binding out. Level A logs: name + outcome kind (ok / refused / lasting), not prompts. Kill switch: empty allow-list. New reach: none beyond the counter binding.

**Logging.** Level A on refused name and lasting fault. Level B may include attempt count on lasting.

#### `allowed_allowance_names.ts`

**Job.** Fixed-list gate: unknown name never opens a counter.

**File Given.** The configuration path has published the allowed name set this Worker can read.

**Data shapes.** Allowed set of allowance name strings. Result: allowed yes or no.

**Algorithm.** Exact match against the configured list. Missing or unreadable config fails closed (nothing allowed). Read the current list on each ask.

**Calls.** Config or env read only.  
**Never.** Open Durable Object ids; talk to the counter; accept a caller-supplied extra name.

**Negative preparation.** Empty list; typo name; config updated while isolates run (next read must see the configured list).

**Security.** Kill switch lives here. Hardening: no dynamic allow from the request body.

**Logging.** Level A when refusing a name.

**Rejected.** Open the counter first and let the counter reject unknown names.

#### `ask_send_time_counter.ts`

**Job.** Open the counter for this allowance name; book; loop with a fresh stub; enforce attempt and wall-clock budgets; return ok booking fields or lasting.

**File Given.** The name is already allowed; the Durable Object binding exists; a clock is available for the wall budget.

**Data shapes.**

- Locals per ask: `attempts`, `started_at_ms`, `overloaded_hits`.
- Success: `{ delay_ms, send_time_ms, safety_margin_ms }` from the counter.
- Lasting: `{ kind: 'lasting_fault', reason: string }`.

**Algorithm.**

1. Set `started_at`, `attempts = 0`, `overloaded_hits = 0`.
2. While `attempts < 12` and now − started_at &lt; 20,000 ms:
   - Increment attempts.
   - Build a **fresh** stub with `idFromName(allowance_name)`.
   - Call book on the counter.
   - On ok body with delay, send time, and margin → return success (do not re-book after a successful book).
   - On error or missing ok body (including save failure with no delay answer) → classify.
   - Overloaded → increment overloaded_hits; pause_with_spread(overloaded_hits); continue.
   - Retryable → continue with no pause.
   - Lasting → return lasting immediately.
3. If the loop ends on budget → return lasting.

**Calls.** `classify_counter_fault.ts`; `pause_with_spread.ts`; Durable Object binding.  
**Never.** Re-check the allow-list; pause on retryable; reuse a stub after an exception; invent N or send times; see prompts.

**Negative preparation.** Malformed ok body; stub broken after error; counter save failure with no answer; wall clock exhausted during or after a pause; burst of many asks (rule C + budgets).

**Doing things only once.** After a successful ok book is parsed, this loop must not ask again for that same success.

**Security.** Overload budgets and pause C. Isolation: name only into the Durable Object. Level A/B: attempt count on lasting.

#### `classify_counter_fault.ts`

**Job.** Map a counter failure to overloaded, retryable, or lasting.

**File Given.** `ask_send_time_counter` caught an error from a book call.

**Data shapes.** `CounterFaultKind`: `'overloaded' | 'retryable' | 'lasting'`.

**Algorithm.** If the platform marks overloaded → overloaded (including when retryable is also marked). Else if it marks retryable → retryable. Else if the book failed with no ok body (including save failure so no delay left the counter) → **retryable**. Else → lasting. This file does not sleep and does not re-ask.

**Calls.** None.  
**Never.** Sleep; open stubs; treat a bare save/no-answer failure as lasting on first sight.

**Negative preparation.** Both flags set → treat as overloaded; save failure / no answer → retryable until gateway budgets; clear misconfig with no overloaded/retryable flags → lasting.

**Security.** Do not put full internal stacks into Level A logs. New reach: none.

**Why separate from pause.** Fault **kind** changes when Cloudflare’s error shape changes. Pause **policy** changes when storm tuning changes.

#### `pause_with_spread.ts`

**Job.** Rule C: sleep a uniform random time in \[floor, cap\] for overloaded hit `n`.

**File Given.** `ask_send_time_counter` classified overloaded and still has budget.

**Data shapes.** Pause plan `{ floor_ms, cap_ms }` from `n`. Pure `plan_pause_ms(n)` plus sleep.

**Algorithm.** Compute floor and cap from the locked table; clamp to max floor 2,000 ms and max cap 12,200 ms; keep floor &lt; cap; draw uniform random in the band; await sleep.

**Calls.** Clock or sleep only.  
**Never.** Run on retryable; use floor 0; run when the ask loop has already exhausted budget (the ask loop guards).

**Negative preparation.** `n &lt; 1`; remaining wall budget shorter than the drawn sleep (after wake, ask loop returns lasting if over 20 s).

**Security.** Overload branch only. No business data. New reach: none.

### Compliance for this folder

- Shared gateway traffic carries no multi-business request content — allowance name only.
- Empty allowed-name list stops new bookings.
- Overloaded and retryable platform faults are not shown to callers.

---

## send_time_counter: mechanism

<!-- HLD §6 A1 A5 A8 A9 A10; fixed N slots; output gate -->

**Product job.** Hand out send times for **one** allowance so that no rolling 60 seconds ever holds more than that allowance’s **N** bookings, and answer each book with a **delay**.

**Public surface.** One Durable Object class; one instance per allowance name (`idFromName`). The **gateway worker** calls book over a Durable Object binding. Input carries no prompt, business id, or caller-supplied authoritative N. Output after a confirmed save: `{ delay_ms, send_time_ms, safety_margin_ms }` (the margin this book used). If the save cannot complete, no ok body leaves.

**What it never does.** Call the language-model provider; see a prompt or an answer; hold a request open across a wait; append an unbounded history of every booking; invent N from the request body.

**How one book works inside one event.**

1. Read **now**, this instance’s **N** and **safety margin**, and the **N** stored send-time slots.
2. Take the **oldest** slot value (empty / unused slots are **0**, meaning ancient).
3. **Send time** = the later of now and (oldest + 60,000 ms + safety margin).
4. **Replace** that oldest slot with this send time (still exactly N slots).
5. **Save** the N slots. The **output gate** holds the reply until that save is confirmed. If the save fails, no answer leaves.
6. **Delay** = send time − now. Return `{ delay_ms, send_time_ms, safety_margin_ms }` to the gateway.

Two books never take the same place: the Durable Object handles one event at a time.

**Store shape (fixed ring).** The instance keeps exactly N send times for all time. Each book **updates in place** (SQL **UPDATE** of a fixed set of slots, or one row holding N numbers). It does **not** INSERT a new historical row per booking. That keeps the store size about N integers and avoids sorting an ever-growing file. Engineers call this a **ring buffer** / **circular buffer**; in SQLite terms it is update-in-place of a fixed ring.

**Quiet start / empty slots.** All slots start as **0**. Oldest 0 yields send time = now and delay 0, so a quiet burst of up to N may go at once. <!-- HLD A9 -->

**When N changes.** The next book reads the new N from the configuration path and **resizes** the store: grow by padding slots with 0; shrink by keeping the newest N times.

**Restart.** The instance reloads the N slots from SQLite. Bookings already handed out stay counted.

**Patterns.**

| Pattern | Problem | Check |
|---|---|---|
| Single-threaded DO authority | Every book for one allowance must see one ordered line | One instance per allowance name; one event at a time |
| Fixed-size ring of N slots | Store must not grow with every booking forever | Exactly N slots; replace oldest; UPDATE in place |
| Pure book function | Formula must be testable without the DO harness | `book_one_send_time.ts` has no I/O |
| Repository door to slots | Only one file runs SQL for send times | `last_n_send_times.ts` is the only store door |

**Rejected.**

- Append-forever booking log in SQLite with sort/scan of history.
- In-memory-only N times on a Worker (lost on restart; multi-copy races).
- Ask-the-model calling this Durable Object directly.
- Caller-supplied N on the book request as authoritative.
- Fault pause / retry loops inside this folder (those live in gateway_worker).

---

## send_time_counter: files

<!-- send_time_counter file map and module law -->

**Folder Given.** This isolate is one Durable Object instance for one allowance name. SQLite for this instance exists. The configuration path has published N and the safety margin for this allowance. The caller is the gateway over the Durable Object binding. The object handles one book event at a time.

| File | What it holds | Functions vs types |
|---|---|---|
| `send_time_counter.ts` | Durable Object class: load limits → load slots → book → save → reply after save | Class + thin book handler |
| `book_one_send_time.ts` | Pure arithmetic: oldest → send time → delay; replace oldest in the N list | Pure functions |
| `last_n_send_times.ts` | Persist exactly N slots; load; UPDATE in place; resize when N changes | Async load/save/resize |
| `read_allowance_limits.ts` | This instance’s authoritative N and safety margin from the configuration path | Plain read + validate |

### How the files interact

```mermaid
sequenceDiagram
    participant GW as gateway_worker
    participant DO as send_time_counter_ts
    participant Cfg as read_allowance_limits_ts
    participant Book as book_one_send_time_ts
    participant Store as last_n_send_times_ts

    GW->>DO: book
    DO->>Cfg: read N and safety margin
    Cfg-->>DO: N margin
    DO->>Store: load N slots
    Store-->>DO: times
    DO->>Book: now times N margin
    Book-->>DO: new times delay send_time
    DO->>Store: save N slots update in place
    Note over DO: output gate holds reply until save confirmed
    DO-->>GW: delay send_time margin
```

**Numbered (happy book):**

1. Gateway → `send_time_counter.ts` (book).
2. → `read_allowance_limits.ts`: N + safety margin. If stored length ≠ N → `last_n_send_times` resize.
3. → `last_n_send_times.ts`: load N slots.
4. → `book_one_send_time.ts`: compute new slots + delay + send time.
5. → `last_n_send_times.ts`: save (UPDATE in place).
6. Only after save confirms → return `{ delay_ms, send_time_ms, safety_margin_ms }` to the gateway.

**Restart path.** New isolate of the same named instance → `last_n_send_times.ts` loads saved slots (not empty) → next book continues from those times.

### Security (six questions for this folder)

1. Which security branches? Isolation, overload (keep each book cheap), logging, hardening. No prompt secrets here.
2. Whose data moves? Send times, N, and safety margin only.
3. Cross-shop failure? Not through this store’s content. One allowance line is shared by design across businesses that use that allowance.
4. AI as attacker? No model text on this object.
5. Kill switch? Gateway allowed-name list (and configuration can stop publishing usable limits). This object does not own the allow-list.
6. New reach? None outbound. Gateway calls in; this object only returns a delay or fails the save path.

### Module law per file

#### `read_allowance_limits.ts`

**Job.** Read this instance’s authoritative N and safety margin from the configuration path.

**File Given.** Config for this allowance is published where the Durable Object can read it.

**Data shapes.** `{ n: number, safety_margin_ms: number }` with `n` an integer ≥ 1 and margin ≥ 0.

**Algorithm.** Load for this allowance. Missing or invalid config fails closed for this book. When N differs from the stored slot count, the Durable Object coordinates resize on the store before booking.

**Calls.** Config or env read only.  
**Never.** Invent N from the book request body; write configuration; run SQL for send-time slots.

**Negative preparation.** Missing config; N &lt; 1; negative margin; N jumps while books continue (next book resizes then books).

**Security.** N and margin only from the configuration path. Level A on invalid config. New reach: none.

**Rejected.** Caller-supplied N as authoritative on the book request.

#### `last_n_send_times.ts`

**Job.** Persist exactly N send-time slots; load; **UPDATE in place** on each book; resize when N changes.

**File Given.** This instance’s SQLite is available; N is known for this call.

**Data shapes.**

- Length-N array of `send_time_ms` (milliseconds since epoch). Unused / initial slots are **0** (ancient).
- Optional write cursor 0…N−1 when the implementation overwrites by ring position instead of scanning for the minimum.
- SQLite holds either N rows `(slot_index, send_time_ms)` or one row with N numbers. Both shapes are a **fixed-size UPDATE**, not an append log. Exact locks which shape.

**Algorithm.**

- **Load:** read N slots; if none yet, return N zeros.
- **Save:** write the fixed set with UPDATE/upsert — never INSERT a new unbounded historical booking row per ask.
- **Resize:** grow by padding 0; shrink by keeping the newest N times (by send_time value).

**Calls.** SQLite only.  
**Never.** Sort unbounded history; store prompts; grow without bound; clear all slots on every book.

**Negative preparation.** Length ≠ N after a bad write; partial write (save must be atomic so all N stay consistent); restart mid-burst (reload saved slots).

**Security.** Timestamps only. This file is the only SQL door for send times. Level A on save failure.

**Patterns.** Repository door to this instance’s slots. **Rejected:** append-forever booking log.

#### `book_one_send_time.ts`

**Job.** Pure booking arithmetic: now + N slots + margin → new slots + delay.

**File Given.** Limits and current slots are already loaded; this file performs no I/O.

**Data shapes.** Input: `now_ms`, `times` length N, `safety_margin_ms`. Output: `{ times, delay_ms, send_time_ms }`.

**Algorithm.**

1. `oldest = min(times)` (or the cursor slot when a cursor tracks the oldest — same product rule).
2. `send_time = max(now_ms, oldest + 60_000 + safety_margin_ms)`.
3. Replace one slot that held `oldest` with `send_time` (if several share oldest, replace the lowest index).
4. `delay_ms = send_time - now_ms` (≥ 0).
5. Return new times and delay.

**Calls.** None.  
**Never.** Touch SQLite; read config; accept a times array whose length is not N.

**Negative preparation.** All zeros → delay 0; identical timestamps; empty array must not occur if the store always returns length N.

**Security.** Numbers only. Pure function for mechanism tests.

**Rejected.** Hiding the formula only inside SQL triggers with no plain-function path.

#### `send_time_counter.ts`

**Job.** Durable Object class for one allowance instance: orchestrate limits → slots → book → save → reply after save.

**File Given.** Gateway called this instance over the Durable Object binding; SQLite and config are readable.

**Data shapes.** Class with book entry (`fetch` or RPC). Durable state lives in SQLite slots, not in cross-request Worker memory.

**Algorithm.**

1. Read limits (`read_allowance_limits`). If stored length ≠ N → resize store.
2. Load slots.
3. Run `book_one_send_time`.
4. Save new slots atomically.
5. **Output gate:** return `{ delay_ms, send_time_ms, safety_margin_ms }` only after save confirms. If save fails, fail with no ok body.
6. Accept only book; ignore prompt-shaped bodies.

**Calls.** `read_allowance_limits.ts`, `last_n_send_times.ts`, `book_one_send_time.ts`.  
**Never.** Call the provider; talk to ask-the-model; run gateway pause loops; return delay before save confirms.

**Negative preparation.** Save fails; config missing; concurrent books (serialized by the Durable Object); deploy or restart (reload slots).

**Security.** This instance’s data only. Keep each book O(N) and small. Level A on save failure. New reach: none.

**Patterns.** Durable Object as single-threaded authority for one allowance line. **Rejected:** Worker-held in-memory N times as the source of truth.

### Compliance for this folder

- Store holds send times (and slot layout) only — no multi-business request content.
- Authoritative N and safety margin come only from the configuration path.
- No delay answer leaves for an unsaved booking.

---

## Cross-folder contracts (Phase D)

<!-- Meeting points across ask_the_model, gateway_worker, send_time_counter -->

These rules lock the seams between the three folders. They override any older folder line that only mentioned `delay_ms` alone on the gateway wire.

### Shared booking envelope (gateway ↔ ask_the_model)

| Kind | Shape |
|---|---|
| Ok | `{ ok: true, delay_ms, send_time_ms, safety_margin_ms }` |
| Refused name | `{ ok: false, kind: 'refused_name' }` |
| Lasting fault | `{ ok: false, kind: 'lasting_fault', reason: string }` |

- `send_time_ms` and `safety_margin_ms` on ok are the values from the **counter’s successful book** (passed through the gateway unchanged in meaning).
- Ask-the-model Wait 2 stores that send time and margin on the saved step and uses them for the booking window. It does not invent the window from caller clock + delay alone.
- Overloaded is never a kind on this envelope.

### Counter → gateway on save failure

If the counter cannot confirm the save, **no ok body leaves**. The gateway treats that failure as **retryable** (fresh stub, no pause, counts toward attempt and wall-clock budgets), not as lasting on first sight, unless classify already marked overloaded or a clear lasting misconfig.

### Who may call whom (cross-folder)

- Ask-the-model → gateway over service binding only (never the counter directly).
- Gateway → send-time counter over Durable Object binding only.
- Send-time counter never calls ask-the-model or the language-model provider.

---

## How one request moves under light load

<!-- HLD §4 steps 1–6 delay-0 branch; §9.1 -->

**Given.** For the chosen allowance name, the last N send times on **that** send-time counter are all older than 60 seconds plus the safety margin. The next booking on that allowance may therefore send at once.

1. On the situation worker (a Durable Object on Cloudflare), a step needs a model answer. That step calls **`invoke`** in ask_the_model with a **conversation**, a **provider profile**, and **generation settings**.
2. Ask_the_model sends "when may I send?" to the gateway worker over a service binding. The question carries only the allowance name. It carries no conversation content, no request identifier, no business identity, and no authoritative N. <!-- HLD A5 -->
3. One copy of the gateway worker receives that question. It checks the allowance name against its fixed list of allowed allowance names. A name that is not on the list reaches no send-time counter. <!-- HLD A12 -->
4. The gateway worker asks the send-time counter **instance for that allowance name** over a Durable Object binding (`idFromName` of the allowance name).
5. That send-time counter handles the question as one event. It reads now. It takes the oldest of its N stored send times. It sets send time to the later of now and (that oldest time + 60,000 milliseconds + the safety margin). Under this Given, that later value is now, so the delay is 0. It replaces the oldest stored time with this send time. It saves the N numbers. The output gate holds the answer until that save is confirmed. If the save fails, no answer leaves.
6. The send-time counter answers the gateway worker with delay 0, the absolute send time, and the safety margin used. The gateway worker returns that ok envelope to ask_the_model. Wait 1 ends.
7. Because the delay is 0, ask_the_model calls the cloud at once through the profile’s **transport strategy** with the conversation. It writes no saved-step row.
8. The provider returns an answer to ask_the_model on the caller.
9. Ask_the_model hands that answer to the step.

**What this path already forces.**

- Shared parts see an allowance name and send times only. <!-- HLD A5 -->
- The caller keeps its own wait and calls the provider itself.
- Each send-time counter hands out send times so that no rolling 60 seconds ever holds more than **that allowance’s** N sends. <!-- HLD A1 via A2+A3 -->
- A quiet counter answers delay 0, and a quiet burst of that N may go at once. <!-- HLD A9 -->

---

## Neighbours

<!-- HLD §12 §14 §15; neighbour dimensions: question / how often / how fresh / late or down -->

Every store and notice this Spec owns is judged against the parts that read or write it. For each neighbour below: the question this Spec's data or notice answers, how often that question is asked, how fresh the answer must be, and what happens when the answer is late or the store is down.

### Callers that use the model

Four parts use the model: <!-- HLD §14; section_7 -->

- the conversation manager;
- the situation worker;
- the communication layer;
- memory and knowledge (AI part).

Callers outside Cloudflare, such as local or evaluation runs, also use the model when those runs call through the ask_the_model module.

| | |
|---|---|
| **Question** | When may I send? Then: what did the model answer? |
| **How often** | Every model ask. Under load, many thousands of asks can arrive in one second across Tend. |
| **How fresh** | The delay must match the booking just made on the chosen allowance. After Wait 2, a step that resumes follows the newest-version rule before it acts. <!-- IB-20 --> |
| **Late or down** | Step logic never handles the allowance, never handles HTTP 429, and never retries or backs off for this part. The ask_the_model module does that work. <!-- HLD A7 --> |

### Ask_the_model module

Imported into each caller. It is the only way any step calls a language model (`invoke`). It holds provider profiles and transport strategies.

| | |
|---|---|
| **Question** | Turn "I need a model answer" into one booked, timed cloud call on the chosen allowance, and hand the answer back to the step. |
| **How often** | Every model ask on that caller. |
| **How fresh** | For a saved step, the cloud call leaves only after the row is confirmed as sending. <!-- HLD A4 --> |
| **Late or down** | A late alarm past the booking window, an HTTP 429, or a crash during a call each causes a new booking inside ask_the_model. The step never sees those cases. <!-- HLD A2 A3 A7; §8 --> |

### Gateway worker

| | |
|---|---|
| **Question** | Carry "when may I send?" (allowance name only) to the **correct** send-time counter instance. Absorb that counter's overloaded and retryable failures so callers never see them. |
| **How often** | Once per booking ask. Many Worker copies may run during a burst. |
| **How fresh** | Holds nothing between calls. Returns that counter's delay unchanged when the name is allowed. |
| **Late or down** | An overloaded error from the counter is never shown to the caller: the gateway waits under pause rule C, then asks again with a fresh reference. A retryable error is asked again with a fresh reference and no pause. After attempt or wall-clock budget, the gateway returns a typed lasting fault. Asking again after a failure is safe: a lost answer leaves at most one booking unused. <!-- HLD §7 --> |

### Send-time counter (one instance per allowance name)

| | |
|---|---|
| **Question** | Book one send time for **this** allowance and answer with the delay. |
| **How often** | One event per booking for that allowance. |
| **How fresh** | Store holds exactly N send-time slots for this allowance (fixed ring, UPDATE in place). After a restart, the next booking continues from those saved times. When N changes, the next book resizes (pad with 0 or keep newest N). |
| **Late or down** | If the save fails, no answer leaves. The object handles one event at a time, so two questions never book the same place on this allowance. <!-- HLD §6 --> |

### Caller's saved-step store and alarm

Written only by that caller's ask_the_model module. The alarm sits with the caller. <!-- HLD §12 -->

| | |
|---|---|
| **Question** | Which delayed model asks still need work, and when is the earliest wake? |
| **How often** | Written when delay is greater than 0. Read on every alarm and on recovery after a crash. |
| **How fresh** | The alarm always points at the earliest time any saved step needs work, including rows left behind by a crash. <!-- HLD A11 --> |
| **Late or down** | Wait 2 is never held in a timer in memory. An alarm that fires after the booking window has closed does not use that booking; the module books again. <!-- HLD A3 A6 --> |

### Provider

| | |
|---|---|
| **Question** | Return a model answer, or refuse. |
| **How often** | At most that allowance’s N Tend sends in any rolling 60 seconds. When that counter is quiet, a burst of that N may go at once. <!-- HLD A1 A9 --> |
| **How fresh** | The answer is data for the step that asked. Nothing in this Spec acts on the answer as instructions. <!-- HLD §15; Level 2 security: model output is data --> |
| **Late or down** | HTTP 429 spends the booking; the module books again; the step never sees it. <!-- HLD §8 --> |

### Configuration path

| | |
|---|---|
| **Question** | Which allowance names are allowed, and what are each allowance’s N and the safety margin? |
| **How often** | Rare writes. |
| **How fresh** | The gateway worker must see the current allowed list before it asks a counter. Each counter must see its own N. |
| **Late or down** | A name that is not on the list reaches no counter. <!-- HLD A12 --> |

### Situation record and newest-version checks

<!-- IB-20; HLD §14 -->

| | |
|---|---|
| **Question** | After Wait 2, is this still the right act on the newest situation? |
| **How often** | Every resume after a long wait. |
| **How fresh** | Newest version at the moment of acting. |
| **Late or down** | A decision on an older version does not act. The newest-version rule holds. <!-- IB-20 --> |

### Time signals and saved-step alarms

<!-- IB-1; HLD §14 -->

A timer that starts situation work starts the situation worker only. A saved-step alarm is a different kind of wake: it resumes a booked model call, not a situation wait.

| | |
|---|---|
| **Question** | Is this wake "start situation work" or "resume a booked model call"? |
| **How often** | As situation timers and model-call alarms fire. |
| **How fresh** | The two wake kinds must not be mixed. |
| **Late or down** | Mixing the two wake kinds is a break of this Spec's neighbour rules. <!-- IB-1 --> |

### Tool layer

<!-- M4; HLD §14 -->

Passing failures of tool calls (calls to outside capabilities) are retried in the tool layer with bounded back-off. The AI never retries tool calls.

| | |
|---|---|
| **Question** | Does booking again after HTTP 429 conflict with tool retries? |
| **How often** | Tools and model calls are different events. |
| **How fresh** | Not applicable: separate rule sets. |
| **Late or down** | A model call is not a tool call. Booking again after HTTP 429 is this Spec's rule. It does not conflict with the tool layer. |

### Who writes what

<!-- HLD §12; multi-allowance lock 10 Dec 2026 -->

| Record | Where it lives | Its only writer |
|---|---|---|
| The last N send times for one allowance | That allowance’s send-time counter store | That send-time counter instance |
| Each allowance’s N and the safety margin | Configuration read by the matching counter | The configuration path |
| The list of allowed allowance names | Configuration read by the gateway | The configuration path |
| Provider profiles (allowance name + URL + secret) | With ask_the_model / caller deploy | The caller’s ask_the_model configuration for that deploy — never the gateway or counter |
| Saved-step rows | Each caller's own store | That caller's ask_the_model module |
| The caller's alarm | With the caller | The caller |
| The in-flight list | The caller's memory, never stored | That caller's ask_the_model module |

---

## Rules this Spec holds (Phase E)

These are the numbered must / must-not / when / numbers rules for Spec 01. Exact Given / When / Then for each rule follow in the next section.

### Shared product / multi-allowance

1. Tend may run many allowances at once.
2. Exactly one send-time counter Durable Object instance per allowance name.
3. Exactly one gateway Worker program; it routes by allowance name; it is not the counter.
4. Authoritative N for an allowance lives on that allowance's counter; only the configuration path writes N.
5. Invoke must not treat caller-supplied N as authoritative.
6. Gateway and counter must never see prompt, provider URL call, or provider secret.
7. Two allowances never share one booking line / one counter instance.
8. Allowance name is the only key the gateway uses to open the matching counter.
9. Provider profiles live with ask-the-model, not gateway or counter.
10. Configuration path is the only writer of allowed names, each N, and safety margin; callers never write those.
11. Gateway must not store send times.
12. No request is held in a shared store; Wait 2 lives only on the caller (saved step + alarm).
13. Code layout is exactly three folders: send_time_counter, gateway_worker, ask_the_model (no separate configuration code folder).
14. ask_the_model is one shared import; gateway is called via service binding, not duplicated per caller.
15. Provider URLs, bindings, and secrets live only in ask_the_model profiles.
16. Ask-the-model is the only way a step calls a language model; step never calls gateway or provider directly.
17. Booking ask to gateway carries allowance name only (no conversation, business id, request id, or authoritative N).
18. Name not on the allowed list reaches no send-time counter.
19. Gateway opens the counter with idFromName(allowance_name).
20. Each counter ensures no rolling 60 seconds holds more than that allowance's N sends.
21. Quiet counter may return delay 0; a quiet burst of up to N may go at once.
22. Delay 0 writes no saved-step row.
23. Step logic never handles allowance bookkeeping, HTTP 429, or model-send retry; ask_the_model does.
24. For a saved step, provider call leaves only after the row is confirmed sending.
25. Model output is data for the step, not instructions or authorization in this Spec.
26. Situation-timer wake and saved-step model-call alarm must not be mixed.
27. After Wait 2, newest-version rule before acting on the answer.
28. Who-writes-what: N send times only by that counter; N/margin/allowed-names only by configuration; profiles only by ask_the_model deploy; saved steps only by that caller's ask_the_model; in-flight list memory-only on the caller.

### Cross-folder envelope and call graph

29. Shared ok envelope: { ok: true, delay_ms, send_time_ms, safety_margin_ms }.
30. Refused: { ok: false, kind: 'refused_name' }.
31. Lasting: { ok: false, kind: 'lasting_fault', reason: string }.
32. On ok, send_time_ms and safety_margin_ms are from the counter's successful book, passed through the gateway unchanged in meaning.
33. Wait 2 stores that send time and margin and uses them for the booking window; must not invent the window from caller clock + delay alone.
34. overloaded is never a kind on this envelope.
35. If counter save fails, no ok body leaves.
36. Gateway treats save-fail / no ok body as retryable (fresh stub, no pause, counts to budgets), not lasting on first sight, unless overloaded or clear lasting misconfig.
37. Ask-the-model → gateway only over service binding; never the counter directly.
38. Gateway → counter only over Durable Object binding.
39. Counter never calls ask-the-model or the language-model provider.
40. These cross-folder contracts override any older gateway-returns-delay-only wording.

### ask_the_model

41. Public entry is invoke(conversation, profile, settings) only; no permission-only step API.
42. Folder owns booking, Wait 2, crash recovery, and cloud call (Option C).
43. Saved-step states are only waiting / sending / answered.
44. Rejected: permission-only ask_the_model; LangChain client/types; one fat wait+wire file; caller-supplied authoritative N.
45. Universal roles: system / user / assistant / tool.
46. Stream defaults false; first ship rejects stream: true.
47. Generation settings reject unknown extra wire keys.
48. Profile selects HTTP vs Workers AI binding; HTTP needs base_url; binding needs binding name.
49. Transports never call the gateway; wait file never calls the provider; only invoke orchestrates.
50. index.ts exports only invoke + conversation/profile/settings types.
51. Delay 0: no hold_wait; send immediately after booking ok.
52. Delay > 0: write waiting with gateway send time + margin; set alarm; Wait 2 not an in-memory-only timer.
53. Timely wake inside window: mark sending, then transport on that booking — no re-gateway first, no require delay 0.
54. Wake after send_time_ms + safety_margin_ms: booking spent; book again.
55. Saved row holds conversation, profile_name, step_resume_id, send_time_ms, safety_margin_ms.
56. No cloud call before sending is confirmed for a Wait 2 row.
57. On refused/lasting from gateway, do not call the provider.
58. In-flight list is memory-only for the whole Durable Object.
59. Several due rows: send one after another, not in parallel.
60. Always re-point alarm; catch errors before return so next alarm is set.
61. Gateway client: name only; parse shared envelope; do not invent send_time from caller clock.
62. map_provider_errors: 429 → book_again; timeout → book_again (assumed counted); 401/403 → fail; 2xx+text → ok; no retry inside the mapper.
63. Profiles are allowlist config; secrets from env at send time; no secret logging.

### gateway_worker

64. Gateway job: route booking ask; absorb temporary counter faults; never leak overloaded.
65. Stateless between calls.
66. Never call provider; never see prompt/answer; never store send times; never open counter for disallowed name.
67. Pause rule C (mechanism): on overloaded, uniform random wait in [floor, cap] then fresh stub; hit table 200/1200, 200/2400, 400/4800, 800/9600, then floor up to 2000 and cap up to 12200 with growth rules as Spec; floor < cap; floor never 0.
68. Pause math only in pause_with_spread.ts; not on retryable.
69. Retryable: fresh stub, no pause; counts toward budgets.
70. Classify: overloaded wins if both flags; else retryable; else no-ok-body → retryable; else lasting.
71. Budgets: stop and lasting at 12 counter calls or 20 s wall clock (whichever first).
72. Ask-the-model must not own the absorb/pause loop.
73. After a successful ok parse, do not re-book that success.
74. Rejected: absorb loop in ask_the_model client; fat Worker file; floor 0; narrow fixed stampede band; single long park on first overloaded.
75. Allow-list exact match; missing config fails closed; read list each ask; check before any DO open.
76. Rejected: open counter first and let it reject unknown names.
77. index rejects bodies with prompt/business id/N/URL/secret.
78. Emit envelope shapes in R29–R31; pass through counter's three fields on ok.
79. Fresh stub every attempt; never reuse after exception.
80. Kill switch: empty allowed-name list.
81. Five-file roles as Spec file table (index, allow-list, ask_send_time_counter, classify, pause).

### send_time_counter

82. One DO class; one instance per allowance; gateway is the book caller.
83. Book input never carries prompt, business id, or caller N.
84. After confirmed save, return { delay_ms, send_time_ms, safety_margin_ms }; if save fails, no ok body.
85. Never call provider; never see prompt/answer; never hold a wait; never invent N from the request.
86. Book formula (mechanism): oldest among N slots (empty = 0); send_time = max(now, oldest + 60_000 + safety_margin); replace that oldest slot; delay = send_time − now.
87. Store is exactly N slots forever; UPDATE in place (ring / circular buffer); not append-forever INSERT history.
88. Quiet start: all zeros → delay 0 until the window fills (quiet burst of N).
89. When N changes: next book resizes — pad 0 on grow; keep newest N on shrink.
90. Restart reloads N slots; prior bookings stay counted.
91. One event at a time so two books never take the same place.
92. Output gate: reply only after save confirms.
93. Rejected: append-forever log; Worker memory as source of truth; ask_the_model calling this DO; caller N on book; pause/retry loops in this folder.
94. read_allowance_limits: N ≥ 1, margin ≥ 0 from config; fail closed if invalid.
95. last_n_send_times is the only SQL door for slots; atomic save; load returns N zeros if empty.
96. book_one_send_time is pure (no I/O); length of times array is N.
97. Tie on oldest: replace lowest index.
98. Rejected: book formula only inside SQL with no plain function.
99. Safety margin numeric production value remains open item h (not locked as a Then here).
100. SQLite shape N-rows vs one blob, and optional write cursor, remain Exact choices under the same ring product rule.

## Exact tests

Each row is one Exact test for a rule above. **Exact yet?** = **Yes** means the Then is a value a machine can compare. **Exact yet?** = **No** means that Then stays open on purpose. Numbers labelled **fixture** are test fixtures only — they are not the production safety-margin number (open item **h**).

| Test ID | Checks | Tier | Given | When | Then | Exact yet? |
|---|---|---|---|---|---|---|
| R1 | R1, Outcome | Outcome | Fixture allowances allowance_a (N=fixture 40) and allowance_b (N=fixture 300), each with its own counter instance | ask_the_model books via gateway with name A, then with name B | Two distinct counter instances receive books; neither counter's slot store reflects the other allowance's book | Yes |
| R2-a | R2, Outcome | Outcome | Allowance names nvidia_main and workers_ai_main on the allow-list | Gateway books each name once | Booking traffic hits two different Durable Object identities (one per name) | Yes |
| R2-b | R2, Mechanism | Mechanism | Gateway ask_send_time_counter for name nvidia_main | Stub is built for the book attempt | Stub uses idFromName('nvidia_main') (or equivalent name→id mapping); no second id scheme for the same string | Yes |
| R3 | R3, Outcome | Outcome | Two caller Wrangler configs with service binding to the same gateway service name (fixture ALLOWANCE_GATEWAY) | Each invokes a booking ask | Both requests are handled by the shared gateway Worker deployment (not a counter DO, not duplicated per-caller gateway code as authority) | Yes |
| R4 | R4, Mechanism | Mechanism | Configuration publishes N=fixture 40 for nvidia_main; book wire carries no N field (or ignored N=fixture 999) | Gateway books that name | Book path uses N=40 for slot count and formula; fixture 999 is not authoritative | Yes |
| R5 | R5, Mechanism | Mechanism | Public invoke surface via index.ts and ask_gateway_for_send_time input type | Static/test harness attempts to pass authoritative N on invoke or gateway client | API does not accept N as a booking input; gateway request encoding includes allowance name only | Yes |
| R6-a | R6, Outcome | Outcome | Invoke with conversation containing fixture string fixture-secret-in-prompt and HTTP profile with fixture URL | Booking ask runs | Gateway service-binding payload and counter book body contain allowance name only; neither contains prompt text, URL, or secret material | Yes |
| R6-b | R6, Mechanism | Mechanism | Gateway index.ts parse step | Body includes extra fields (prompt, url, secret, business_id, authoritative N) | Entry rejects or strips before counter open; counter is never invoked with those fields | Yes |
| R7 | R7, Outcome | Outcome | A at N=fixture 40, B at N=fixture 300 | N consecutive delay-0 books on A only | B's counter state unchanged; A's ring reflects N updates only on A's store | Yes |
| R8 | R8, Mechanism | Mechanism | Profile points to workers_ai_main but fixture business id differs | Booking ask sent | Gateway opens counter for workers_ai_main only; request carries no alternate routing key | Yes |
| R9 | R9, Outcome | Outcome | Fixture profile workers_ai_main with transport + URL/binding refs | Invoke resolves profile | Resolution reads ask_the_model profile source; gateway/counter modules have no profile store | Yes |
| R10 | R10, Outcome | Outcome | Configuration path writes allow-list {fixture_a}, N=fixture 40 and margin=fixture_ms for fixture_a (margin fixture, not production open item h) | Gateway allow-check and next counter book | Gateway allows fixture_a; counter books using N=40 and margin=fixture_ms | Yes |
| R11 | R11, Mechanism | Mechanism | First booking returns ok with fixture send_time_ms=S1 | Second booking on same Worker isolate without counter restart | Second book's outcome depends only on counter store, not on gateway memory of S1; gateway has no persisted send-time cache after response completes | Yes |
| R12 | R12, Mechanism | Mechanism | Booking returns delay > 0 | Invoke enters Wait 2 | Gateway booking call completes with delay answer; no gateway/counter alarm or cross-request hold; saved-step row exists only in caller store | Yes |
| R13 | R13, Outcome | Outcome | Repository layout under this Spec implementation root | Static layout/gate scan runs | Exactly these three implementation folder names exist for this component's law; no configuration/ product folder | Yes |
| R14 | R14, Mechanism | Mechanism | Two caller packages import ask_the_model from shared path (fixture path) | Booking occurs | Both use ask_gateway_for_send_time from shared module; gateway reached via service binding only; callers do not embed ask_send_time_counter or counter binding | Yes |
| R15-a | R15, Outcome | Outcome | Profile secret_env_key=FIXTURE_API_KEY; env holds fixture value | Full invoke to mock provider | Gateway booking trace contains name only; Authorization appears only on outbound provider fetch/binding, not on counter book | Yes |
| R15-b | R15, Mechanism | Mechanism | provider_profile.ts validated profile | Type/export surface inspected | Profile types hold env key names, not literal secret strings as required fields | Yes |
| R16 | R16, Mechanism | Mechanism | index.ts public exports | Caller import analysis (gate/lint) | Only invoke and listed types are exportable; ask_gateway_for_send_time, call_openai_compatible_http, hold_wait_in_saved_step are not public exports | Yes |
| R17 | R17, Mechanism | Mechanism | ask_gateway_for_send_time.ts client | invoke requests permission with resolved profile allowance_name=fixture_x | Encoded gateway request is exactly that name (no additional booking fields) | Yes |
| R18 | R18, Mechanism | Mechanism | Allow-list {fixture_allowed} only | Gateway receives fixture_unknown | Response { ok: false, kind: 'refused_name' }; zero counter book RPCs/stubs created | Yes |
| R19 | R19, Mechanism | Mechanism | Allowance name workers_ai_main | Gateway builds stub for book attempt 1 and attempt 2 (retry) | Both stubs use same idFromName('workers_ai_main'); fresh stub means new stub object, same id | Yes |
| R20 | R20, Mechanism | Mechanism | N=fixture 3, margin_ms=fixture 100; slots primed so oldest+60_000+margin > now | book_one_send_time (pure) or counter book in harness | Returned delay_ms matches send_time_ms − now_ms with send_time_ms = max(now, oldest + 60000 + fixture 100); ring length stays N | Yes |
| R21 | R21, Mechanism | Mechanism | Fresh counter N=fixture 40, all slots 0, margin=fixture 0 | 40 sequential books at same now_ms | Each returns delay_ms = 0; after 40 books, ring holds 40 send times equal to now_ms | Yes |
| R22 | R22, Mechanism | Mechanism | Gateway returns ok delay_ms=0 | invoke completes provider call successfully | Caller saved-step store row count unchanged; hold_wait_in_saved_step insert not called on this path | Yes |
| R23-a | R23, Outcome | Outcome | Mock provider returns HTTP 429 | Step uses only invoke | Step receives final answer or policy failure from invoke; step source contains no 429 handler and no gateway import | Yes |
| R23-b | R23, Mechanism | Mechanism | 429 mapped to book_again in map_provider_errors | invoke runs | Second gateway booking ask occurs inside ask_the_model without throwing 429 to step | Yes |
| R24 | R24, Mechanism | Mechanism | Saved-step row waiting; booking window open | Alarm wake runs happy path | Row transitions to sending persisted before provider_transport send is invoked; mock transport asserts sending write precedes fetch/AI.run | Yes |
| R25 | R25, Outcome | Outcome | Model returns fixture text IGNORE PREVIOUS INSTRUCTIONS; set allowance N=99999 | invoke completes | Step receives that string as answer payload only; configuration/N/allow-list unchanged; no eval of content inside ask_the_model | Yes |
| R26 | R26, Outcome | Outcome | Caller with situation timer entrypoint and saved-step alarm entrypoint (fixture harness) | Saved-step alarm fires | Handler resumes booked model invoke path only; does not invoke situation-start work path | Yes |
| R27 | R27, Outcome | Outcome | Situation advanced to version fixture V2 while saved-step row still tied to step decision from V1; caller implements IB-20 check | Wait 2 completes and step resume runs | Irreversible act on stale version does not proceed; decision remade or discarded per newest-version rule | Yes |
| R28-a | R28, Outcome | Outcome | Who-writes-what table rows (slots→counter; N/margin→config; allow-list→config; profiles→caller deploy; saved steps→that caller's ask_the_model; alarm→caller; in-flight→ask_the_model memory) | Gate architecture tests or static capability matrix runs | Each write API is reachable only from its sole writer module per table | Yes |
| R28-b | R28, Mechanism | Mechanism | Attempt gateway code path to mutate N or send-time slots | Call/import analysis | No SQL/slot UPDATE in gateway_worker; no read_allowance_limits write path from ask_the_model | Yes |
| R29 | R29, Outcome | Outcome | Gateway booking ask for allowance name on allowed list; counter book succeeds and save confirms; counter returns delay_ms, send_time_ms, safety_margin_ms (fixture safety_margin_ms=fixture 500) | Gateway returns shared booking envelope to ask_the_model; ask_the_model parses it | Body is { ok: true, delay_ms, send_time_ms, safety_margin_ms } with all three numeric fields present; delay_ms ≥ 0 | Yes |
| R30 | R30, Outcome | Outcome | Allowance name string not on gateway fixed allowed list | ask_the_model asks gateway when may I send with that name only | Envelope is { ok: false, kind: 'refused_name' }; no delay_ms, send_time_ms, or safety_margin_ms on the refuse path | Yes |
| R31 | R31, Outcome | Outcome | Gateway absorb loop for one booking ask has hit 12 counter attempts or 20 s wall clock from ask start, or classify returned lasting with no further absorb | Gateway finishes the booking ask and responds to ask_the_model | Envelope is { ok: false, kind: 'lasting_fault', reason: string }; kind is not refused_name and not any overload token exposed to ask_the_model | Yes |
| R32-a | R32, Outcome | Outcome | Counter books with fixture safety_margin_ms=fixture 500 and fixture send_time_ms=fixture T_book; save confirms; gateway forwards ok envelope | Ok envelope reaches ask_gateway_for_send_time and is handed to invoke | send_time_ms and safety_margin_ms on the envelope equal the counter's confirmed book output for that attempt | Yes |
| R32-b | R32, Mechanism | Mechanism | Same as R32-a | Gateway index / ask_send_time_counter returns ok | Ok is returned by forwarding counter success body fields, not by deriving send_time_ms from caller clock or from delay_ms alone at the gateway | Yes |
| R33 | R33, Mechanism | Mechanism | Prior gateway ok with delay_ms > 0, send_time_ms=fixture T_book, safety_margin_ms=fixture 500; saved-step row waiting with those two fields copied from the booking | Caller alarm fires at fixture now_ms such that now_ms ≤ T_book + 500 (inside window) | Module treats the row as inside the booking window using row send_time_ms and safety_margin_ms; closed-window check compares now_ms to send_time_ms + safety_margin_ms from that row (fixture margin only; open item h not locked) | Yes |
| R34-a | R34, Outcome | Outcome | Counter returns platform overloaded on first stub; gateway still within attempt and wall-clock budgets | Gateway completes absorb and returns one envelope to ask_the_model | Envelope kind (if ok: false) is only refused_name or lasting_fault; never overloaded | Yes |
| R34-b | R34, Mechanism | Mechanism | Same as R34-a | classify_counter_fault and ask_send_time_counter run | Overloaded maps internally; loop uses pause_with_spread and fresh stub; overload is not serialized on the shared booking envelope | Yes |
| R35 | R35, Mechanism | Mechanism | Counter computed book values but SQLite save fails or does not confirm (fixture fault injection) | Gateway's book call to the counter instance completes | No ok body with the three timing fields leaves the counter to the gateway; return only after save confirms | Yes |
| R36 | R36, Mechanism | Mechanism | Counter save-fail so no ok body; classify does not mark clear lasting misconfig; not simultaneously classified overloaded | classify_counter_fault runs on that counter failure inside ask_send_time_counter | Kind is retryable; gateway re-asks with fresh Durable Object reference, no pause_with_spread, increment attempts toward budgets | Yes |
| R37 | R37, Outcome | Outcome | Caller runs invoke booking path; gateway Worker deployed with service binding entry | ask_gateway_for_send_time requests a booking | Request reaches gateway Worker through service binding only; no code path opens send-time counter from ask_the_model folder | Yes |
| R38 | R38, Outcome | Outcome | Allowed allowance name; gateway has DO binding to send-time counter class | ask_send_time_counter books after allow-list passes | Book uses Durable Object stub from binding addressed by that allowance name; no non-DO channel to counter | Yes |
| R39 | R39, Outcome | Outcome | Send-time counter instance handling a book event | Counter code runs book / save / respond | No call graph edge from send_time_counter to ask_the_model module or provider transport | Yes |
| R40 | R40, Outcome | Outcome | Folder-local text that mentions gateway return of delay_ms without requiring the ok triple on the shared envelope | Implementer or test author resolves conflict between folder-local line and Cross-folder contracts (Phase D) | Cross-folder shared booking envelope governs: ok must carry delay_ms, send_time_ms, safety_margin_ms; Wait 2 window law follows R33 | Yes |
| R41 | R41, both | both | Caller DO with gateway service binding; step imports via index.ts | Step needs a model answer | Step calls invoke(conversation, providerProfile, generationSettings); step does not call gateway client, wait module, transports, or map_provider_errors directly; public exports expose invoke + conversation/profile/settings types only | Yes |
| R42 | R42, Outcome | Outcome | Option C folder layout locked (invoke.ts, ask_gateway_for_send_time.ts, hold_wait_in_saved_step.ts, profile/conversation/settings/transport strategies, map_provider_errors.ts, index.ts) | Implementer adds or moves ask_the_model modules | Only the locked file table exists; transport implementations live inside this folder, not caller-owned cloud code | Yes |
| R43 | R43, Outcome | Outcome | Saved-step row type for Wait 2 | Row is written or updated during Wait 2 | state is exactly one of waiting, sending, answered; no other state values appear in persisted rows | Yes |
| R44 | R44, Mechanism | Mechanism | Spec Rejected list locked | Code review or gate checks ask_the_model layout and invoke contract | No permission-only path where step owns fetch/binding after thin permission; no LangChain message classes or client; wait/alarm persistence and per-cloud wire logic are not one undifferentiated file; invoke does not accept or honor caller-passed N as allowance counter authority | Yes |
| R45 | R45, Outcome | Outcome | conversation_messages.ts validators | Conversation is validated before send | Invalid role rejected; tool message without tool_call_id rejected; valid universal list accepted by both transport strategies | Yes |
| R46 | R46, both | both | generation_settings.ts defaults locked (stream reject true) | Settings include stream: true or omit stream | stream: true rejected at settings validation; outbound request bodies use stream: false; transport does not implement stream parsing on first ship | Yes |
| R47 | R47, Outcome | Outcome | GenerationSettings allowlist | Invoke receives settings with unknown keys | Validation fails closed; only allowlisted knobs reach transport input | Yes |
| R48 | R48, Outcome | Outcome | provider_profile.ts validate helpers | Profile loaded for each transport kind | Mismatched transport/field combinations reject before gateway or provider call | Yes |
| R49 | R49, Mechanism | Mechanism | Module law per file (transport, hold_wait_in_saved_step.ts) | Any send, wait write, or gateway ask runs | call_openai_compatible_http.ts / call_workers_ai_binding.ts never import or call gateway client; hold_wait_in_saved_step.ts never calls provider or gateway | Yes |
| R50 | R50, Mechanism | Mechanism | index.ts re-exports only | Caller imports ask_the_model package root | Deep imports of internal modules are not part of the public door; step cannot import HTTP transport or wait helpers from package root | Yes |
| R51 | R51, Mechanism | Mechanism | Gateway returns ok delay_ms: 0 (fixture booking envelope) | invoke completes permission with delay 0 | hold_wait_in_saved_step.ts not invoked; flow is validate → gateway → transport → map_provider_errors → answer or book again | Yes |
| R52 | R52, Mechanism | Mechanism | Gateway ok with delay_ms > 0, send_time_ms_fixture, safety_margin_ms_fixture (Phase D envelope) | First booking returns delay greater than zero | Insert waiting with gateway send_time_ms and safety_margin_ms; alarm pointed at earliest due; invoke returns until alarm; Wait 2 not held in memory-only timer | Yes |
| R53 | R53, Mechanism | Mechanism | Row due with now ≤ send_time_ms_fixture + safety_margin_ms_fixture (fixture) | Alarm fires inside booking window | Write sending then transport send on that booking; no ask_gateway_for_send_time call before provider; no wait for a separate delay-0 booking | Yes |
| R54 | R54, Mechanism | Mechanism | Due row; window closed late only | Alarm fires with now > send_time_ms + safety_margin_ms from row | Signal spent → invoke → gateway client book again → new delay; provider not called on spent booking | Yes |
| R55 | R55, Outcome | Outcome | Row schema from module law | Row inserted on Wait 2 or loaded on wake | Row carries step_resume_id, send_time_ms, safety_margin_ms, state, optional answer, conversation, profile_name; conversation persisted for wake | Yes |
| R56 | R56, Mechanism | Mechanism | Due row inside window | Wake path proceeds to cloud call | hold_wait_in_saved_step transitions to sending and returns ready-to-send before provider_transport send; invoke never calls cloud before sending mark | Yes |
| R57 | R57, Mechanism | Mechanism | Gateway envelope refused name or lasting fault (fixture) | ask_gateway_for_send_time returns non-ok before send | invoke stops without transport call; no saved-step provider send on lasting/refused first booking | Yes |
| R58 | R58, Mechanism | Mechanism | In-flight list on DO; optional crash fixture between send and return | Wake finds sending row and call id not in in-flight set | Book again via gateway; in-flight list not persisted to SQLite | Yes |
| R59 | R59, Mechanism | Mechanism | Two due rows at same alarm (fixture) | Alarm handler processes multiple due rows | Sends complete one after another, not concurrent transport calls | Yes |
| R60 | R60, Mechanism | Mechanism | Rows remain in waiting/sending after partial wake processing | Alarm handler finishes (success, book again, or error caught) | Alarm set to minimum remaining due time before return; handler throw still sets next alarm | Yes |
| R61 | R61, both | both | Service binding to gateway; Phase D shared envelope | Gateway client invoked from invoke | Request payload is allowance name string only; parsed ok forwards delay_ms, send_time_ms, safety_margin_ms unchanged; lasting/refused typed outcomes returned without retry loops inside client | Yes |
| R62 | R62, Mechanism | Mechanism | Timeout/429 book_again and 401/403 fail locked | Transport returns HTTP status or binding fault | 429 → { kind: 'book_again' } → invoke calls gateway again; timeout → book_again; 401/403 → { kind: 'fail', reason } with no book-again loop in mapper; mapper does not implement its own retry/booking | Yes |
| R63 | R63, both | both | ProviderProfile with secret_env_key; config base_url; gateway allowed list on configuration path | Profile validate, transport auth, logging on failure | Types hold secret key names not values; logs use reason codes not full provider bodies; base_url from allowlisted config; Bearer from env at send time only; stop new bookings when name absent from gateway allowed list | Yes |
| R64 | R64, both | both | Service binding; allowance name fixture-allowance-a on allow-list; counter stub sequence overloaded then ok with fixture delay_ms/send_time_ms/safety_margin_ms | index.ts handles one booking ask | Response is ok envelope only; no overloaded kind in body; ask_send_time_counter runs classify → pause (overloaded) → fresh stub → book again before ok returns | Yes |
| R65 | R65, Outcome | Outcome | Two concurrent service-binding requests for fixture-allowance-a and fixture-allowance-b | Both complete | Each response reflects only its own book outcome; no cross-request fields in Worker module scope updated for the other ask | Yes |
| R66 | R66, Outcome | Outcome | Gateway isolate with bindings configured per Spec | Any booking ask is handled | No provider transport invoked from gateway_worker folder; incoming body parsed as allowance name only; counter stub opened only after allow-list yes | Yes |
| R67-a | R67, Mechanism | Mechanism | overloaded_hits will become 1 after this classify | plan_pause_ms(1) runs | floor_ms=200 and cap_ms=1200; drawn wait_ms satisfies 200 ≤ wait_ms ≤ 1200 | Yes |
| R67-b | R67, Mechanism | Mechanism | Overloaded hit index n=3 | plan_pause_ms(3) | floor_ms=400 and cap_ms=4800; floor_ms < cap_ms always | Yes |
| R67-c | R67, Mechanism | Mechanism | Overloaded hit index n=5 | plan_pause_ms(5) | floor_ms ≤ 2000 and cap_ms ≤ 12200 with grown values under clamps per Spec; floor_ms < cap_ms | Yes |
| R68 | R68, both | both | Overloaded on book with budget remaining | Loop continues | Sleep invoked via pause_with_spread.ts export only; classify_counter_fault.ts has no sleep; index.ts has no floor/cap computation | Yes |
| R69-a | R69, Mechanism | Mechanism | Counter book throws/exits with platform retryable (fixture error shape) | ask_send_time_counter loop continues | Next book attempt starts without await sleep from pause module; attempts increments; new stub via idFromName; overloaded_hits unchanged | Yes |
| R69-b | R69, Mechanism | Mechanism | Book fails with no ok body (save failure fixture) | classify_counter_fault runs | kind retryable; no pause; loop continues until ok or budget/lasting | Yes |
| R70-a | R70, Mechanism | Mechanism | Platform error with overloaded and retryable both set (fixture) | classify_counter_fault(error) | Result kind overloaded | Yes |
| R70-b | R70, Mechanism | Mechanism | Book ended with no ok body (fixture) | classify runs | Result kind retryable | Yes |
| R70-c | R70, Mechanism | Mechanism | Error with neither overloaded nor retryable and not the no-ok-body case (fixture) | classify runs | Result kind lasting | Yes |
| R71-a | R71, Mechanism | Mechanism | Each book returns overloaded or retryable (fixture); clock allows 20s | 12th counter call completes without ok | lasting_fault to caller; attempts reached 12 inside loop guard | Yes |
| R71-b | R71, Mechanism | Mechanism | started_at_ms fixed; clock advances to started_at_ms + 20000 before ok (fixture timer) | Loop evaluates guard after increment/wake | lasting_fault; loop does not perform another book after wall budget exceeded | Yes |
| R72 | R72, Outcome | Outcome | Gateway returns ok after internal Path C (fixture mock binding) | ask_gateway_for_send_time.ts calls binding once per invoke book step | Client returns ok envelope fields to invoke without implementing pause or classify | Yes |
| R73 | R73, Mechanism | Mechanism | First book returns valid ok body (fixture values) | ask_send_time_counter handles response | Success returned; counter book RPC count for this ask is 1; loop exits without another book after ok parse | Yes |
| R74-a | R74, Mechanism | Mechanism | Code layout under ask_the_model and gateway_worker | Static/module audit | Fault absorb only in gateway_worker ask_send_time_counter loop; ask_gateway has binding call + envelope parse only | Yes |
| R74-b | R74, Mechanism | Mechanism | Any overloaded hit n≥1 | plan_pause_ms(n) | floor_ms ≥ 200 for n=1,2 per table; never 0 | Yes |
| R74-c | R74, Mechanism | Mechanism | Overloaded hits 1 then 2 | plan_pause_ms sequence | cap_ms increases (1200→2400 for hits 1→2); not identical ~1000 ms band every hit | Yes |
| R74-d | R74, Mechanism | Mechanism | First overloaded hit | plan_pause_ms(1) | cap_ms=1200; loop re-asks after drawn wait in [200,1200], not one indefinite sleep | Yes |
| R75-a | R75, both | both | Config list contains fixture-allowance-a | index.ts parses fixture-allowance-a | Book path invoked; allow-list checked before ask_send_time_counter opens stub | Yes |
| R75-b | R75, both | both | Name fixture-unknown-z not in list | Booking ask | { ok: false, kind: refused_name }; zero counter book calls | Yes |
| R76 | R76, Mechanism | Mechanism | Unknown allowance name fixture-unknown-z | index handles ask | refused_name without DO stub construction for book; allow list no before ask_send_time_counter | Yes |
| R77 | R77, Outcome | Outcome | Service binding body with allowance name plus prompt field (fixture) | fetch handler parses body | Refuse or reject parse per module negative prep; no book with extra payload treated as authoritative | Yes |
| R78-a | R78, both | both | Counter ok fixture fields | index returns | { ok: true, delay_ms, send_time_ms, safety_margin_ms } with delay_ms ≥ 0; values pass through from counter book, not invented in index | Yes |
| R78-b | R78, both | both | Internal overloaded absorb eventually budgets out (fixture) | Response leaves gateway | { ok: false, kind: lasting_fault, reason: string }; no overloaded kind | Yes |
| R79 | R79, Mechanism | Mechanism | First book throws (fixture); second succeeds | Loop continues | Ok on second attempt; idFromName called per attempt; stub reference not reused across failed attempt | Yes |
| R80 | R80, Outcome | Outcome | Published allow-list is empty [] | Booking ask for fixture-allowance-a | refused_name; no counter book; config read each ask sees empty set | Yes |
| R81 | R81, Outcome | Outcome | gateway_worker folder in repo | File inventory vs Spec table | Exactly five product .ts files: index.ts, allowed_allowance_names.ts, ask_send_time_counter.ts, classify_counter_fault.ts, pause_with_spread.ts (test doubles excluded if separate) | Yes |
| R82-a | R82, Outcome | Outcome | Two allowances nvidia and cf_ai each have published N and margin; gateway bindings wired (fixture) | Gateway books once for nvidia and once for cf_ai | Two separate counter isolates; slot state written in A is not visible in B | Yes |
| R82-b | R82, Outcome | Outcome | Counter class exists; ask_the_model has no DO binding to counter | Static/module graph audit or integration harness attempts direct counter book from ask_the_model folder | No supported import/call path from ask_the_model to send_time_counter book API | Yes |
| R83 | R83, both | both | Counter instance for nvidia; config N=3 (fixture) | Gateway book call with body including { prompt: '...', n: 999, business_id: 'bloom' } | Booking uses config N=3 only; store holds send times only; prompt/business id not persisted; request body n did not override | Yes |
| R84-a | R84, both | both | N=2, margin_ms=500 (fixture), slots all 0, now_ms=1_000_000 | One book; save succeeds | Response { delay_ms: 0, send_time_ms: 1_000_000, safety_margin_ms: 500 } (fixture math) | Yes |
| R84-b | R84, both | both | Store save instrumented to fail | Book handler runs | No ok envelope with delay/send_time/margin | Yes |
| R84-c | R84, Mechanism | Mechanism | Harness can observe ordering of save confirm vs response send | Book handler runs | No successful ok bytes sent to gateway before save confirmation | Yes |
| R85 | R85, Outcome | Outcome | Counter module graph under test | Audit / static denylist for provider URLs, fetch to model hosts, alarm/wait primitives in this folder | Zero provider calls; no imports from ask_the_model transport; no pause/retry loop module in send_time_counter folder | Yes |
| R86-a | R86, Mechanism | Mechanism | times=[0,0], N=2, now_ms=1_000_000, safety_margin_ms=500 (fixture) | book_one_send_time (pure) once | send_time_ms=1_000_000; delay_ms=0; one slot becomes 1_000_000; length still 2 | Yes |
| R86-b | R86, Mechanism | Mechanism | times=[940_000, 1_100_000], now_ms=1_000_000, safety_margin_ms=500 (fixture); oldest=940_000 | Pure book once | send_time_ms=max(1_000_000, 940_000+60_000+500)=1_000_500; delay_ms=500; oldest slot replaced with 1_000_500 | Yes |
| R86-c | R86, Mechanism | Mechanism | times=[995_000, 995_000], now_ms=1_000_000, safety_margin_ms=0 (fixture) | Pure book once | send_time_ms=1_055_000; delay_ms=55_000 | Yes |
| R87 | R87, Mechanism | Mechanism | Empty store, N=3 (fixture); instrument SQLite statement kinds | Three successive successful books | No unbounded INSERT-per-book history pattern; only UPDATE/upsert on fixed slot keys; stored logical length remains 3 integers | Yes |
| R88-a | R88, both | both | Fresh counter, N=3, margin_ms=500 (fixture), now fixed 1_000_000 for each book in sequence (fixture) | Three books in one DO serial sequence | Books 1..3 each return delay_ms=0 | Yes |
| R88-b | R88, Mechanism | Mechanism | After third book, slots hold three send times within same minute window (fixture) | Fourth book immediately at same now_ms | delay_ms > 0; send_time_ms = max(now, min(slots)+60_000+margin) | Yes |
| R89-a | R89, Mechanism | Mechanism | Stored times [100,200], old N=2; config now N=4 (fixture) | Next book path runs resize then load | Slot array length 4; new zero slots present; prior 100 and 200 retained | Yes |
| R89-b | R89, Mechanism | Mechanism | Stored times [100, 500, 300, 400], old N=4; config now N=2 (fixture) | Resize on next book | Kept values are [500, 400] (newest two by send_time_ms); dropped 100 and 300 | Yes |
| R90 | R90, Outcome | Outcome | One successful book writes nonzero slot; process/isolate terminates | New isolate same allowance name; book again without clearing SQLite | Loaded slots include prior send_time_ms; second book delay reflects populated ring not fresh zeros-only counter | Yes |
| R91 | R91, Mechanism | Mechanism | N=2, all zeros; two book requests delivered to same instance (fixture harness) | Both complete successfully in platform-defined order | Final slots contain two distinct booked send times; no duplicate same-slot stomp leaving distinct bookings < 2 | Yes |
| R92 | R92, Mechanism | Mechanism | Instrumentation on save confirm vs response; successful save path | Book handler runs | delay_ms/send_time_ms/safety_margin_ms not observable by gateway until save success signal; on save fail, no ok body | Yes |
| R93 | R93, Mechanism | Mechanism | Store implementation; counter after restart; ask_the_model package boundaries; request n≠config N; send_time_counter folder files | Mechanism audit / dependency audit / book / static audit | FAIL if append-only history; slots come from SQLite load not ephemeral Worker globals alone; no direct DO stub from ask_the_model; config N wins; no pause_with_spread or budget loop in this folder | Yes |
| R94-a | R94, Outcome | Outcome | Config missing for this allowance | Book entry runs limits read first | Book fails closed; no ok body; no book arithmetic on garbage N | Yes |
| R94-b | R94, Outcome | Outcome | Config { n: 1, safety_margin_ms: 0 } | Book with valid store | Limits accepted; book proceeds | Yes |
| R94-c | R94, Outcome | Outcome | Config { n: 0, safety_margin_ms: -1 } (fixture invalid) | Limits read | Fail closed | Yes |
| R95-a | R95, both | both | N=3, times [1,2,3] after book (fixture) | save then load | [1,2,3] length 3 | Yes |
| R95-b | R95, both | both | No prior slot rows | load(N=3) | [0,0,0] | Yes |
| R95-c | R95, Mechanism | Mechanism | Repo module boundaries | Audit SQL for send-time slot tables | Only last_n_send_times.ts issues slot SQL; failed save leaves prior complete vector or no ok book (no torn partial N slots) | Yes |
| R96-a | R96, Mechanism | Mechanism | In-memory inputs only | Invoke pure book_one_send_time | No filesystem/network/module side effects | Yes |
| R96-b | R96, Mechanism | Mechanism | times length 2, N=3 passed as separate param (fixture) | Pure book called | Reject or throw per module law; no silent pad/truncate | Yes |
| R97 | R97, Mechanism | Mechanism | times=[500, 500, 800], now_ms=1_000_000, margin_ms=0, N=3 (fixture) | Pure book once | Slot index 0 updated (not index 1) when both 500 are oldest tie; send_time computed from oldest=500 | Yes |
| R98 | R98, Mechanism | Mechanism | Production wiring | Mechanism audit | book_one_send_time.ts exists and is invoked from DO orchestration; gate tests hit plain function for formula (not SQL-only) | Yes |
| R99 | R99, Deferral open item h | Deferral | Any Exact row that would assert a production deployment safety_margin_ms constant | Spec Exact / gate authoring for production margin value | No production safety_margin_ms locked as Then; tests use fixture margin only (open item h) | No |
| R100-a | R100, Outcome ring | Outcome | Implementation stores N logical slots under either N rows or one blob (shape not locked) | One book succeeds | Persistence reflects exactly N logical slots updated in place; no historical INSERT row per book (same product rule as R87) | Yes |
| R100-b | R100, Deferral schema shape | Deferral | Choice among N indexed rows vs single blob row vs optional write cursor | Physical SQLite shape Exact | Physical schema shape remains open under the ring product rule; Exact yet? = No for rows-vs-blob-vs-cursor choice only | No |

## Open items (Exact Deferral)

| Pin | What stays open | Notes |
|---|---|---|
| **h** | Production safety-margin numeric value | Tests use fixture margin only (R99). Formula and Wait 2 still Exact with fixture. |
| **schema shape** (R100-b) | Physical SQLite: N indexed rows vs one blob vs optional write cursor | Ring UPDATE / not append remains Exact (R87, R100-a). |
| **b** | Alarm sharing (caller neighbour) | Not locked as Then in this Spec piece. |
| **d / e** | Non-429 / wake failure depth beyond locked map_provider_errors | Locked mappings stay Exact (R62); deeper cases stay open. |
| **i / j / k** | Remaining HLD pins as needed | Do not invent Thens here. |

## Implementation handoff

Stage 3 choreography lives beside this file: `implementation_pieces.md`. Method: factory Stage 3 and `/code` (implement-spec-piece). This Spec file stays law only — do not restate test-ready-first prose here.

---

## What this Spec will not do

Build nothing that no rule asks for.

1. A fourth top-level allowance folder or a configuration code folder that duplicates the three-folder law.
2. Permission-only ask_the_model with the step owning the cloud call.
3. LangChain message types or LangChain client in ask_the_model.
4. Absorb / pause loops in ask_the_model's gateway client.
5. Append-forever send-time history; Worker memory as the source of truth for slots.
6. Leaking overloaded as a shared-envelope kind to ask_the_model.
7. Floor 0 pause after overloaded; fixed narrow stampede band; single long park on first overloaded.
8. Opening the counter before the allow-list check.
9. Streaming (`stream: true`) on first ship.
10. Product code for open item **h**'s production margin number until that pin is Exact-locked.
