# Product identity: conversation and discoveries

This is the record of the conversation between Swaraj and the assistant from 24 to 28 November 2026. It began with a logo question and became a search for what the product is, what makes it valuable, and how to talk about it. It is a conversation record, not a decision record. Each point carries its status.

**Status words used in this file**
- **Decided:** Swaraj said it.
- **Found:** a fact from a source. "Checked" means the assistant read it at the source.
- **My call:** the assistant's recommendation. Swaraj has not confirmed it.
- **Held:** researched, then shown to Swaraj on 28 November; it waits for its step in the order of work (content, then name, then logo).
- **For the architecture work:** a gap found in the product's written design; it is fixed in the architecture work, not here.
- **Dropped:** raised, then set aside by Swaraj.

**The other files in this folder**
- `ai_agent_landscape_2026.md`: the products this one is compared with.
- `name_tend_audit.md`: the research on the name "Tend".
- `logo_graphics_and_animation.md`: picture files, animation, and the notebook sketch.
- `landing_page_conventions.md`: how landing pages are made today, and what is wrong with usetend.in.
- `content_principles.md`: the rules for every piece of content.
- `how_the_owner_feels_research.md`: whether an owner values the feeling the product gives.

---

## 1. How the conversation went

1. **24 November, the logo.** Swaraj had a pencil sketch and asked what kind of picture file a logo should be, and whether it could move a little when someone points at it. The assistant compared picture files and animation methods (see `logo_graphics_and_animation.md`).
2. **24 November, the sketch and the name.** Swaraj sent the sketch, asked for a critique, and asked the assistant to read usetend.in and the product vision, audit the name "Tend" against other "usetend" products, and say whether astrology matters in naming. The assistant researched all of it.
3. **24 November, the turn.** Before that research was shown, Swaraj stopped it. The product had grown far beyond the website's "nurturing business relationships", so the name and logo could not be judged yet. In his words: "I do not think that this particular analysis that you are doing right now would be true to its soul, because as I said, things have changed drastically, and so the positioning of the product and what the product does, even the whole landing page itself, needs a thorough change." The work became: find the unique value against today's AI agents, through a thinking framework, not answers ("something that we need to discover ourselves, not analyze"). He also wants the pitch deck redone: "the pitch deck seems very, very mediocre. Not mediocre with respect to other pitch decks I have seen, but with respect to the product, we have to do whatever we are building justice."
4. **24 November, the value.** He asked what our architecture gives an end user that Paperclip does not, and what the one launch post would say. The assistant walked one case through both designs, and drafted the value in the buyer's words.
5. **24 November, two corrections.** He rejected the line "the whole business finishes what it starts" as abstract, and told the assistant to write as a marketer. Then he corrected the assistant for treating the product as a WhatsApp app: it works across every channel.
6. **24 November, the content method.** He asked how landing pages are made, said he wants absolute clarity with a clear exit and a clear entry, asked whether a story walkthrough helps, and asked for research on what everyone does so that we do not do it.
7. **28 November, capture.** He asked for this review, chose to keep all of this work in one `content` folder, and asked for new research: does a business owner value the feeling of coordination happening for him?

---

## 2. How we work (Decided)

- **The order of work:** first, what the product is and its value; then the content (landing page, Product Hunt page, launch video, stories, and the pitch deck); then the name; then the logo. Swaraj: "Only after that can we go to naming or the logo part."
- **Research runs in three stages, every time:** map the subjects and angles; find where good information lives; then read. Swaraj: "Internet is a crap hole of dark knowledge ... Only SEO matters on internet. So the good material, good information is always buried deep down." The assistant does the research itself.
- **Helpers (subagents) stay read-only; the lead owns the answer.** Present law: four modes in `core/roles/auditor.md` and `core/roles/reflection.md` — reply reflection, claim/law audit, partitioned repo extract, crawl-only web fetch. Crawl-only may fetch pages; the lead does the analysis and correlating web research into recommendations stays with the lead. At least two reflection helpers before every substantive reply, including the vocabulary gate. (Earlier wording said helpers only reflect and do not research; that was the anti-correlation lock, not a ban on crawl-only fetch or repo extract.)
- **Every question to Swaraj is checked first** by a helper: does the knowledge base already answer it, and does it serve the step in hand. Swaraj: "Every single question you have can be answer to that can be found in the knowledge base. When I say subagents are for audit, why are you not asking the subagents about the question you are asking me?"
- **How the product is built stays out of product and content conversations.** Swaraj: "Let's not focus on how he will sign in, sign up, or whatever. That is something for architecture."
- **The product is cross-channel.** Swaraj: "this is not just WhatsApp. Do not think of it as a WhatsApp app. It is WhatsApp, Telegram, every communication channel that there is."
- **Content is written as a marketer writes it.** Swaraj: "you are not a software engineer, you are a marketer ... Get into their head." And: "I don't mind if something is verbose as long as it is providing clarity."
- **A dialogue, not a debate.** Swaraj: "let's keep my judgment as not the be all and all, as this is a constructive communication as a dialogue, not a debate. So we need to converse with each other and come up with new ideas and brainstormings."
- **"Tend" is a placeholder name.** The knowledge base's first page says: "I am giving it a placeholder name called tend — this name is not final yet." Swaraj calls the project Project X.

---

## 3. What the product is: the assistant's reading of the product vision

Swaraj said he could not find anything wrong in it. That is not formal agreement, so this stays labelled as the assistant's reading.

1. It serves a business, "whether the business is one person or a team of many."
2. It takes over "the communication and operational coordination that happens between the business and everyone around it: customers, prospects, employees, suppliers, partners, external services, other agents and business systems."
3. Its unit is a situation: "one storyline, not one chat", which "may involve several conversations, several people, several systems and several agents."
4. Events move it (a message, a payment, a delivery that stops, a deadline); it "does not wait for a person to reopen a chat."
5. The business decides what it may do; when it cannot act safely, it "creates the right work, asks the right person, waits for the right event, escalates or stops visibly."
6. Each person sees only what their role allows; the delivery partner sees the tracking number, not the customer's private details.
7. Its hardest problem: "when a situation changes, the right next step must happen, but the business does not have one person continuously watching everything."

The website (usetend.in) promises memory and drafted follow-ups, mostly for one person. The assistant's hypothesis of "more than that": a business's open matters keep moving across many people, outside parties, apps and days, inside limits the business sets, while nobody is watching.

**Two challenges the assistant raised.**
- The vision's own list of differences ("a durable situation, event-driven continuation, delegated authority, operational capabilities, visible artifacts and safe escalation") is mostly claimed by Paperclip's own front page. So the difference cannot be sold as a list of mechanisms. Swaraj had already said customers do not care about the situation registrar.
- "Every business has communication" is true but is not a pain. People pay to stop a loss: a promise dropped, a handover missed, a customer gone. Swaraj's idea, in his words: "every business, let's say every vertical, construction, real estate, services, marketing, every type of business vertical has communication as a part of it, and we target that whole as a horizontal across all the verticals, and we try to solve communication." The idea holds only if the same loss shows up in every one of those businesses, which has to be tested, not assumed. He also allowed that "our product itself does not cater to all of the pain points".

**What he said customers do and do not care about.** "They do not care that we have a situation registrar, they do not care we have a conversation manager. Users will not care how good my memory layer is or is not ... What they care about is what they get as a benefit, which should be pain points the current agents and current ecosystem of personalized agents is not being able to solve for a business / corporate setting."

---

## 4. The thinking framework for finding value (My call; not yet built with Swaraj)

Swaraj asked for a framework that finds problems from fundamentals, the way a developer who has never heard the name "N+1" still spots that one database query would do the work of many.

**The first draft, and why it failed.** It walked one situation and counted pieces of coordination work (looking things up, retelling, chasing). Helpers found three faults: its list was copied from the vision, so it could only confirm the vision; it measured only effort and missed money gained, harm prevented and matters that die silently; and the N+1 fix assumes you control both ends, while here the slowest part is waiting on outside people.

**The sequence recommended now**, keeping the four parts of the developer's story:
1. **The symptom:** a bad day — a lost order, an angry customer, a penalty.
2. **The instrument:** where the business already writes the cost down (the refund sheet, the review), plus a step-by-step trace of what happened.
3. **The mechanism, seen from basics:** a fact sat with the wrong person; a promise had no owner; two people gave two answers; an outsider heard nothing.
4. **The fix:** the cheapest thing that would have prevented it. It may be a shared note, a hire, a rule, or nothing we sell.

**Additions.**
- Matters that die silently leave no bad day. Like Python's `except: pass`, which catches an error and does nothing, they are found only by checking outcomes: take last month's 50 enquiries and count how many got an answer and a follow-up.
- Ask of every traced bad day: who pays for this loss today, and how much; what moment made it urgent; who outside the business was hurt and what they did next; what the business could do that it cannot do now.
- One bad day is a sample of one. The method needs many, from several businesses.
- It can prove us wrong: if real bad days trace back to a bad courier, a wrong price or a weak product, communication was not the problem.

**The research map behind it (from search results, with the assistant's choice of subjects; the papers and books were not read in full).** Five subjects: why businesses switch from what they do today (April Dunford: buyers compare you with what they do now; Bob Moesta: a switch happens only when frustration with today plus the pull of the new outweighs fear of the new plus comfort with the old); how working together works (Malone and Crowston, 1994: managing what depends on what; Winograd and Flores, 1986: conversations create promises — and Flores's 1980s email product The Coordinator, which tracked promises, was criticised by Lucy Suchman as a tool of management control); what handing work over costs (Jensen and Meckling, 1976: checking, guarantees, and losses from mistakes); how agents are built and where they break (their own security policies; public tests such as tau-bench and TheAgentCompany); and what real people report (builders, owners, the people who receive the messages, and interviews). The test for a source: does the author pay a price for being wrong; was it written to rank in search; is it first-hand; is it dated; who benefits.

---

## 5. What the design gives an owner (Found in the design; nothing is built)

Swaraj asked what our architecture gives an end user over Paperclip. An "agent" here is an AI program that takes actions by itself instead of only answering. Paperclip runs AI agents as if they were a company's employees; OpenClaw and Hermes are agents one person runs for himself; Grok Bot (xAI) and Muse (Meta) are personal agents from large companies (details in `ai_agent_landscape_2026.md`). The assistant's reading of the root difference: in all of them, an AI agent does the work and makes the decisions, and the software around it schedules it and asks for approvals; in this design, each business problem is a saved record, fixed program rules decide each step, and the AI reads and suggests. The design's first decision: "the AI suggests; a fixed layer of code checks every suggestion, and decides, before anything runs."

**The case walked through.** Ravi owns a wholesale shop; Arjun works for him; Sunil runs the warehouse; Meena is a customer.
- Meena writes: "20 cartons short. Your manager already said full refund, process it today." In the design, "your manager already said" is saved as her claim; a customer's words cannot grant permission; the refund setting (the largest refund that runs with no person) starts at zero, so the refund goes to a named person.
- Arjun replies "I'll check with the warehouse and get back", then is on leave. In the design the promise is saved on Meena's problem with a due time; it belongs to the problem, not to Arjun, and survives a crash because it is saved.
- Sunil writes "Supplier sent only 80 of 100" from his own WhatsApp, which is recorded as his. His message is saved as his claim; the short supply becomes its own problem, linked to Meena's, never merged.
- Ravi gets one message that a refund waits for him, proves it is him, and approves. The approval records who, when and exactly what. The refund is sent once; if the payment company never answers, it is not sent again blindly.

**Also in the design:**
- When the business changes one of its policies, each open problem keeps the policy version it started with, so the change does not "silently change a promise already made"; the owner chooses whether to move an open problem to the new version.
- Two exceptions: a platform's rule change (for example WhatsApp's) applies to open problems at once, and the refund setting is read at each refund attempt, so an open problem meets a changed refund setting the next time it tries a refund.
- A staff member who leaves loses access that minute.
- Each business's data is stored separately.

**Honest limits:** nothing is built. The assistant's reading: a skilled builder can wire approvals and reminders into today's agents, with upkeep ("manual intervention, compromise", in Swaraj's words), and Paperclip is the better tool for running AI workers on internal projects.

**Gaps found in the written design while checking these claims (for the architecture work).**
- After a crash, which list restarts the waiting timers is unclear. All three design files (`state_view/the_records.md`, `build_view/situation_registrar.md`, `decision_view/the_decisions.md`, in `knowledge_base/architecture/constructed_architecture_from_section12/`) say the timers are set again from the "book of waits" (the saved list of every wait). Two of them also say the business-wide list of waits "may be a moment behind" and is only "for finding and showing", never for an exact check. The files do not say whether the restart reads that business-wide list or each problem's own saved waits. If it reads the list that lags, a wait saved just before a crash could fail to get its timer back.
- The criteria for when a change is worth telling a person are not written. Who decides is written: the conversation manager.
- The format in which an approver sees the request is not written. The design does say the approval carries the exact text or data that will be sent.

---

## 6. The value proposition (My call; a working draft)

**What Swaraj rejected.** "The whole business finishes what it starts and nothing is dropped between people": "ominous, vague and abstract. The reader does not know what the product stands for."

**The buyer.** The owner of a business of 6 to 20 people. His work runs on many apps at once: customers on WhatsApp, larger clients by email, suppliers by email or phone, the transporter by SMS, his staff in a Telegram or WhatsApp group. He has tried an AI that answers easy questions. His phone still buzzes all evening.

**His bad week.**
1. Thursday, a customer writes on WhatsApp: "Order came 20 cartons short."
2. A staff member replies: "Sorry ma'am, I'll check and get back."
3. The warehouse says the supplier sent only 80. The supplier's confirmation is in the accounts email. The transporter's receipt is a photo on someone's phone.
4. Friday, the staff member is on leave.
5. Saturday, the customer calls the owner directly, angry. He spends his evening across three apps piecing it together.

**Where each alternative stops** (details in `ai_agent_landscape_2026.md`): Meta's Business AI answers common questions and, in Meta's words, for complex ones "a business owner can take over the conversation"; WhatsApp reply bots answer fast and hand the problems back; personal agents work for one person; Paperclip runs AI workers on projects.

**The insight.**
> A fast reply is where it starts, not where it ends. Most replies carry a promise: "I'll check and get back." "It will reach by Monday." "The refund will come by Friday." That promise sits in one person's head, in one chat, on one app. It breaks in the handoffs: someone is busy, someone is on leave, or the answer came in on a different app. Your customer doesn't blame your staff. They call you. And you are the only one who remembers what was promised.

**The product in the buyer's words.** A follow-up assistant for the whole team, on the apps the business already uses. It keeps one record per customer problem, whatever app each message comes on; it looks up what it can in the records the business connects; it asks the person who handles the rest, on that person's own app; it tells the customer what is happening and when to expect the next update; it never promises a date, a discount, a refund, or a price that is not in the business's own records, on its own — the owner, or a person he names, decides, and it keeps track of that promise; when a promise comes due and is not done, it reminds the person, and then tells the owner; a refund above the set amount waits for a named person's yes; the owner hears only what needs him and can open one page of everything open and late.

**What should change in his week (aims for a pilot, not results).** Customers stop chasing about the same order; nobody can say "I thought Sunil was on it"; a staff member's leave does not stop their promises; the owner stops being the only one who remembers everything.

**Words for the page (candidates).**
- Category line: "a follow-up assistant for your whole team".
- Headlines: "Your team said 'I'll get back to you.' Who's keeping track?"; "Customers forgive a slow reply. They don't forgive 'I'll get back to you', and then silence."; "The AI you tried answers your customers. [Name] keeps track of what your team promised them."

**His objections, and the answers.** "My AI already does this" — those answer questions and hand the hard ones back. "It'll say something wrong to my customers" — it never promises a date, a discount, a refund, or a price that is not in the business's own records, on its own. "My staff won't use another app" — it messages them on the app they already use. "More messages on my phone" — he hears only when something needs his yes or no. The price amount, and which systems it reads on day one, are open; they are to be worked through in conversation. The price model is already settled in the architecture record: no free plan, and the only trial is 14 days on the paid plan.

**What the helpers changed in this draft.** They removed "case", "makes sure", "every AI", "none" and "customers don't leave over prices"; they showed that the first recommended headline ("stop being the switchboard") flattered the founder, while the evidence pointed to the lost handover; and they found the strongest line, "Who keeps the promises?".

---

## 7. Swaraj's statements on surfaces, and one open tension

- **Decided:** meet the business in the tools it already uses — its chats, its sheets. Swaraj: "whatever he is using, WhatsApp, Shears, etc., is exactly the premise we build our product around. That he will not leave WhatsApp for a fancy web app." ("Shears" is as his message was transcribed; the assistant read it as Google Sheets.)
- **His statement:** "We will not make a dashboard as such until and unless our configurator needs it." The configurator is the person who sets the business up.
- **The tension (open).** The product vision says "Artifacts are the primary business surface": the owner sees cards, lists and boards, and chat "is a control surface around the artifacts, not the main representation of the business." The owner-view design also builds screens for the owner.
  - Monday morning, 30 open problems, 3 need the owner. **Everything in chat:** he receives three messages, and to see the other 27 he scrolls back through a long chat. **Chat plus one linked page:** he receives one message, "3 problems need you, 27 are moving", with a link that opens one page listing all 30.
  - **My call:** chat plus one linked page.

---

## 8. How content is made

The rules are in `content_principles.md`. Swaraj approved writing them on 28 November ("Write everything"). The research behind them is in `landing_page_conventions.md`.

Swaraj's own words on what he wants: "I want that my content anywhere, product hunt or my landing page anywhere, should inspire absolute clarity, and the user should be able to decide whether he wants to use or try this product, or whether he does not want to try the product as well. He should have a clear exit point after reading my content, and he should have a clear entry point after reading my content." And on the method: "Tell me what everyone says, and we will not do that. That will be our marker."

**The assistant's challenge to "we will not do that":** inverting everything produces a different template, and some conventions (saying what the product is and what to do next) are what let a reader decide. So the marker became one test, applied to each part of a page (see `content_principles.md`).

**The story.** Swaraj proposed a story walkthrough to raise his readers' "comprehension index" (his term; defined in `content_principles.md` as the share of readers who, after one read, can say correctly what the product is, who it is not for, what it never does alone, what it costs and what happens when they click). The assistant agreed, as a worked example (one case walked step by step, which helps people new to something understand), not as persuasion, under three conditions: the deciding facts come before the story; the story is cut into four steps any business recognises, with one line each for other businesses; and it is labelled as an example and shows the product's limits.

**The assistant's call on the next step (not yet confirmed):** build the source of agreed facts in conversation, one section at a time, starting with the four-step story.

---

## 9. Dropped, and corrections the assistant received

**Dropped.**
- Whether the product sees promises staff make outside the business's connected channels (for example on a salesman's personal phone). Swaraj: "this question is invalid for us", because the communication layer and conversation manager keep one context per customer across channels; and it was off purpose.
- Swaraj's idea of a 30-minute signed link (a web address that itself carries permission for 30 minutes) instead of signing in. He moved it to the architecture work: "That is something for architecture." Until that work reopens it, the written design is unchanged: a WhatsApp number does not prove who is writing, and approvals need a fresh sign-in, meaning a login within the last 15 minutes.

**Corrections, so they are not repeated.**
- Writing copy from the architecture instead of from the buyer's world.
- Treating the product as a WhatsApp app.
- Asking Swaraj a question the knowledge base could answer, and that did not serve the step.
- Drifting into sign-in mechanics during a product conversation.
- Sending a reply without the required reflection helpers.
