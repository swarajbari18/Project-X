---
name: feedback-one-spec-many-implementation-pieces
description: "One rolling Spec law file per component/area; verify-sized cuts are implementation pieces — never split one product path into many Spec folders; 9 Dec 2026"
metadata:
  type: feedback
---

Swaraj, 9 December 2026, Situation Registrar Stage 2 chat: agents misread the software factory as requiring many Spec files (Versions, Notices, …). His intent from the start: **one Spec file**, rolling as law grows; **implementation pieces** are the small units he verifies. Root `consultation_prompt_template.md` and `implementation_prompt_template.md` already assume that. The factory gap caused Spec-boundary fights (who owns co-save) where the product has one save path.

**Factory lines that caused the misread (now corrected in `knowledge_base/software_factory_with_coding_agents.md`):**
- Module defined as “small enough to plan in one conversation”
- Low-level spec: “One Tend component … may have several spec files”
- Road: “A component takes several plans, one per module”

**How to apply:**
- Stage 2: one rolling `low_level_spec.md` for the component or major area. Do not open Spec 02 to shrink a conversation.
- Stage 3: cut `implementation_pieces.md`; implement piece by piece; review each piece.
- Modules = code units inside the Spec. Pieces = verify slices. Specs ≠ pieces.
- Registrar folder’s seven Spec skeletons are an old estimate, not a license to keep that cut if the product path is one.

Related: [[feedback-stage2-spec-conversation-procedure]], [[feedback-spec-authoring-design-before-exact]], [[feedback-handoff-prompts]], [[feedback-implementation-prompt-chat-only]].
