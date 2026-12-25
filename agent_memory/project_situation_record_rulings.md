---
name: project-situation-record-rulings
description: "4 Nov 2026: the first component is the Situation Registrar; one Durable Object per situation; the conversation manager is a Durable Object. 5 Dec 2026: every store is a class of Durable Objects running Tend's own code (decisions 43 to 47). Specs in knowledge_base/implementation_specs/situation_registrar/; nothing creates a business yet"
metadata:
  node_type: memory
  type: project
  originSessionId: d9a7ddca-29f5-43d6-b0c2-a1d7386e5010
  modified: 2026-12-05T12:59:59.000Z
---

On 2026-11-04 Swaraj ruled: the first component is **the Situation Registrar** ("the registrar"), a global name ("Let's not Indianize this"); older files say situation record. It is a service, not passive storage: it sends every notice by fixed conditions and owns lost notices (this overturns "the writer is the broadcaster" of 5 Sept); it keeps the business register, each person's file and each address entry, which replaced the registry on 5 Dec 2026; it writes links, splits and merges that other parts decide; it never judges.

Storage (Decided 4 Nov, changed 5 Dec 2026): one Durable Object per situation for truth. Every other store is also a Durable Object class running Tend's own code, with one writer each: address entry, person file and business register (the registrar); business index, message text by year and business knowledge (memory and knowledge); configuration (its own fixed tools). A business-wide store answers named questions with the asker's boundary applied inside. Readers are added by measured load, through one reader path that exists from the first day. Business knowledge starts the same way; a version-stamped file of its most-read part, kept in each step's memory, is built only if the simulation shows that readers fall short (option B, chosen 5 Dec). A person's own file is written before the work that caused the change ends, and a new number's row in the register before the save that first records it counts as done; the send check covers what a person is told. Merges and erasures may visit several objects. Each business has its own stores, no shop column.

Factory (Decided): build everything over several plans, no demos. Specs live in `knowledge_base/implementation_specs/situation_registrar/spec_NN_name/` as `low_level_spec.md`, with no per-spec `record.md` (see [[feedback-stage5-no-per-spec-record]]); never at the repo root. Stages: local, simulation, beta, production, each with separate databases and businesses. In a simulation every human is an agent, each business starts empty and is onboarded by an agent, and only product builders see it. Local debug goes to a SQLite or JSON file and a local screen, not the terminal.

The front door is a Worker per business; the conversation manager is a Durable Object (one per person is my reading; where the update loop runs is not settled). A simulated business starts empty in a seeded world. Sign-in and onboarding come after everything else is built.

**State at end of 4 Nov:** lessons 1 to 8 are in `agent_memory/teachings/` (moved there from the product-design folder on 11 Nov; see [[feedback-teachings-in-agent-memory]]). Their experiment code was deleted on Swaraj's request, and the lessons keep the measured output. The nine views, decisions 38 to 42, the registers and the harness study are updated to these rulings; sections 6 to 11, Level 1, Level 2 and the `checking/` history keep the old name as written. All eight plans are skeletons. No code exists.

**State at 5 Dec:** the storage conversation of 5 Dec rewrote the architecture's views and registers, two Level 2 lines, the harness study's storage table, the factory's stack lines, `research_insights.md` Part 3, and the registrar's starting point and spec outlines 3, 4 and 7. Lesson 12 was taught. The conversation itself is recorded in `knowledge_base/content/engineering_journey/2026_12_05_tend_data_as_classes/`. Stage 1 Learn for the registrar resumes from the handoff given in chat that day. Still open: who counts as "on a situation", an outreach's central situation, and conflict 43.

**State at 11 Dec (versions+notices Spec):** Fix 1–3 locked in `low_level_spec.md` (hearer map; `causer_person_id` + `numbers_first_recorded`; register append / N11). Product companion `same_order_number_not_same_person.md`. Same-number dual situations are often correct; not a registrar redesign hole. See [[project-same-order-number-not-same-person]].

**Gap found:** no part creates a business, lists all businesses, or handles joining as an owner or employee. Recorded in `checking/gap_register.md`. He wants a component for it, built after the core.

**Lean rule, 4 Nov:** we write our own run-time shape checks; a library like Zod only if needed. All eight lessons were taught by 4 Nov; the next step is the plan 1 conversation. How they connect, and the status, are in `engineering_lessons_how_they_connect_and_where_we_are.md`.

**Rejected, 4 Nov:** a layer for one person across several businesses. Each business is reached on its own channel, and "Tent works inside the business"; do not raise it again. An owner with several businesses may get a view across them in future. Simulation uses real AI models.

**Awaiting him:** the isolation audit's wording (conflict 43). A re-audit of the new files is owed under [[feedback-kb-write-audit-sequence]].

**Why:** one D1 does one thing at a time and is built on one Durable Object, so a busy business would queue behind itself (4 Nov). On 5 Dec the business-wide stores left D1 too: reduced to its parts, D1 is a Durable Object running Cloudflare's code, and Tend's own code next to the data applies the asker's boundary inside the store, reads, decides and writes with nothing in between, and answers a question of several steps in one trip. The 4 Nov registry had also broken memory and knowledge's promise that needed items never lag (Meera's second message).

**How to apply:** read `knowledge_base/implementation_specs/situation_registrar/starting_point.md` and decisions 43 to 47 first; do not treat its Proposals as decided. He is weak on data and wants teaching from the ground up, before each plan. Related: [[project-factory-learning-first]], [[project-stack-typescript-decided]], [[feedback-agent-memory-visible]].
