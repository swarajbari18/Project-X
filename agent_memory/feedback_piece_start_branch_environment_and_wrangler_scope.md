---
name: feedback-piece-start-branch-environment-and-wrangler-scope
description: "Every piece consultant/briefing/code paste must lock feature branch in the main folder (NEVER A WORKTREE), environment stage, and whether Wrangler or workbench consumer wiring is in scope; do not invent config-via-Wrangler Exact; 11 Dec 2026"
metadata:
  type: feedback
---

Every **piece** start (consultant handoff → briefing → `/code`) must surface **how the work is isolated in git** and **which environment stage** the piece targets, plus whether **Wrangler** / **workbench consumer** wiring is in this piece. Leaving those silent caused allowance Spec 01 piece 1 to ship a `/code` paste that looked complete while Cloudflare packaging and config publish stayed unnamed debt.

**Git isolation (required).** New product work runs on a **feature branch** off current `main`, not mixed into unrelated dirty files on `main`. **NEVER USE A GIT WORKTREE. NEVER MAKE A SECOND COPY OF THE PROJECT. ALL WORK HAPPENS IN THE MAIN PROJECT FOLDER.** Swaraj, 17 December 2026: "do not ever fucking use work trees". Uncommitted files do not reach a worktree, and deleting one nearly lost two repairs. If another stream occupies the folder, wait for it or ask him. Related: [[feedback-no-force-push]] (never force-push; rewrite history on a new branch). Housekeeping record: after a merge to `main`, new work starts on a new branch from `main`.

**Environment road (required read).** Factory Decided stages live in root [`environments_simulation_and_whiteboard.md`](../environments_simulation_and_whiteboard.md) (factory short copy in `software_factory_with_coding_agents.md`): **local** → **simulation** → **beta** → **production**; stages have separate databases/businesses; **main carries the simulation**; beta/production **branches come later**; everything stays in beta until launch. Briefing must say which stage **this piece** is building for (usually **local** until the Spec/piece § names simulation deploy).

**Two wires — do not collapse them.**

1. **Configuration path** — product law for shared values (e.g. allowance allow-list, N, safety margin) published as the Spec’s shape. That is **not** the same thing as editing the workbench program’s Wrangler file.
2. **Workbench consumer packaging** — a watched Tend Worker keeps its own `wrangler.toml` and `workbench.toml` so Wrangler runs it and the workbench can instrument it. Specs that say workbench packaging is a separate surface mean: do **not** invent “wire this component’s config into workbench’s Wrangler” unless Spec Exact or Swaraj locks that in conversation.

**Wrangler in piece scope.** If the piece § or Spec names Wrangler / Durable Object / service bindings for **this** piece, briefing locks how far that goes (minimal `wrangler.toml`, bindings only, full `wrangler dev`, etc.). If the piece locks a **local harness** instead, the `/code` paste must **name the debt**: first Cloudflare Wrangler registration and the config-publish door into a real isolate are **out of this piece** unless Swaraj expands scope. Do **not** invent Exact Then that “N lives in Wrangler vars” (or any other publish door) without Spec or conversation lock.

**Templates.** Root `consultation_prompt_template.md` and `implementation_prompt_template.md` attach this note and the environments file on every piece start. Briefing deliverables and filled `/code` pastes carry the locks.

Related: [[feedback-implementation-prompt-chat-only]], [[feedback-no-force-push]].
