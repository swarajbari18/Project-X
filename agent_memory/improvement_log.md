# Improvement log

One real entry per caught mistake or systemic fix: date, role, failure class, root cause, owning rule change, recurrence check. No placeholders. The memory curator appends after a correction; the lead checks recurrence on the next relevant work.

## 2026-12-02 — Reviewer accepted gate green as translation fidelity

- **Role:** Stage 4 reviewer / lead.
- **Failure class:** Green tests hiding missing named algorithm path (RS8 shift missing while DL11-a passed).
- **Root cause:** Review re-ran the gate and trusted outcome tests; no mechanism inventory of named paths and Rejected strategies before opening the report.
- **Rule change:** `core/workflow.md` Stage 4 mechanism audit and `skills/code/SKILL.md` Mechanism law vs outcome tests; named paths and Rejected strategies bind implementation; one closed review + one mechanism audit per group/module.
- **Recurrence check:** Every Stage 4 report has a named-path/Rejected table with the two verdicts (tests pass / code faithful); missing rows are a blocking FAIL.

## 2026-12-24 — Moving-fast relapse after a missed watcher

- **Role:** Lead.
- **Failure class:** Time pressure led to a "need to move fast" reasoning frame and shortened checks.
- **Root cause:** A missed service watcher and unfinished work created felt time pressure; the process offered no hard rule that time is never a reason to stop, narrow, or hurry.
- **Rule change:** `core/law.md` Never try to move fast, no speed target, banned stop reasons; `core/roles/*` stop only done-by-rule or BLOCKED with proof; `core/workflow.md` self-improvement loop and improvement log.
- **Recurrence check:** Reviewers flag time-based stops, banned phrases, and missing proof; a repeated class after this rule stops the loop for redesign instead of adding another sentence.

## 2026-12-29 — Instruction copies drifted and hidden rules existed

- **Role:** Instruction system / lead / memory curator.
- **Failure class:** Hand-copied rules lived in many files (one sentence had a concatenation defect), hidden hook text lived in local settings, and no lint proved ownership or sync.
- **Root cause:** Rules had no single owner/generated source, hidden harness layers carried normative text, and corrections produced parallel feedback notes.
- **Rule change:** `core/law.md`, `core/collaboration.md`, `core/workflow.md`, `core/environments.md` own the requirements; `core/rules.yaml` maps one rule to one owner; `AGENTS.md`, `agent_memory/MEMORY.md`, skill copies, and adapters are generated; hidden hook text moved into core and hook settings cleared; forced subagent model override removed.
- **Recurrence check:** `tool/build_instructions.py --check`, `tool/lint_rules.py` (duplicate rule/paragraph, broken reference, unindexed note, generated drift, provenance), and `tool/self_test.py` run on every instruction change; test mutations prove the linter catches a duplicated/missing rule.
