# Training example: planning question with hidden options

**Recorded for:** designing proactive memory and knowledge (inject context before the agent asks; learn from failure modes without polluting runtime agent memory).

**Source context:** Workbench plan 1 planning chat; `run_store/` file walk after `dev_log_service/` module specs were locked. **Paraphrased**, not a transcript.

## Why this example exists

When an agent (lead planner, conversation manager, situation worker) reaches the **reasoning step where it forms a closing question**, the memory and knowledge layer should be able to:

1. Recognize the **question type** (mechanism not yet walked vs product policy Swaraj owns).
2. **Retrieve** prior conversation locks and collaboration rules relevant to that question.
3. **Inject** them into context so the agent does not ask a bare question—or worse, ask a question **and** attach ready-made answers.

This thread is a negative training case: a good question was ruined by **hidden steering** (A/B options). It is also a positive case: the human reasoned through caller boundaries, facade scope, and the unavoidable dispatch at a Cloudflare door.

Use this file to train: retrieval triggers, injection payloads, and "what to learn" vs "what to store as agent memory."

## Scene

- **Mode:** Planning only (no implementation, no plan file write).
- **Topic:** Which `workbench/run_store/` files exist; tier 1 Durable Object vs tier 2 scratch; who polls what.
- **Human state:** Lost in the plot—tier 2 persistence vs read path; which file is "first."

## Failure (agent behavior to detect)

1. Agent walked tier 1 append and proposed a tentative file order for `run_store/`.
2. Agent ended with a **question plus two options**, e.g. run-store binding as "two explicit entry points" vs "one `fetch` that inspects the body."

**Why it fails memory/knowledge design goals:** A novice (or anyone building judgment) sees a fork before mechanism is shared. The agent pre-decides the design space and frames participation as **picking**, not **tracing**.

**Proactive layer should have fired before send:**

| Signal | Injection (conceptual) |
|--------|-------------------------|
| Closing question mentions binding / Durable Object entry | "Trace one binding call end-to-end before any fork; constitution: one question, no option list." |
| Question mentions "facade" at run store | "Facade in workbench plan 1 = browser → workbench program only (ST5). Two infrastructure callers (dev log service, workbench program) are not a facade violation." |
| Human said they are lost on tier 2 | "Tier 2 line bodies: in-memory buffer in dev log service; no run-store object for append (DL19). Reads: workbench program → dev log service, not run_store read handler." |
| About to start `run_store/` with append | "`append_tier_1_batch_to_run_store` already lives under `dev_log_service/`; first `run_store/` artifact is exported Durable Object entry." |

## Success (human reasoning to reinforce)

1. **Product restatement:** Tier 2 must not persist in run-store storage; scratch lives in dev log service heap; workbench still reads via workbench program → dev log service for tier 2.
2. **Meta-correction:** Attached options steer career-learning; agent must stop at the question and explore together.
3. **Self-built checks (patterns as vocabulary, not as the answer):**
   - Separate behaviors vs if-else soup—but two entry ports are not automatically textbook "Strategy."
   - Facade: **page** must not choose backends; **dev log service** and **workbench program** are different programs—no facade required **between them** at run-store boundary.
   - Honest mechanism: one runtime door (`fetch` or equivalent) may still **delegate**; goal is thin door + clear modules, not zero dispatch.

## Outcome locked in conversation (for retrieval, not agent_memory)

- Tier 2 poll path accepted: page → workbench program → dev log service → in-memory map.
- Run store: two caller-specific jobs (append vs read) behind one Durable Object class door; browser never calls run store.
- First `run_store/` planning file: exported tier-1 run-store Durable Object entry (dispatch only); append SQL and read-after-N in later files.

## Training labels (for a future memory system)

| Label | Value |
|-------|--------|
| `failure_mode` | `question_with_hidden_options` |
| `domain` | `human_agent_collaboration` / `workbench_planning` |
| `inject_before` | `agent_closing_question` |
| `do_not_store_as` | `agent_operational_memory` |
| `learn` | `retrieve_facade_caller_rules`; `block_option_matrix_unless_level_3_requested` |

## Related product knowledge (pointers)

- Workbench plan 1: ST5, DL19, RS3, RS4, caller matrix (workbench program tier 1 read → run store; tier 2 read → dev log service).
- Collaboration constitution: questions advance shared reasoning; do not hand finished frameworks for approval.