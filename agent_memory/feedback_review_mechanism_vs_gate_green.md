---
name: feedback-review-mechanism-vs-gate-green
description: "Stage 4 review must audit named algorithms and rejected strategies in the law against real code branches; re-running the gate and calling Accept is theatre; piece 7 RS8 shift miss"
metadata:
  type: feedback
---

On 2 December 2026, after workbench spec 01 piece 7: the machine gate was green. A review agent re-ran `npm run workbench-gate`, checked the manifest, and judged **Accept**. Swaraj later found by study that RS8 **option C (shift on insert with fast path)** was not implemented — only fast path plus **fallback renumber** for every non-fast batch. The law **rejects** full renumber as the only non-fast strategy. Display-order outcome (DL11-a) still passed.

**Why:** ready gate rows locked **product outcomes** (tree order on read, exact lines after N, volume). They did not lock a **Then** for the shift **mechanism**. Test-ready-first alone did not force the algorithm. The review agent treated gate green as translation fidelity.

**How to apply — implementing agent (`/code`):** Spec-complete modules means every **named path** in the module spec (e.g. fast, shift, fallback) and every **Rejected:** line. An escape-hatch path must not become the only implementation of the non-default case. If Check = Gate on an algorithm rule and no Exact row names the mechanism, **propose** a mechanism Then in the piece report; do not silently ship outcome-only green. See `knowledge_base/skills/implement-spec-piece/SKILL.md` § **Mechanism law vs outcome tests**. **Also:** after each law module / named algorithm, run the **Module mechanism gate (hard wait)** before the next module — Stage 4 at piece end is not enough (`feedback_implement_mid_module_mechanism_audit.md`).

**How to apply — Stage 4 review agent:** Gate green is the **floor**, not the verdict of faithful translation. Mandatory **mechanism audit**: open the rule + module spec for each algorithm in the piece; open the code; for each named path and each Rejected strategy, say **present / missing / inverted** with a cited branch. FAIL the study judgment (do not say Accept for translation) if a Rejected shape is the only non-default path, even when Vitest is green. Do not list “fallback exists, optional hardening” when the law says fallback is not the default. When the piece owns **screens**, also run the **Visual code audit** (product HTML/CSS/renderers vs screen law + part-14 pictures; eye checklist for Swaraj) — see [[feedback-review-visual-code-vs-screen-law]]. Factory: `software_factory_with_coding_agents.md` Stage 3–4 (2 December 2026). Related: [[feedback-consultant-not-assistant]], [[feedback-explain-method-and-mechanism]].
