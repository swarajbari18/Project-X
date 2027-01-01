---
name: project-landing-page-presentation
description: Tend's landing page - the look and wording Swaraj locked on 15 Dec 2026, where the built page and its site branch are, how the join form works, what is still missing before it is live, and what is done by hand
metadata:
  type: project
---

Locked by Swaraj on 15 Dec 2026: the recommended look, first paragraph the same size as the rest, questions folded until clicked, and "I'm Swaraj Bari, and I'm building Tend." moved from the first paragraph to the start of "Who's building it". In place of a photo and signature, his name links to his portfolio, which will hold his LinkedIn and direct-message links. He asked for the page to be shipped to usetend.in.

Where things are:
- Words: `knowledge_base/content/landing_page.md` (git-ignored; the version before this change is `landing_page_reader_tests/page_versions/page_11_dec_before_name_moved.md`).
- Built page: `knowledge_base/content/landing_page_site/` (`build.py` makes `public/index.html` from the words; also git-ignored).
- Site: the Tend repository (`~/Projects/Tend`), folder `landing/`, branch `new-landing-page`, commit 126f014. Cloudflare Pages project `tend-landing` deploys `main` to usetend.in and every other branch to a test address. The branch's test deployment worked.

State at the end of 15 Dec 2026: not live. The D1 database `tend-early-access-list` exists and is empty. Still needed, in order: its table (`landing/early_access_list.sql`), a Turnstile key for usetend.in and www.usetend.in with its secret stored on the Pages project as `TURNSTILE_SECRET`, the new public key in `build.py` (SITEKEY), then merge the branch into `main` and try the form on the live page.

Choices made without him, told to him: footer has only Contact (the pitch deck and blog stay at their addresses but are not linked, because they describe the old product and old prices; X is left out because he said X is not for the product); `/swaraj` forwards to LinkedIn until the portfolio exists; section titles stand beside the text only from 1180px wide.

By hand until something is built: nothing sends the "one email to confirm it's you" that the page promises, and the domain is not set up to send email.

Found: the old live form sends to a Google script that answered "Access denied" to a plain request on 15 Dec 2026, while the old page says success either way. Signups may have been lost.

**Why:** he wants presentation made into rules that also serve the dashboard and the messages Tend sends.

**How to apply:** check whether usetend.in already shows the new page before repeating any step. Never edit `public/index.html` by hand. Still open after launch: readers' opinions on motion, and writing the presentation rules into `knowledge_base/content/` after his yes. Related: [[project-landing-page-content]], [[feedback-marketer-clarity-from-buyer-words]].
