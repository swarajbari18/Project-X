---
name: feedback-visual-browser-world-feedback
description: "For screen pieces, agents must take feedback from the live page via Cursor IDE browser (navigate, snapshot, click, CDP timing, screenshot)—not code-only Visual audit; three reflection kinds"
metadata:
  type: feedback
---

On 2 December 2026, piece 8 day-line/calendar bugs were mis-translated through chat until the consultant opened Cursor’s built-in browser against `workbench-on-laptop`, clicked, and read DOM/timing. Code-only Stage 4 Visual missed “Dec 1 does nothing” (cells unpickable with zero runs) and understated feel.

**Three kinds of reflection (do not collapse them):**

1. **World feedback** — The agent acts on code and on the running page. It must read what the world returns: compiler/gate output, and for screens **browser** evidence (DOM after click, `performance.now` / resource timing for `poll_tick`, screenshots). Guessing from source alone is incomplete.
2. **Subagent reflection** — Read-only audits pressure-test code-vs-law or a draft; they do not replace opening the page unless given browser tools and a live URL.
3. **Own thinking** — The lead synthesizes world + subagent evidence into a verdict for Swaraj.

**How to use Cursor IDE browser (this environment):**

1. Ensure `npm run workbench-on-laptop` is running; note Ready URL (usually `http://localhost:8787`).
2. MCP namespace `cursor-ide-browser`: `browser_navigate` → `browser_lock` → `browser_snapshot` / `browser_take_screenshot` → `browser_click` (refs) or CDP `Runtime.evaluate` for timing/DOM probes → `browser_lock` unlock when done.
3. Do **not** use Playwright for plan-1 Accept. Do **not** use CDP `Input.*` (denied); use browser click/type tools.
4. Record in the checkpoint: URL, what you clicked, whether the day label / map changed, elapsed ms if measured, screenshot path or description.

**Try vs product (mandatory on screen Visual):** A **screen try** is a throwaway HTML/CSS/JS mock with made-up data (not product code). Part 14 names which try file (and which slice) is the reference picture. Before claiming Visual progress: open the named try in a browser tab, open the live product URL, perform the **same** interaction on both (hover-after-rest, pin, close placement, tile density, bar weight), and write **match** or **miss** with what you saw. Citing “boxes/dots exist” without naming the try row and the gap is **not** world feedback for Visual — it is inventory. Related matrix: [[feedback-review-visual-code-vs-screen-law]].

**When it fires:** Visual `/code` checkpoints and Stage 4 when the piece owns screens and laptop (or sim) is runnable. Related: [[feedback-review-visual-code-vs-screen-law]], [[feedback-no-playwright]], [[feedback-review-mechanism-vs-gate-green]].
