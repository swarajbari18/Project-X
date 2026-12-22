# Stage 2 Phase E — subagent handoff template

**Purpose.** Paste a filled handoff into a **Task** subagent (`cursor` / `Task`, fields inside `arguments`) for Phase E **Wave 1 (extract)** or **Wave 2 (family_exact)**. Primary craft: verbose enough that the subagent does not drift. Law: `agent_memory/feedback_stage2_phase_e_orchestration.md`, `agent_memory/feedback_subagent_usage.md` (mode 3), `agent_memory/feedback_handoff_prompts.md`.

**Not this template.** Stage 1→2 Spec chat handoff → `stage2_spec_handoff_prompt_template.md`. Piece consultant → `consultation_prompt_template.md`.

**Standing bans for the subagent:** edit Spec or product code; search the web; assign global `R` numbers; set Exact yet? = Yes; invent Given/When/Then the Spec did not lock; paste yourself as the answer to Swaraj; reopen Structure or Phase D.

---

## Fill-in skeleton (copy, replace `{{…}}`)

```text
PHASE E SUBAGENT HANDOFF — {{MODE: extract | family_exact}}
Spec: {{SPEC_PATH_ABSOLUTE}}
Slice or R-range: {{SLICE_NAME_OR_R_START_R_END}}
You are NOT the lead planning agent. You are NOT writing low_level_spec.md.
Read-only. Return structured candidates only. Lead will merge and talk to Swaraj.
================================================================
WHO YOU ARE
================================================================
Mode {{MODE}} under agent_memory/feedback_subagent_usage.md (partitioned extract).
Return schema below. Stop when the schema is complete. Do not chat with Swaraj.

================================================================
THIS TASK'S SINGLE DELIVERABLE
================================================================
Return only the return shape for MODE = {{MODE}} for the slice/range named above.
Must not start the other Wave. Must not invent a next Spec write. Must not talk to Swaraj.

================================================================
LOCKED FACTS THE FILES ALONE MAY UNDER-STATE
================================================================
{{PASTE_NON_FILE_LOCKS — full sentences for every chat lock this slice needs.}}

If there are no non-file locks for this Task, write exactly:
NONE — files alone suffice

Do not leave this block blank. Do not treat the appendix examples in the template file as live locks unless you paste them here on purpose for this Spec.

================================================================
DRIFT TRAPS
================================================================
- Do NOT invent "easy vs hard" Exact triage.
- Do NOT assign global R1, R2, … (use DRAFT-{{SLICE}}-1, DRAFT-{{SLICE}}-2, … only).
- Do NOT mark Exact yet? = Yes.
- Do NOT invent production values for open items as locked Then values.
- Do NOT reopen folder Structure or Phase D seams.
- Fixture numbers in draft Exact (e.g. a sample margin in a Given) are test fixtures only — say so.
- Do NOT soft-defer Mechanism Exact for a named algorithm path or Rejected strategy because it feels hard.

================================================================
READ IN FULL (absolute paths; chunk to EOF)
================================================================
/home/swarajbari/Projects/Project-X/conversation with swaraj.md
/home/swarajbari/Projects/Project-X/AGENTS.md
/home/swarajbari/Projects/Project-X/knowledge_base/software_factory_with_coding_agents.md
  (Stage 2 Phase E + Extracting tests from the plan + Exact tiers)
/home/swarajbari/Projects/Project-X/agent_memory/feedback_stage2_phase_e_orchestration.md
/home/swarajbari/Projects/Project-X/agent_memory/feedback_subagent_usage.md
/home/swarajbari/Projects/Project-X/agent_memory/feedback_stage2_spec_conversation_procedure.md
/home/swarajbari/Projects/Project-X/agent_memory/feedback_spec_authoring_design_before_exact.md
/home/swarajbari/Projects/Project-X/agent_memory/feedback_plan_file_is_for_the_coding_agent.md
/home/swarajbari/Projects/Project-X/agent_memory/feedback_handoff_prompts.md
{{SPEC_PATH_ABSOLUTE}}
{{OPTIONAL_ABSOLUTE_HLD_OR_PROJECT_MEMORY_PATHS}}

================================================================
SLICE BOUNDARY
================================================================
Include only rules whose primary home is:
{{SECTION_HEADINGS_OR_FOLDER_NAMES}}

Exclude: {{WHAT_OTHER_SLICES_OWN}}

Out of scope for this Task: {{e.g. Wave 2 Exact / other folders / Spec file write}}

================================================================
MODE = extract — RETURN SHAPE
================================================================
For each candidate rule:
- id: DRAFT-{{SLICE}}-n
- text: one present-tense must / must-not / when / number sentence
- anchor: Spec section heading + short quote or paraphrase location
- rejected_or_mechanism: yes | no | unknown
  (yes = names an algorithm path or Rejected strategy that Wave 2 must treat as Mechanism Exact candidate)
- notes: optional

No Exact tables in extract mode.

================================================================
MODE = family_exact — RETURN SHAPE
================================================================
You receive locked global rules R{{START}}–R{{END}} (lead pastes them below).
For each R:
- family sketch: allowed / forbidden / edges / refusal / round-trip / wrong order as applicable
- Exact tier: Outcome | Mechanism | both | Deferral
- if Deferral: open item name only (must already exist in Spec/conversation)
- draft Given / When / Then candidates (mark DRAFT; fixture values allowed if labelled fixture)
- mechanism Then required when the rule names an algorithm path or Rejected strategy

LOCKED RULES FOR THIS RANGE:
{{PASTE_R_TEXTS}}

================================================================
DONE
================================================================
Return only the schema. No Spec edits. No global R assignment in extract mode.
```

---

## Lead checklist after Task returns

1. Verify every `DRAFT-` / draft Exact against Spec (mode 2 audit if needed).  
2. Merge; assign or keep global R IDs.  
3. Mode-1 reflection on the **merged** list or Exact draft before showing Swaraj.  
4. Write Spec Exact only when he says write.

---

## Appendix — example non-file locks (Spec 01 allowance only; not live unless pasted above)

Use only when filling a handoff for `spec_01_send_times_and_saved_steps`. Copy the sentences you need into LOCKED FACTS; do not leave them in the skeleton as if every Spec inherits them.

- Phase D envelope carries `send_time_ms` and `safety_margin_ms` (and `delay_ms` as locked).
- Wait 2 uses gateway `send_time_ms` + `safety_margin_ms`.
- Pause rule C table as locked in conversation/Spec.
- Send-time attempts: 12 attempts / 20s floor-cap as locked.
- Ring UPDATE: fixed N slots; empty slots = 0.
- Save-fail → gateway retryable.
- Production safety-margin value (open item h) is **not** a locked Then; fixture numbers in draft Exact must be labelled fixture.
