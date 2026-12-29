---
name: project-landing-page-presentation
description: Tend's landing page - the look and wording Swaraj locked on 15 Dec 2026, where the built page and its site branch are, and that it carries no signup
type: project
applies_to:
- lead
taught_by: Swaraj Bari, 2026-12-15; updated 2026-12-27
status: active
---

Locked by Swaraj on 15 Dec 2026: the recommended look, first paragraph the same size as the rest, questions folded until clicked, and "I'm Swaraj Bari, and I'm building Tend." moved from the first paragraph to the start of "Who's building it". In place of a photo and signature, his name links to his portfolio, which will hold his LinkedIn and direct-message links. He asked for the page to be shipped to usetend.in.

Where things are:
- Words: `knowledge_base/content/landing_page.md` (git-ignored; the version before this change is `landing_page_reader_tests/page_versions/page_11_dec_before_name_moved.md`).
- Built page: `knowledge_base/content/landing_page_site/` (`build.py` makes `public/index.html` from the words; also git-ignored).
- Site: the Tend repository (`~/Projects/Tend`), folder `landing/`, branch `new-landing-page`. Cloudflare Pages project `tend-landing` deploys `main` to usetend.in and every other branch to a test address. The branch's test deployment worked.

Swaraj, 27 Dec 2026: no signup at all. The page only markets its content and says "Coming soon" as a plain label; no form, database, Google Sheet or Turnstile. The "Join early access" section is gone. The change is committed on `new-landing-page`. It goes live when he pushes that branch to `main`.

Choices made without him, told to him: footer has only Contact (the pitch deck and blog stay at their addresses but are not linked, because they describe the old product and old prices; X is left out because he said X is not for the product); `/swaraj` forwards to LinkedIn until the portfolio exists; section titles stand beside the text only from 1180px wide.

**Why:** he wants presentation made into rules that also serve the dashboard and the messages Tend sends.

**How to apply:** check whether usetend.in already shows the new page before repeating any step. Never edit `public/index.html` by hand. Still open after launch: readers' opinions on motion, and writing the presentation rules into `knowledge_base/content/` after his yes. Related: `agent_memory/notes/project_landing_page_content.md`.
