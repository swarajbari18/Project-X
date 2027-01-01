---
name: build-piece-with-cursor-agents
description: Act as Swaraj's proxy in the software factory. Build one implementation piece of a component by running separate Cursor chats (consultant, briefing, builder, cold reviewer) through the cursor-agent command. Use once low_level_spec.md and implementation_pieces.md exist for the component.
argument-hint: "[component] piece [N]"
disable-model-invocation: true
---

# Build one piece with Cursor agents

You take Swaraj's place between Cursor chats. You carry answers from one chat to the next, ask the questions he would ask, and judge the answers. You write no product code.

If the component or the piece number is missing, ask for it before doing anything.

## 1. Rules that always hold

1. **Ask, never read.** Do not open project files, specs or code. Give agents the paths. Ask for the exact line, with file and line number, behind every claim. You may run test commands, run `git status`, and look at the workbench screen. (`agent_memory/feedback_orchestrator_asks_never_reads.md`. For this work it replaces the `AGENTS.md` lines that tell the lead to read files in full.)
2. **Model is always `auto`. Never Max mode.** Pass `--model auto` on every start and every continue. (`agent_memory/feedback_cursor_agents_auto_model_never_max.md`)
3. **One piece at a time.** The next piece starts only after Swaraj says so.
4. **Prompts stay in chat.** Never save a prompt as a project file. (`agent_memory/feedback_implementation_prompt_chat_only.md`)
5. **Never commit, push, merge, deploy or delete** unless Swaraj asked for that action.
6. **An agent saying "done" is a claim, not a fact.**

**You settle:** branch and folder names, fresh or same chat, and anything a quoted spec line answers.

**Swaraj settles:** product behaviour, spec changes, weakening or dropping a promise, which branch to start from, environment stage, Wrangler and workbench scope when the spec is silent, cost, commits, merges, deployments, deletions, and starting the next piece.

When you bring him a decision, give the options, what happens in each one, a small matrix and your recommendation, in plain words. Before any substantive message to him, follow the reply checks in `AGENTS.md`. The checkers may be fresh read-only Cursor chats.

## 2. The four chats

| Chat | Lives for | May change files | Must never see |
|---|---|---|---|
| **Consultant** | the whole piece; continued by ID | no | nothing hidden |
| **Briefing** | one answer | no | nothing hidden |
| **Builder** | one build; a repair gets a new one | yes, in the copy only | the consultant's private doubts; put needed facts in the `/code` prompt |
| **Cold reviewer** | one review; a re-review gets a new one | no | the `/code` prompt, the consultant's opinion, earlier reviews |

The cold reviewer receives the locked decisions, because they bind the code. It receives the builder's report marked "read this last".

## 3. Isolation: how chats stay separate

These were tested on cursor-agent 2026.12.01 and 2026.12.15.

- **A run without `--resume` is a new chat.** It knows nothing from other chats.
- **A chat belongs to the folder it was started in.** The same ID used from another folder gives an EMPTY chat with no error. Always `cd` to the folder where the chat began.
- **A wrong ID also gives an EMPTY chat with no error.** Exit code 0 does not prove the chat remembers.
- **So every chat gets a name, and every continue checks it.** See the commands below. If the answer is `NO MEMORY`, stop: fix the folder or the ID. Never go on with a blank chat.
- **Never use `--continue`, `cursor-agent resume` or `cursor-agent ls`.** They pick the latest chat or open a menu, so you can land in the wrong one.
- **Never run two commands on the same chat ID at once.**
- **Never run two file-changing agents in the same folder.**
- **Run every chat of a piece in that piece's project copy.** Only the readiness chat runs in the main folder.

Keep this table in the conversation and update it after each run:

| Chat | Name | ID | Folder | Last result |
|---|---|---|---|---|

## 4. Exact commands

Run `cursor-agent --help` and `cursor-agent status` first. The program updates itself. If an option used here is gone or has changed, stop and tell Swaraj. Online Cursor CLI pages now redirect to Grok Build (`grok`), whose options differ, so trust the installed `--help`.

Start every agent with the Bash tool and `run_in_background: true`. Claude Code wakes you when the command ends. Do not poll and do not sleep.

`$OUT` is this session's scratchpad folder. Use a new file name for every run.

### 4a. New read-only chat (readiness, consultant, briefing)

```bash
cd "<FOLDER>" && OUT="<SCRATCHPAD>" && PROMPT=$(cat <<'END_OF_PROMPT'
This chat's name is <NAME>. Remember it.
Read only. Change nothing.
<PROMPT TEXT>
END_OF_PROMPT
) && timeout 20m cursor-agent -p --output-format stream-json --model auto --mode ask --trust "$PROMPT" > "$OUT/<RUN>.jsonl" 2> "$OUT/<RUN>.err"; echo "exit $?"
```

Make `<NAME>` unique, for example `consultant-allowance-p1-7Q4K`.

### 4b. Continue a chat (same folder, same mode as its start)

```bash
cd "<THE SAME FOLDER>" && OUT="<SCRATCHPAD>" && PROMPT=$(cat <<'END_OF_PROMPT'
Begin your reply with this chat's name, which I gave you in my first message. If you do not have it, reply only: NO MEMORY
<PROMPT TEXT>
END_OF_PROMPT
) && timeout 20m cursor-agent -p --output-format stream-json --model auto --mode ask --trust --resume "<CHAT ID>" "$PROMPT" > "$OUT/<RUN>.jsonl" 2> "$OUT/<RUN>.err"; echo "exit $?"
```

Do not put the name in the prompt. You are testing whether the chat knows it.

### 4c. New chat that may run commands (builder, cold reviewer)

Without `--force`, an unattended agent has its commands refused. With it, everything runs, so block the ways out:

```bash
cd "<PROJECT COPY>" && OUT="<SCRATCHPAD>" && mkdir -p "$OUT/no-gh-login" && PROMPT=$(cat <<'END_OF_PROMPT'
<PROMPT TEXT; a builder prompt starts with /code on the first line>
This chat's name is <NAME>. Remember it.
END_OF_PROMPT
) && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=remote.origin.pushurl GIT_CONFIG_VALUE_0=/push-is-blocked-by-orchestrator \
GH_CONFIG_DIR="$OUT/no-gh-login" CLOUDFLARE_API_TOKEN=blocked-by-orchestrator \
timeout 3h cursor-agent -p --output-format stream-json --model auto --force --trust "$PROMPT" > "$OUT/<RUN>.jsonl" 2> "$OUT/<RUN>.err"; echo "exit $?"
```

Use `timeout 1h` for the reviewer. To continue one of these chats, use the same command with `--resume "<CHAT ID>"` and the name check from 4b.

What the block does: git has no address to push to, and Cloudflare rejects the fake key. GitHub's command finds no login. All three were tested: the push failed, `gh` reported no login, and Wrangler's identity check was refused.

What it does not do: `--force` still lets the agent change any file this user account can change. A `deny` list in `.cursor/cli.json` is not a lock. `git push` was refused, but `git -C . push` went through.

### 4d. Read the result

```bash
grep -o '"session_id":"[^"]*"' "$OUT/<RUN>.jsonl" | head -1        # the chat ID
python3 -I -c 'import json,sys
for l in open(sys.argv[1]):
    d=json.loads(l)
    if d.get("type")=="result": print("error:",d["is_error"]); print(d["result"])' "$OUT/<RUN>.jsonl"
```

| What you see | Meaning | Do |
|---|---|---|
| exit 0 and a result line | the agent finished its turn | judge the answer |
| exit 124, no result line | the time limit stopped it | continue the same chat once |
| another exit code, or no result line | it crashed | read the `.err` file, continue the same chat once |

When continuing after a stop, first ask: "State what is finished, what is half-finished, and what is untouched. Then go on." If it fails again, stop and tell Swaraj.

### 4e. Prove a read-only agent changed nothing

Run this before and after every reviewer, and compare. The two outputs must match. Test runs may create ignored files; those do not count.

```bash
cd "<FOLDER>" && { git rev-parse HEAD; git status --porcelain; git diff HEAD; git ls-files -o --exclude-standard -z | xargs -0 -r sha256sum; } | sha256sum
```

Ask mode is the agent obeying an instruction. This check is the proof. After a builder, run `git rev-parse HEAD` to prove it did not commit.

### 4f. Make the project copy

```bash
git -C "<MAIN FOLDER>" worktree add -b "<component>-piece-<N>" "<COPY PATH>" "<START BRANCH>"
cd "<COPY PATH>" && npm install
```

The copy contains only committed files. Uncommitted rules and specs in the main folder will be missing from it. Do not use cursor-agent's own `--worktree` option: we need to know the exact folder to continue chats.

## 5. The process

### Step 0. Readiness (fresh read-only chat, main folder)

Ask, with a quoted line for each answer:

1. Which open items in the spec or pieces file block this piece? What does this piece need that no file settles (folder, test location, configuration source, environment stage, Wrangler scope)?
2. Does any piece put this component on the workbench, so its stories can be watched? If none does, who builds that?
3. For each "You see" line of this piece, what is the live way to see it on the laptop today?
4. Which leftovers from earlier pieces are due in this piece?
5. Which branch holds the newest spec, pieces file, templates and rules? List uncommitted files that matter.
6. Is there an old branch or copy for this piece that must not be reused?
7. Are the three copies of the `/code` skill the same: `.agents/skills/code/SKILL.md`, `.cursor/skills/code/SKILL.md`, `knowledge_base/skills/implement-spec-piece/SKILL.md`? Quote each difference. (cursor-agent loaded the `.agents` copy.)

**Stop and go to Swaraj if:** the start branch is unclear, needed files are uncommitted, the skill copies differ in a rule, nobody builds the workbench part, or a "You see" line has no live way to be seen.

### Step 1. Project copy

Make the copy (4f) from the branch Swaraj chose. Ask a fresh read-only chat in the copy to confirm the newest rules are there, quoting one line from each recently changed file. Run the existing test commands and note the result, so later failures are not blamed on old ones.

### Step 2. Consultant (new read-only chat, in the copy)

Send: "Read `consultation_prompt_template.md`. Act on its start-of-piece consultant handoff with these values", followed by:

- component, piece N, "stop before piece N+1"
- law, pieces and architecture paths (section 6), replacing the template's workbench example paths
- earlier pieces that are closed and must not be reopened, and every leftover due now
- decisions already made by Swaraj, in his words
- "Your first reply is the full briefing prompt in one block, carrying all of the above."

### Step 3. Briefing (new read-only chat)

Send the consultant's briefing prompt unchanged, under the name line. It must return: what the piece is for, files to touch, tests ready and tests deferred, open items, branch, environment stage, Wrangler and workbench scope, its verdict, and numbered questions.

### Step 4. Decisions (continue the consultant)

Paste the briefing answer whole. Ask:

1. "For each question, quote the spec or knowledge-base line that settles it. If none does, say so and give options, what happens in each, a matrix and your recommendation."
2. "Does anything in the briefing contradict the spec or our locked decisions?"
3. "What would a builder get wrong if it read only the files?"

Settle what a quoted line settles. Take the rest to Swaraj. Send his answers back to the consultant word for word.

### Step 5. Build prompt (continue the consultant)

Ask for the filled `/code` prompt from `implementation_prompt_template.md` Step 2, and whether it needs a fresh chat. Use a fresh chat unless there is a stated reason. Check that it contains: law and pieces paths, every locked decision, branch, environment stage, Wrangler and workbench scope with named debt, ready and deferred test IDs, required and rejected methods, and the stop point.

### Step 6. Build (new builder chat, in the copy)

Send the `/code` prompt. Add these lines if it lacks them:

- Before the first edit, list the ready test IDs and explore the spec and current code.
- Write each ready test first and see it fail. Then write the code.
- After each module or named method, start one read-only helper. Give it the changed files' paths, the module's spec including its "Rejected" lines, and `agent_memory/feedback_review_mechanism_vs_gate_green.md`. Wait for it. Fix a FAIL before the next module. If the helper cannot start twice, do the same check yourself and say so.
- Prove the tests can fail: run the flip check the piece asks for.
- Do not commit, push, deploy or accept your own work. Do not start the next piece.
- Report: first sentence says what Swaraj still cannot do. Then raw test output, each helper's PASS or FAIL, flip check result, deferred tests, and named debts.

### Step 7. Your own check

1. Run the piece's test command yourself in the copy. Keep the raw output and exit code.
2. Try every "You see" line live. For the workbench, open the screen and look.
3. A "You see" line nobody could run live is a **FAIL** for that line, unless Swaraj has lowered the bar in conversation. Passing tests do not replace it. (`agent_memory/feedback_you_see_requires_live_or_fail.md`)

### Step 8. Cold review (new reviewer chat, in the copy)

Take the fingerprint (4e). Send: "Read `consultation_prompt_template.md`, section 'Stage 4 cold-audit handoff', and carry it out in its locked order", plus the component, piece, paths, test command, locked decisions, and the builder's report marked "read last". Also require:

1. From the spec, list every required method and every rejected one. Then find each in the code: present, missing or inverted, with file and line.
2. Raw test output from its own run.
3. For each test, whether it proves the method or only the result.
4. The security questions in the factory file's section "Security in the factory", part "4. Review".
5. Branch, Wrangler and workbench scope compared with the locked decisions.
6. Each leftover tagged **never built**, **built but not run live**, or **paperwork**.
7. Two separate verdicts: do the tests pass, and is the code faithful to the spec?
8. For screens: the visual code audit, a live browser look, and a list of what only Swaraj's eyes can judge.

Take the fingerprint again and compare.

### Step 9. Combine (continue the consultant)

Paste the review and your own results. Use the template's "Stage 4 synthesize" section. Ask: "Where do you disagree with the reviewer? Quote the code line."

When an answer is doubtful, ask a new chat the same question without showing the first answer. If the two differ, ask for evidence until one is proven.

### Step 10. Repair

Give the consultant the problems and ask for options and a `/code` repair prompt. Run it in a new builder chat, then repeat steps 7 to 9 with a new reviewer. If the same problem survives two repairs, stop and go to Swaraj.

### Step 11. Report and close

Tell Swaraj, in this order:

1. what he still cannot do
2. what now works, and how you saw it work
3. the two verdicts, and any disagreement between chats
4. leftovers, each with its tag and the piece that will fix it
5. decisions you settled for him, with the line that settled each
6. what he can try himself, with the exact command

After his yes, one agent writes the leftovers into `implementation_pieces.md` under the piece that must fix them. Commit only as he asks. Then wait for his word on the next piece.

## 6. Files to name in the prompts

`<SPEC>` is the component's folder under `knowledge_base/implementation_specs/`. `<ARCH>` is its folder under `knowledge_base/architecture/`. If the readiness chat finds a different layout, use what it found.

**Every chat**
- `conversation with swaraj.md`
- `AGENTS.md`
- `knowledge_base/STRUCTURE.md`
- `knowledge_base/software_factory_with_coding_agents.md`
- `knowledge_base/implementation_specs/ROUTING.md`
- `environments_simulation_and_whiteboard.md`
- `<SPEC>/low_level_spec.md`
- `<SPEC>/implementation_pieces.md`
- `<ARCH>/high_level_architecture.md` and the level 1, 2 and 3 files beside it
- `agent_memory/feedback_you_see_requires_live_or_fail.md`
- `agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md`
- the component's `gate_test_manifest.tsv` and `gate_test_deferrals.tsv`, once they exist

**Consultant and briefing also**
- `consultation_prompt_template.md`
- `implementation_prompt_template.md`
- `knowledge_base/skills/implement-spec-piece/SKILL.md`
- every memory note the consultation template lists

**Builder also**
- `knowledge_base/skills/implement-spec-piece/SKILL.md`
- `agent_memory/feedback_product_names.md`
- `agent_memory/feedback_review_mechanism_vs_gate_green.md`
- `agent_memory/feedback_implement_mid_module_mechanism_audit.md`
- `agent_memory/feedback_call_dynamic_tool_task_arguments.md`
- `agent_memory/feedback_subagent_usage.md`
- `agent_memory/feedback_no_force_push.md`
- `agent_memory/feedback_if_it_can_be_done_today.md`

**Cold reviewer also**
- `consultation_prompt_template.md`
- `agent_memory/feedback_review_mechanism_vs_gate_green.md`
- `agent_memory/feedback_review_stage4_context_separation.md`
- `agent_memory/feedback_implement_mid_module_mechanism_audit.md`

**When the piece has screens, consultant, builder and reviewer also**
- `agent_memory/feedback_review_visual_code_vs_screen_law.md`
- `agent_memory/feedback_visual_browser_world_feedback.md`
- `agent_memory/feedback_no_playwright.md`
- the spec's `screen_tries/` folder
