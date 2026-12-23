---
name: project-shared-language-model-allowance-stage2
description: "Spec 01 allowance: Stage 2 Exact done; implementation_pieces.md Option C (3 pieces); Stage 3 next; 11 Dec 2026"
metadata:
  type: project
---

**Spec path:** `knowledge_base/implementation_specs/shared_language_model_allowance/spec_01_send_times_and_saved_steps/low_level_spec.md`

**Pieces path:** `…/spec_01_send_times_and_saved_steps/implementation_pieces.md`

**A–E written.** Stage 3 choreography locked Option **C**: piece 1 send_time_counter → piece 2 gateway_worker → piece 3 ask_the_model. Gate entry `npm run allowance-gate`. Open items h/schema/b/d/e/i/j/k unchanged.

**Ask/continue lock (11 Dec 2026).** Swaraj locked: step = ask half + continue half; invoke returns no answer; continue name + resume note on the row; every booked ask writes a row (delay 0 = sending); continue may run twice (newest-version rule makes it harmless); failures go to continue; shared alarm (move only earlier, alarm function sets last); due rows start together; nothing waits on a provider call inside invoke/run_alarm (ctx.waitUntil); row send time = caller clock + delay; settings on row; 120 s call limit + watchdog; one JSON deployment setting for names/N/margin. Rules 101–113 in Spec. Why: an await cannot survive Durable Object eviction during hours-long Wait 2.

**Next:** fresh-chat briefing + `/code` piece 1 when Swaraj starts build. He may audit Spec with another agent first.

Related: [[feedback-one-spec-many-implementation-pieces]], [[feedback-stage2-phase-e-orchestration]], [[feedback-subagent-usage]].
