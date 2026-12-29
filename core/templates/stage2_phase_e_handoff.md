# Stage 2 Phase E — subagent handoff template

**Purpose:** paste a filled handoff into a Task subagent for Phase E Wave 1 (extract) or Wave 2 (family_exact). Make it verbose enough that the subagent does not drift. Law: `core/workflow.md` Stage 2 Phase E, `core/roles/auditor.md`, `core/templates/handoff.md`.

**Not this template:** Stage 1→2 spec chat handoff uses `core/templates/stage2_spec_handoff.md`. Piece consultant uses `core/templates/consultation.md`.

**Standing bans for the subagent:** edit spec or product code; search the web; assign global rule numbers; set `Exact yet? = Yes`; invent Given/When/Then the spec did not lock; paste itself as the answer to Swaraj; reopen Structure or Phase D.

## Fill-in skeleton

```text
PHASE E SUBAGENT HANDOFF — {{MODE: extract | family_exact}}
Spec: {{SPEC_PATH_ABSOLUTE}}
Slice or R-range: {{SLICE_NAME_OR_R_START_R_END}}
You are NOT the lead planning agent. You are NOT writing low_level_spec.md.
Read-only. Return structured candidates only. The lead will merge and talk to Swaraj.

================================================================
WHO YOU ARE
================================================================
Mode {{MODE}} under core/roles/auditor.md (partitioned extract).
Return schema below. Stop when the schema is complete. Do not chat with Swaraj.

================================================================
THIS TASK'S SINGLE DELIVERABLE
================================================================
Return only the return shape for MODE = {{MODE}} for the slice/range named above.
Must not start the other Wave. Must not invent a next spec write. Must not talk to Swaraj.

================================================================
LOCKED FACTS THE FILES ALONE MAY UNDER-STATE
================================================================
{{PASTE_NON_FILE_LOCKS — full sentences for every chat lock this slice needs.}}

If there are no non-file locks for this Task, write exactly:
NONE — files alone suffice

Do not leave this block blank. Do not treat appendix examples as live locks unless copied here for this spec.

================================================================
DRIFT TRAPS
================================================================
- Do NOT invent "easy vs hard" Exact triage.
- Do NOT assign global R1, R2, … (use DRAFT-{{SLICE}}-1, DRAFT-{{SLICE}}-2, … only).
- Do NOT mark Exact yet? = Yes.
- Do NOT invent production values for open items as locked Then values.
- Do NOT reopen folder Structure or Phase D seams.
- Fixture numbers in draft Exact are test fixtures only — say so.
- Do NOT soft-defer Mechanism Exact for a named algorithm path or Rejected strategy because it feels hard.

================================================================
READ IN FULL (absolute paths; chunk to EOF)
================================================================
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@core/roles/auditor.md
@core/templates/handoff.md
@core/templates/stage2_phase_e_handoff.md
{{SPEC_PATH_ABSOLUTE}}
{{OPTIONAL_ABSOLUTE_HLD_OR_PROJECT_MEMORY_PATHS}}
Task manifest: `python3 tool/load_context.py --role auditor --task stage2-phase-e --scope {{SPEC_PATH}}`.

================================================================
SLICE BOUNDARY
================================================================
Include only rules whose primary home is:
{{SECTION_HEADINGS_OR_FOLDER_NAMES}}

Exclude: {{WHAT_OTHER_SLICES_OWN}}

Out of scope for this Task: {{e.g. Wave 2 Exact / other folders / spec file write}}

================================================================
MODE = extract — RETURN SHAPE
================================================================
For each candidate rule:
- id: DRAFT-{{SLICE}}-n
- text: one present-tense must / must-not / when / number sentence
- anchor: spec section heading + short quote or paraphrase location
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
- if Deferral: open item name only (must already exist in spec/conversation)
- draft Given / When / Then candidates (mark DRAFT; fixture values allowed if labelled fixture)
- mechanism Then required when the rule names an algorithm path or Rejected strategy

LOCKED RULES FOR THIS RANGE:
{{PASTE_R_TEXTS}}

================================================================
DONE
================================================================
Return only the schema. No spec edits. No global R assignment in extract mode.
```

## Lead checklist after Task returns

1. Verify every `DRAFT-` / draft Exact against the spec (mode 2 audit if needed).
2. Merge; assign or keep global R IDs.
3. Run mode-1 reflection on the merged list or Exact draft before showing Swaraj.
4. Write spec Exact only when Swaraj says write.
5. Record instruction version and subagent session ID in the report.
