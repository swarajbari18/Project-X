---
name: running-notes-workbench-and-registrar-build
description: The orchestrator's running task notes for building the whole workbench and then the whole Situation Registrar; read first after any summary, update after every step
metadata:
  type: project
---

# Running notes: workbench, then Situation Registrar

Tasks only. Findings are in the conversation files. Update after every step. After a summary, read this file, then search the conversation file for the exact words before acting.

## Where everything is
- **This conversation:** `/home/swarajbari/.claude/projects/-home-swarajbari-Projects-Project-X/cf3f03b6-bf4d-4127-ae0c-876c6c32df5a.jsonl`. One JSON record per line. Search with `grep -n`, then print only the text of that line. Swaraj's own words are records of type `user` whose content is text, not a tool result.
- **Workbench design, word for word:** `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/base_spec_consultation_word_for_word.md`. Turn 4: spec text, tests, build order. Turn 5: Stop, the alarm, piece 1, hidden checks C1 to C19. Later turns override earlier ones.
- **Registrar design, word for word:** `knowledge_base/implementation_specs/situation_registrar/data_model_consultation_word_for_word.md`. The last turn overrides every earlier data model.
- **Grok runs (prompts, answers, scripts):** `/tmp/claude-1000/s/803588449534/scratchpad/run/`. `grok.sh RUN FOLDER build|ask TIME [SESSION]`, `gates.sh LABEL`, `snap.sh LABEL`. This folder can vanish on a restart.

## Rules from Swaraj for this work
- **NEVER USE A GIT WORKTREE. NEVER MAKE A SECOND COPY OF THE PROJECT.**
- Grok writes the code. No more Claude chats: limits. One file-changing agent at a time.
- He is not needed until he can look. Answer agents' questions from the saved conversations. Commit what is checked; never push or deploy.
- I NEVER COMMIT AND NEVER EDIT FILES MYSELF. Swaraj, 18 December 2026: Grok does every file change and every commit (spec writing included); I orchestrate. COMMIT STRATEGY: never one big commit; Grok splits the changes into many small commits spread across several days after his latest commit date (his commits run ahead of the calendar, up to 2027-01-01), with a different number of commits each day, so the GitHub graph's green varies. The graph's shade counts commits per day, not lines. My commit d7646a1 was undone on 18 Dec with `git reset HEAD~1` (files kept). The rule belongs in the build-piece skill: Grok edits it.
- AGENT TOOL NOW: Grok's weekly limit ran out 18 Dec 11:3x. Next is OpenCode with the free model `opencode/subq-savant-1.4-free` (Swaraj's choice), through `run/oc.sh RUN FOLDER build|ask TIME`. Read-only = OpenCode's `plan` agent (editing tool denied, shell still allowed) PLUS the git fingerprint `run/fp.sh` before and after, which must match. Browser is denied in every OpenCode agent by default. OpenCode ignores OPENCODE_CONFIG files in v2.6.3. Codex is also logged in (ChatGPT).
- OpenCode: always the `build` agent (Swaraj: plan/ask modes carry default prompts that hurt the model; say read-only in the prompt and keep the fingerprint), model `opencode/subq-savant-1.4-free#max` (a wrong variant is refused, so #max is real). `opencode.json` at the repo root (uncommitted) loads `agent_memory/MEMORY.md`; OpenCode loads AGENTS.md on its own. All agents share `agent_memory/`.
- SCRATCH FOLDER MOVED: /tmp was wiped when the laptop crashed (18 Dec evening). Run scripts now live in /home/swarajbari/.claude/jobs/cf3f03b6/tmp/run/ (`oc.sh RUN FOLDER TIME [SESSION]`, `fp.sh`, `last.py`). The old /tmp scratchpad (Grok scripts, reports, snapshots) is gone; OpenCode chats survive in its own store (`opencode session list`).
- NO AGENT CHECKS SCREENS, EVER. Chrome is blocked in every Grok run (`--deny MCPTool(chrome-devtools*)` in grok.sh). Grok is unlimited for code. For screens, give Swaraj an exact eye checklist (action, what to look at) and take his feedback.
- NO AGENT CHECKS SCREENS. Swaraj, 18 December 2026: visual fidelity is his job alone, not Grok's and not the orchestrator's; both are too expensive. Agents test code and running programs only; screen look is on his eye checklist.
- NEVER TELL GROK OR ANY AGENT ABOUT LIMITS OR COST, and do not plan around limits. Swaraj, 18 December 2026: limits are an annoyance, not a blocker. When Cursor/Grok runs out he moves to OpenCode, then Cline, OpenCode credits, OpenCode Go (DeepSeek 4.1), or Codex (GPT 6.2 Luna). Small models code well when an orchestrator guides them. Scope a chat narrowly only for quality, never for cost.
- Ask Grok for everything else: reading, testing, looking. It is cheap; the orchestrator's limits are not.
- The orchestrator never drives Chrome (Swaraj, 18 December 2026: it uses too many tokens). Grok looks at screens and reports in full detail. Its prompt never says what answer is expected: it asks what is seen, and the orchestrator compares that with the spec.
- A faulty path is removed and written again as one flow. Every test measures the real effect and is seen to fail.
- Done means: whole workbench built and tested, whole registrar built and tested, and he looks at a registrar story in the workbench.

## Settled under his delegation on 17 December 2026 (tell him again at the end)
- An alarm that rings after its story ended gets its own kept run, joined to that story.
- One person, two situations, one problem: the later one ends as "continues in". No merge.
- A situation may exist before it has a person: it shows its team and "unassigned".

## CURRENT STEP (read this first after any summary)
- /loop is running (dynamic, my choice; Swaraj 18 Dec: "stick to our work completely", worried that work became endless spec repair). FIXED PATH, no more spec-checking rounds: per piece = OpenCode consultant -> one spec write -> OpenCode builder -> my own test run -> fresh OpenCode cold reviewer -> repair -> eye checklist queued for Swaraj (do not wait unless the next piece builds on that look) -> OpenCode commits by his strategy.
- DONE: 10.2 consultant `consultant-workbench-10-2-K7N3` answered all 12 blockers + 8 asks (`c102.answer.txt` in the job run folder). ALL ACCEPTED, incl. PROPOSED: box 300x144, row step 182, minimap cap 420x150; 100% = scale 1; value text table; `{"$stored_value": n}`; secret-name list both profiles; registrar names_that_are_not_secrets=["token"]; ReceiveDevLogLines entrypoint on all five DEV_LOG_SERVICE bindings; coordinator removed everywhere; poll field renamed client_known_line_identities; day-zone 400 made in the poll route. I SETTLED: the per-program number prefix carries an isolate start id (UUID v7), so restarts never repeat numbers.
- NOW: spec writer `spec-writer-workbench-10-2-P4H8` (run `w102`). NEXT: OpenCode commit chat (spec + opencode.json + notes), then the 10.2 builder.
- PARALLEL (Swaraj, 18 Dec): a background OPUS session `registrar-spec-orchestrator` (id eec46f75; started with `claude --bg --model claude-opus-5-5 --effort medium --permission-mode auto`, handoff in the job folder coagents/registrar-spec.prompt; NEVER the subagent tool, which cannot pick a model; talk to it with `claude --bg --resume`, read its report at the job folder reg/report.md) orchestrates the REGISTRAR SPEC with OpenCode runs named `reg-*`; it edits only knowledge_base/implementation_specs/situation_registrar/ through OpenCode, never commits, reports to me; its notes: /home/swarajbari/.claude/jobs/cf3f03b6/tmp/reg/notes.md. Method for it: write, check once, fix once, buildability per piece, consultant per piece. I check its work and commit it. MY COMMIT CHATS MUST NOT ADD the registrar spec folder while it is working.
- Read-only proof: compare `git diff HEAD -- knowledge_base workbench situation_registrar package.json` hash (`*.code-before`), because my notes edits change the whole-folder fingerprint.

## Tasks
| # | Task | Waits for | State |
|---|---|---|---|
| 1 | Piece 10.1, the curl tab: Grok run `p1-main` | – | BUILT (Grok says all rows pass; 2% of the weekly limit used), chat `aef7ce83-32cd-48d1-bf39-ee160933d73b`. Grok weekly limit next resets 24 Dec 23:57; check `grok usage` after each piece |
| 2 | Check 10.1: gates, forbidden files hash, live rows, hidden checks C1 to C19 by a fresh Grok chat, browser look | 1 | RUNNING |
| 3 | Commit 10.1 | 2 | Eye check passed 18 Dec; my commit undone; Grok to commit by the strategy |
| 4 | Write the workbench spec from its consultation and check it against the source | 3 | WRITTEN by Grok `law-writer-workbench-8H3C` (run `spec-wb`, uncommitted, +964 -830); its report was lost when the limit ran out mid-verification. CHECKED by OpenCode `spec-checker-workbench-4N7W` (run `spec-wb-check`, folder unchanged): mostly faithful; findings M1-M11, W1-W7, I1-I3 (kept, under delegation), C1-C6, F1-F6; verdict not buildable until fixed. FIXING: OpenCode `spec-fixer-workbench-6T9B` (run `spec-wb-fix`), all but LW1. LW1 names `record_dev_log_moment`, which the design removes. SWARAJ DECIDED 18 Dec: "never reword" protects checks that are still true; a check describing what the new design removed is obsolete and is rewritten in the new design's words (same effect proved). Clean out all history; never keep old things that confuse agents. DONE: fixer `spec-fixer-workbench-6T9B` (30 fixed), cleaner `spec-cleaner-workbench-3H8L` (LW1 rewritten to run_call_inside_its_frame / make_one_line; 13 rows kept; leftovers marked; 10.3 got run-store-down and both-down tests). Second checker `spec-checker-workbench-9P2Q`: still NOT buildable (M1-M13, W1-W2, I1-I4, C1-C4, F1-F5, files filter). Second fixer `spec-fixer-workbench-1V5K` (run `spec-wb-fix2`) running; it DESIGNS five gaps the source left open (trigger words carrier, reading inside one call, value pieces, names in 10.2 before the code record, level/belongs_to): review its reasoning, settle under delegation, tell Swaraj at the end. Third checker `spec-checker-workbench-7D4M` (resumed after the crash): NOT buildable (place read path, map zoom value, key shapes, inside-of-call resend; 33 rows). SETTLED BY ME 18 Dec (tell Swaraj at the end): kept runs store places in their run-store object from 10.3; an open call's inside is sent once then only new lines; a run opens at 100% with step 1 top-left, follow goes to step 1 at 100%; T1 denylist = DEV_LOG_SERVICE, workbench-dev-log-service, x-workbench-recording-door, recording_context_snapshot, all moment-kind names; a known key-shape list. Fixer `spec-fixer-workbench-8R1C` (run `fix3`) running. STOP RULE: after this fix, one last checker judges only whether 10.2 can be built; smaller findings go to the 10.2 consultant, whose job is to question the plan anyway. |
| 5 | Write the registrar spec the same way (`law-reg.prompt`) | 4 | to do |
| 6 | Pieces 10.2 to 10.8, one at a time, with the full method below | 4 | to do |
| 7 | Registrar pieces 6.1 to 6.5 | 5, 6 | to do |
| 8 | Repeat the "story shows the save" proof on the real registrar | 7 | to do |
| 9 | Final message with the exact commands for Swaraj | 8 | to do |
| 10 | Skill review with Swaraj (below) | his word | to do |

**The method for each piece from 10.2 on:** consultant (one Grok read-only chat, fed the saved conversation) → fresh briefing chat that questions the plan → `/code` builder → my own check → fresh cold reviewer → repair → commit.

## What was found, and the task it created
| Found | Task it created |
|---|---|
| Repaired code still stores secrets in clear, loop limit does not hold, boxes hold names only, deployed builds carry logging | Pieces 10.2, 10.6, 10.8 |
| Logs are sent only after the work ends, so a stuck story shows an empty map | Must be built with Stop, 10.7 |
| Pointing the page at the shared store would open old saved runs empty | Moved to 10.3 with both stores readable |
| Registrar saves nothing to disk; three of four stores are stand-ins; one shop can write into another's | Registrar 6.1, 6.2 |
| The saved consultation sits in the spec folder and holds the hidden checks | Tell the reviewer, never the builder, and check the builder's log for that file name |
| `project_workbench_compile_time_dev_log.md:21` and `project_plan_1_conversation.md:13` are out of date | Correct them in task 4 |
| Piece 8 conversation locks never written into the spec: calendar "Lock A" (past days with no runs can be picked) and the underlined date that goes back to today, no banner, no button. Source: `agent_memory/handoff_piece_8_visual_opus_claude.md` lines 26-28 | Task 4 writes them into the spec; never let a builder "fix" them |
| Silent-law choices settled under delegation for 10.1: tabs scroll inside the bar and a new tab is brought into view; gone runs say "This temporary run's lines are gone. Close the tab."; today is the laptop's local day; separate unreachable messages | Task 4 writes them into the spec; tell Swaraj at the end |
| `agent_memory` and design files outside the specs still say situations are merged | List comes with task 5; change them after it |

| The log service answers 500, not 400, to a POST that is not a delivery | 10.2 rewrites that file: test a malformed POST |
| The `grok` command has no browser tool (tested 18 December 2026); the browser Swaraj remembers is the one inside the Cursor desktop app | The Chrome MCP (`~/.config/chrome-devtools-mcp-wrapper.sh`, his own signed-in Chrome) is now in Grok's settings, open to every Grok chat by his word. Blind look at 10.1 before its commit |

## Progress on 10.1
- My own checks passed on the running programs: one curl gave one new run, two at once gave two, ten health requests gave none, and the map has 145 boxes and 144 joining lines with the save inside.
- Snapshot of the build: git tree `c394c708b812f99e59c6a0d6fb80c50845aef06e`. Cold review: Grok run `p1-review`, 17 of 19, done. Blind look in Chrome: run `p1-look`, done.
- Found by the blind look: the new tab can land outside the visible bar; the page scrolls sideways into a blank body; dead temporary tabs stay for ever; the page uses the wrong day after midnight in India; polls slow down with many tabs.
- Running: consultant `consultant-workbench-10-5F8Q` (run `p1-consult`), which sorts both reviews against the spec and writes ONE repair prompt. Consultant done. Repair builder `builder-curl-tab-repair-2W7P` (run `p1-fix`, session a280970a-c3fe-480e-8569-69f0905d8170) STOPPED by Swaraj's word; finishing chat `builder-curl-tab-finish-8K4D` (run `p1-finish`, session 202cd959-650f-42d0-8b25-2b3f839ac3de) DONE 10:17; my own run: both gates exit 0, live rows 13 PASS, page checks 14 PASS; snapshot `snap/p1-finished.tree`. Weekly limit 80%. Waiting for Swaraj's eye check on 8787-8789, then commit 10.1. at 09:3x on 18 Dec, mid-work; its partial changes are in the folder, snapshot tree in `snap/p1-fix-stopped.tree`. Then: recheck code and blind look, commit 10.1.

## Swaraj's eye check of 10.1, 18 December 2026 (10:42)
- Passed by his eye: tab appears within a second on Home; second curl adds a second tab; clicking a tab does not blank the page; names wrap and are readable; zoom out and in readable; minimap moves the map; input hover says "Click the node to pin this."; close and reload; today's date.
- His decisions: the run does NOT open zoomed out to fit; it opens at a readable zoom, and he scrolls himself (the minimap gives the whole picture). "follow the run" starts at step 1 and zooms in to readable. All boxes have the same size. Readability and understanding come first; seeing the whole run at once does not matter.
- Settled with him: the map stays ONE column (no newspaper columns, no layout rewrite). CARRY INTO 10.2: the run opens zoomed in to a readable size that fills the screen, not shrunk to a 2% stick; the minimap is a little wider; "follow the run" starts at step 1 and zooms in to readable; all boxes the same size (undo this morning's grow-to-fit height). Write these into the spec with task 4.
- His question: the piece-8 sample run "laptop_home_visual_seed_story", attempt 9, shows "RUNNING" forever in the bar.
- Empty input, output and card data: expected; pieces 10.2 (went in / came out, including true/false answers), 10.4 (code), 10.5 (changes).

## For the skill review with Swaraj
There were two different kinds of work, and the build skill describes only the second:
1. **Thinking work:** strong chats that audit, find what he already decided, and design. The orchestrator carries his words and checks claims.
2. **Building work:** consultant, briefing, `/code` builder, cold reviewer, with Grok.

To go through with him: read this whole conversation again; describe each kind and how one hands over to the other; a spec is not "ready to build" until the thinking work has said so; look up the record before asking him; tests that measure the effect; stand-ins that name their replacement; never delete before naming what exists nowhere else; Grok commands in place of cursor-agent; Node version.
