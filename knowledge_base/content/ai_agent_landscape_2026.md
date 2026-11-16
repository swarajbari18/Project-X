# The AI agent landscape, November 2026

The products a buyer compares this product with, and what each actually does. "This product" is the one with the placeholder name Tend: software that coordinates a business's dealings with its customers, staff and suppliers across the channels it already uses, inside limits the business sets. Gathered on 24 November 2026, for the question Swaraj asked: what does this product bring that a "concoction" of Hermes, Grok Bot, Muse and Paperclip, plus manual work, cannot?

**Labels.** **Checked:** the assistant read it at the source. **Reported:** from news coverage, vendor blogs or search results, not read at the source. **Reading:** the assistant's interpretation.

An **agent** here means an AI program that takes actions by itself (sends, saves, books) instead of only answering.

---

## 1. Personal agents: built for one person

**Hermes Agent (Nous Research).** Free, open-source software that one person runs on their own machine, with memory, self-written skills, scheduled jobs and connections to many chat apps.
- Checked, its security policy: "Hermes Agent is a single-tenant personal agent." And: "The only security boundary against an adversarial LLM is the operating system." It names wrapping the whole agent in a sandbox (an isolated environment) as "the supported posture" when the agent reads content from "the open web, inbound email, multi-user channels, untrusted MCP servers", and says running without it on such input is "outside the supported security posture".
- Checked, its GitHub pull requests (November 2026) include work toward shared use: a multi-user Discord bot with access control, one shared session per Slack channel, and a hosted path.
- Reported: "Hermes Business" and "Hermes Enterprise" launched in September 2026.
- Source: https://github.com/NousResearch/hermes-agent/blob/main/SECURITY.md

**OpenClaw.** The most widely used agent of this kind; Paperclip is built around it.
- Checked, its security policy: "OpenClaw is local-first agent infrastructure for trusted operators; it is not designed as a shared multi-tenant boundary between adversarial users on one gateway." And: "Anyone who can operate an agent can make it do anything that agent can do. Session ownership, visibility, and presence are usability features, not security boundaries."
- Checked: the policy treats "prompt-injection-only chains without a boundary bypass" as out of scope. In plain words, a message that talks the agent into doing something is not a security bug unless it gets past an approval or sandbox the builder set up.
- Checked, its public bug reports (https://github.com/openclaw/openclaw/issues): "compaction after context_window_exceeded silently kills session — all conversation memory lost" (issue 60213); "Transient DNS failure marks a WhatsApp channel terminalDisconnect, permanently disabling health-monitor auto-re[connect]" (issue 146999); "isolated cron sessions destroy shared files" (issue 40001); an onboarding issue saying users should "use a 2nd phone # for Clawd on WhatsApp" (issue 91).
- Source: https://github.com/openclaw/openclaw/blob/main/SECURITY.md

**Meta's Muse.** A personal AI agent launched on 8 September 2026 (reported). It runs on its own separate simulated computer for each user, connects to email, calendar and payments, works inside WhatsApp, and asks before sending an email or making a purchase (reported, from search results about Meta's UK launch announcement of 24 November 2026: https://about.fb.com/news/2026/11/introducing-muse-in-the-uk-a-personal-ai-agent-you-control/).

**Meta's Muse for Small Business.** Launched 29 September 2026, US and Canada only (reported). A review: it "plugs into Shopify, QuickBooks, Stripe, Slack, and your Facebook and Instagram to review books, spot what's working in your ads, and draft campaigns and email replies, with nothing sent or spent without approval." Meta's framing, as quoted: small businesses "told us they're short on hours, not ideas."
- Reading: everything waits for the owner's approval, so the owner stays the person every send passes through.
- Source: https://kompozy.io/reviews/meta-muse-for-small-business

**xAI's Grok Bot.** An agent that operates a computer for the user, in beta since August 2026, with team versions on business plans (reported; blogs only, xAI's own pages not found).
- Checked, one user on Hacker News (12 October 2026): "Tried Grok Bot for customer support, auto-trading, and research. None of it holds. The machine resets without warning about every 1-2 weeks, packages and mid-run jobs gone ... They still sell 'persistent computer.'"
- Source: https://news.ycombinator.com/item?id=50058570

---

## 2. Paperclip: a company of AI agents

Open-source software that organises AI agents (Claude Code, OpenClaw, Codex and others) like employees.
- Checked, its README: "If OpenClaw is an employee, Paperclip is the company." It gives agents an org chart, tasks with one assignee, budgets, approval stages, permissions and scheduled routines. Agents "wake for assigned work, follow-up messages, or configured schedules"; work can start "through an API or webhook"; actions can be set to "Allowed, Ask first, or Off". Its chat and email connections are marked "experimental".
- Checked, its documentation: "Agents are the AI employees that make up your Paperclip company. They're where the work actually happens." Between wake-ups an agent "holds no context in memory".
- Reading: Paperclip is built for people running AI agents on internal projects, such as building software. It is not built around a business's dealings with its customers and suppliers. Its README claims most of the differences the product vision lists for this product, so those differences cannot be sold as a list of mechanisms.
- Sources: https://github.com/paperclipai/paperclip and https://docs.paperclip.ing/guides/org/agents/

---

## 3. AI that answers a business's customers

**Meta's Business AI inside the WhatsApp Business app (India, May 2026).**
- Checked, Meta's announcement: it lets small businesses "respond to customer queries 24/7, capture leads, book appointments, and drive sales", in Indian languages, set up from the business's own information. "When there is a more complex query or a specific need that needs to be addressed, a business owner can take over the conversation from the AI agent." Payments by UPI are announced as "starting soon".
- Reading: it answers questions inside one app, and hands the hard ones back to the owner.
- Source: https://about.fb.com/news/2026/05/introducing-business-ai-on-whatsapp-for-small-businesses-in-india/

**WhatsApp reply tools in India.** Roughly ₹499 to ₹4,999 a month by the research brief's estimate (one tool was listed at ₹299 per user per month), selling "no missed sales", "replies first" and "AI drafts" (from the August 2026 research in `knowledge_base/research/RESEARCH_BRIEF.md`). Reading: they answer fast and hand problems back.

**Startups adding team permissions and shared memory to agents.** Alter (access control for agents used by several people), OzBrain (a shared knowledge store for agents and teams), Almanac ("AI that knows your company"), OneCLI (a sandboxed agent setup for teams), all launched on Hacker News, a link-sharing forum for programmers, in 2026 (checked, through Hacker News's search service). Reading: the gap "agents are built for one person" is being filled, so team sharing alone will not stay unique.

**What builders report about agents shared by several people** (reported: forum users' accounts in a Hacker News thread on Alter, October 2026, https://news.ycombinator.com/item?id=50176908; the thread was read, the incidents were not verified): a CEO's investor emails written into a shared agent's memory and then reachable by a contractor using the same agent; a summary made under the CEO's permission posted to a shared channel and emailed out by someone else; "once an agent serves more than one person the audit log stops meaning much unless the end user identity rides along on every call".

---

## 4. Rules and cases around them

- **WhatsApp's 2026 AI policy (reported, vendor summaries):** general-purpose AI assistants are banned from WhatsApp's business platform since 15 January 2026; AI that serves a business's own support and sales is allowed. Meta's own terms still need checking.
- **WhatsApp "coexistence" (reported, provider documentation):** the WhatsApp Business app on the owner's phone and an automated system can share one number; providers list India as supported. Group chats do not reach the automated side, and one provider says other devices logged into the number are logged out.
- **Air Canada (reported, news coverage, https://www.cbc.ca/amp/1.7116416):** in February 2024 a Canadian tribunal ordered Air Canada to pay a customer for wrong refund advice its website chatbot gave. The airline's argument that the bot was a separate entity failed.

---

## 5. Public tests of how agents perform

- **tau-bench (reported, from the paper's abstract and summaries; by Sierra, a customer-service AI company; paper from 2024, presented at ICLR 2025, a machine-learning conference):** agents handle simulated retail and airline support tasks. The best model tested then, OpenAI's gpt-4o, solved about 61% of the retail tasks in one try; when the same task had to succeed in all of 8 tries, fewer than 1 in 4 held up. A business needs the eighth time to work too. https://arxiv.org/abs/2406.12045
- **TheAgentCompany (reported; Carnegie Mellon University, presented at NeurIPS 2025, a machine-learning conference):** 175 office tasks inside a simulated software company; Carnegie Mellon's own write-up says most of the ten agents tested failed. https://arxiv.org/abs/2412.14161

---

## 6. What this means for the product (Reading)

- No product above holds a business problem as one record across the business's people, outside parties, apps and days, with the business's rules deciding each step.
- The personal agents are built, by their own security policies, for one trusted person, although Hermes is adding shared use.
- Paperclip organises AI workers around a company's internal tasks; its chat and email connections are experimental, and it does not model the business's customers and suppliers as people with their own rights and channels.
- Meta's Business AI and the reply tools answer, then hand the hard part back to the owner.
- These are readings of documentation and reports, not tests of the products. The landscape changes monthly.
