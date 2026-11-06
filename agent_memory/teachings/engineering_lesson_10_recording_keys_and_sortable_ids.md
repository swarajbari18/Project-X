# Engineering lesson 10: story id, recording key, and sortable unique ids

**Taught on:** 27 November 2026, during workbench plan 1 dev log planning.

**Why this lesson exists.** Swaraj asked whether one Durable Object per **story** is enough, and whether **story id + attempt number** can replace random UUID recording keys.

---

## 1. Three different names

| Name | What it answers | Example on screen |
|---|---|---|
| **Story id (thing name)** | Which scenario is this row about? | `NEW-13` |
| **Attempt number** | Which time did we run that scenario? | attempt 7 |
| **Recording key** | Which **storage object** holds this attempt’s lines? | hidden from UI; used as run-store Durable Object name |

**Fact (plan):** One **story id** has **many** attempts over days. Each tier 1 attempt gets a **new** recording key (**WR3**). That is intentional.

**Story id is stable** in `story_registry.md` (or a gate test id). **Recording key is per attempt**, not per story.

---

## 2. One Durable Object per recording key (decision)

**Plan rule RS1:** One run-store Durable Object **per tier 1 recording key**, with its own SQLite. Tier 2 scratch never uses the run store.

**Rejected in conversation (unless plan is reopened):** One Durable Object **per story id** holding all attempts in one SQLite file.

**Why reject (product + technical):**

- Two overlapping runs of the same story would **serialize** on one object’s write lane.
- Gate runs use **many** recording keys in parallel (**WR5**).
- Mixing attempts in one database needs strict `attempt_number` on every row and every poll.

**Kept:** Fewer Durable Objects per story was a real savings idea; the cost is **contention** and **harder isolation**.

---

## 3. Sortable recording keys (decision)

**Old wording (WR3):** “random unique” recording key.

**Conversation decision:** Still **one new key per attempt**, still **opaque on the UI**, but mint with a **time-ordered string** (ULID or UUID version 7), not UUID version 4 random.

**Why sortable helps:**

| UUID v4 (random) | ULID / UUID v7 (time-ordered) |
|---|---|
| New keys scatter in lexicographic order | New keys sort roughly by creation time |
| Fine for exact lookup by name | Easier for humans reading logs and for “what was minted recently” tooling |

**What it does not fix by itself:** Whiteboard home rows still sort by **product** rules (thing + attempt), not by recording key string.

**Database note (lesson 2):** Run-store **object name** is an **exact lookup** (`idFromName(key)`), not a range scan. Sortable keys help **operations and debugging**, not the primary poll path (**RS4**).

**Collision safety:** WR3 still requires **unique** keys even if attempt assignment misbehaves; time-ordered generators still have enormous id space.

---

## 4. Tier 2 ephemeral watch keys

**Tier 2** (raw `curl` without starter ceremony): line field `run` is **empty** (**DL9**).

**Separate string:** **ephemeral watch key** names the in-memory buffer (**ST4**, **DL19** for tier 2 path).

**Conversation decision on correlation:**

1. At tier 2 wrap open, machinery assigns an ephemeral watch key with the **same time-ordered generator** as tier 1 recording keys (**DL34**).
2. **Every** batch envelope includes `ephemeral_watch_key`.
3. Dev log service routes to `ephemeral_scratch_buffer` by that key. **Never** one global bucket for all empty `run` lines (**DL33**).
4. If a non-empty batch has no key, service responds **400**.

Two concurrent curls → two keys on two envelopes → no time-based guessing.

---

## 5. Dev log service vs run store (sketch)

| Piece | Job |
|---|---|
| Watched Worker | Product + dev_log_machinery; POST batch |
| Dev log service Worker | Validate, dedupe, route |
| Run store DO | One per **recording key**; tier 1 lines only |
| Dev log service coordinator DO | Mint/dedup ledger duties (**DL32**); not a catalog of every recording key for the home screen |

Home screen index **(thing, attempt) → recording key** lives with **workbench program** planning, not inside dev log append path.

---

## 6. Workers Free plan feasibility (sketch)

**Fact (Cloudflare docs, November 2026):** Workers Free allows about **10 ms CPU per HTTP request** (CPU is JS work, not waiting on `fetch`/DO).

Heavy instrumentation can approach that limit. Plan 1 assumes **laptop `wrangler dev`** and **simulation** for proof; not Registrar-scale load on Free tier.

**Plan (SD1):** Durable Objects on Free, SQLite kind, for simulation compatibility — not a throughput guarantee.

---

## Connections

- **Lesson 2:** primary key, B-tree, exact lookup vs scan.
- **Lesson 6:** Worker, `fetch`, Durable Object by name.
- **Lesson 9:** AsyncLocalStorage per request chain.