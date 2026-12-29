---
name: project-shared-language-model-allowance-stage2
description: 'Do not build spec 01 (send times). Settled with Swaraj on 24 Dec 2026: a limit on running requests, businesses take turns with equal shares, the request waits with its sender. Next: design the high-level architecture in conversation'
type: project
applies_to:
- lead
- reviewer
taught_by: Swaraj Bari, 2026-12-24
status: active
---

**Do not build spec 01.** The old spec files are archived at `knowledge_base/archive/shared_language_model_allowance/spec_01_send_times_and_saved_steps/` (see `ARCHIVED.md`); they are out of date. Its first piece, the send-time counter, was built once on 11 December 2026 and deleted the same night. No code for it exists.

**The whole story, with every way that was tried and every sum:** `knowledge_base/content/engineering_journey/2026_12_24_requests_to_the_ai_model_wait_and_take_turns/engineering_journey.md`. It is a story, not law. Git ignores `knowledge_base/content` (`.gitignore`), so the file is only on Swaraj's computer: a fresh clone or worktree does not have it.

**Settled in conversation, 24 December 2026.** His own words were a yes to equal shares and to writing the architecture down. The other points he took as a whole, so walk each one through with him once, with a case, before building on it:
- One small shared program, the queue, compares two numbers before every start: `limit` (the most requests allowed to run at once) and `running` (started and not finished). It also counts starts, for the provider's limit per minute.
- The request waits with its sender. The sender saves it, asks, stops, is told to go, calls the model itself, and reports when it is finished. The queue never sees what a customer wrote.
- Businesses take turns with equal shares, not by demand. The next start goes to the waiting business with the fewest running; a tie goes to the least machine time, running requests included. A business back from quiet is raised to the lowest total among those waiting, never lowered. Two extra starts, two in total, only for a business with nothing running. Inside a business, the customer who wrote first goes first until the reply is out.
- The limit moves by itself: up slowly while nothing is refused, down by a quarter on a refusal.
- Maximums stay outside the queue: messages per sender where messages arrive, and AI spending per business.
- One provider account and one key are enough. Someone else runs the machines.

**What he needs from it.** He said these on 8 and 9 December 2026, about an older design. They say what he needs, not how that design worked:
- The part that needs an answer never has to ask again and again. A program of ours in between may.
- The code that needs an answer knows nothing about limits, waiting or refusals.
- The shared program stays very thin. It stores nothing of what is in a request, and no ID for a request, only the address of the sender it has to go back to. (The design of 24 December stores more: who is waiting and when their customer wrote, when each running request started and until when its report is expected, and for each business the number running and the machine time. Each of these needs a reason he agrees with.)
- It is always there, also while new code is released.
- When there is room, asking takes next to no time, and the sender is not stopped and loaded again for every request.
- The queue may have a ceiling (his example: 10,000) and refuse what comes above it. Whatever it has taken gets through.
- The order does not have to be exactly first come, first served.
- Every part that asks the model runs in a Durable Object. It goes on where it stopped, and it can tell "my turn or my answer has come" from "my situation has a new update".
- How much he expects: ten at the same time is the simple case, 100 or 200 is plausible, 500 is the most, and 10,000 in one second is a burst.
- Tokens are not counted. He said so when Cloudflare was the provider. Fireworks counts tokens per minute on its shared machines, so this comes back if he chooses those.
- Where something rests on chance, he wants to see the sums.
- When it is written: one big high-level architecture file with its diagrams, and nothing of the older design left anywhere.

**Open, to be designed with him, in this order of weight:**
- 10,000 senders asking in one second, against about 1,000 a second for one Durable Object.
- What the count and the waiting lists are after the queue itself restarts.
- The new queue cannot tell a request how long it will wait. The old counter could, and a wait he can name was one of his first wishes.
- Who runs the model (Cloudflare, Fireworks or Modal), the starting limit, and Qwen 3.8 27B, which has not been through his experiments.
- Four smaller questions, to be put to him one at a time:
  - A report that comes after the time limit has already freed its request. Counted again, it puts `running` off by one.
  - A sender that asks, crashes and asks again. Unless the queue recognises the same request, it is listed twice and can run twice.
  - Whether the two extra starts are allowed right after the limit was cut, when more are running than the new limit.
  - Two businesses with the same number running and the same machine time.

**Found on 24 December 2026, after the design was settled, and not decided with him:**
- Cloudflare's rules page for Durable Objects calls one object for "global rate limiting or global counters" a common mistake. The queue is one object for everybody, so this belongs to the first open question.
- The design turned down "one shared storage with a field on each record that names the business" (`responsibility_view/harness_and_compliance.md`, "Each business is walled off"). The queue has a line for each business, so what it stores has to be gone through field by field.
- A long wait for a turn looks like a part that is down. When no package comes from memory and knowledge within 10 seconds (an arriving message) or 5 minutes (a step of the situation worker), the work goes to a person (`build_view/memory_and_knowledge.md`). The 58 answers he measured from Gemma 4 26B took 38 seconds on average.
- Nothing says what starts a sender again after it has crashed.
- The queue starts a request only when somebody asks or somebody finishes. When the starts of a minute are used up and nothing is running, nothing starts the next one.
- After a refusal, when few requests are running, the next one goes out at once and is refused too. Each refusal takes a quarter off the limit, so eight in a row bring 40 down to 4.
- Every stage (laptop, simulation, beta, production) has its own storage, so its own queue. Two stages on one provider account can go over the limit together.
- The communication layer runs inside the conversation manager's Durable Object, so one sender may have two requests at the same time.
- The 8 requests for one customer message are only a number for sums. Since 22 December the number of memory's requests is open, in `/home/swarajbari/Projects/Project-X-Experimentation`.

**Why:** spec 01 hands out send times by the clock, for a limit on how many requests start each minute. Machines are limited by how many requests run at once, and one busy business must never slow a small one.

**How to apply:** design the high-level architecture with him in conversation, then the low-level design. Write neither down until he says so. Say "running requests" and "limit", not "places": that word lost him twice.

Related: `core/law.md` (main principle and neighbours), `agent_memory/notes/project_experimentation_programme.md`.
