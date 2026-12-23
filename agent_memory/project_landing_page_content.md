---
name: project-landing-page-content
description: "Landing page words at knowledge_base/content/landing_page.md (version 6 plus 8 Dec country-line removal); Swaraj's audience and order-of-work decisions; choices made without him; remaining size misreading; next is the logo SVG, then the plain HTML/CSS page"
metadata:
  node_type: memory
  type: project
  originSessionId: c6ce1114-9566-4b22-ba4a-859a6109d357
  modified: 2026-12-08T07:19:00.000Z
---

The landing page words are `knowledge_base/content/landing_page.md`, based on version 6 from six simulated-reader rounds, with one later lock on 8 Dec 2026: the page does not name first launch countries.

His decisions in that conversation, in his words:
- Audience: "all trades, all countries, and almost all sizes", from one person to a corporate; not anyone's personal life.
- "It's not only for customers": anyone who deals with the business, "maybe an agent, an AI agent".
- Tend decides how to move a situation, never how to resolve it: "we never make decision on refund".
- First launch order ("the evolved markets alongside India") is **internal only**. The page must not name India, the UAE or Singapore as first countries, and must not tell readers outside that list to wait for their country. Fit is channels (and languages supported at launch), not geography.
- Channels: email, WhatsApp, Telegram, and Slack "for the employee communication"; website chat from the 12 October decision.
- Order of work: the content, then "the svg of the logo", then the rebuilt page in plain HTML and CSS without Astro, keeping the Cloudflare Turnstile check on the form.
- By approving the version-3 proposal, he left off the page: AI agents until a story in `story_registry.md` walks one through (then one question-and-answer line covers them); research requests; internal stories and unwritten proposal stories.

Choices made without him (each his to overrule), after the content-chapter closeout on 8 Dec 2026: his name in the founder line; replies to Tend's emails reach the founder; the promise if Tend closes (told in advance, time to copy records, then deletion); messages say they come from software by default; Tend does not listen to voice messages and tells the right person one arrived; the six "not decided yet" items. **Reversed the same day:** naming India, the UAE and Singapore as first countries on the page. Country on the early-access form is optional and for planning only; readiness email is gated on channels, not country. Founder "in India" stays (builder location, not eligibility).

The misreading that remains: a few readers take the page as for small businesses. One cause is the top size example, "a retailer with a thousand staff", which reads as a ceiling to companies larger than that. The recommended fix is a larger top example, tested on readers above and below a thousand staff, when the page's words are next touched.

The test record is `landing_page_reader_tests/` at the repository root: page versions, personas, answer keys and marker instructions, every round's answers, the blind sorts, and the scripts. Historical test pages still contain the old first-countries line; the live source of truth is `landing_page.md`.

**Why:** the next steps (the logo, then the page) start from these decisions; re-asking any of them wastes his time.

**How to apply:** treat the page words as agreed. Change a line only for a stated reason, and test the change on readers first. Restate these decisions whole rather than reopening them. Related: [[project-stack-typescript-decided]], [[project-value-proposition-before-naming]], [[feedback-marketer-clarity-from-buyer-words]].
