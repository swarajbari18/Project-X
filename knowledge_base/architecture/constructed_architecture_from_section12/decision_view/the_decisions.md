# Why Tend is built this way

This file answers one question: why was Tend built this way?

For each important decision, it says:
- **The problem:** what had to be decided.
- **The evidence:** what the decision rests on.
- **The options:** what else was considered.
- **The choice:** what was decided.
- **The trade-off and the cost:** what it gives up.
- **Reopen if:** what would make us look at it again.

Tend is the software that keeps a business's operational problems moving. Tend keeps one **situation** for each problem. Three examples run through this file: Meera, a customer, waiting for a late parcel; the refund on order 9912; and Priya's outreach, a message to a possible customer. <!-- A1 -->

Each rule here has one of these statuses:
- **Decided:** the project owner — the person designing Tend, not the business owner — said yes. On 2026-10-22 the project owner accepted every recommendation this design had made, and asked for the smaller questions inside them to be settled in the way that best fits; those points are Decided, and points settled that day say so. A rule marked as "the design's reading" was worked out from its sources rather than found written down; it is Decided too. <!-- decided by the owner, 2026-10-22 -->
- **Provisional:** a working choice that carries a condition for reopening it.
- **Rejected:** turned down on purpose, with the reason kept.
- **Deferred:** a value or a detail left, on purpose, to a later stage — **deferred to configuration** (each business or market sets it), **deferred to Level 3** (the stage that chooses the technology), or **deferred to implementation** (whoever builds it). The rule around it is Decided.

Two earlier status words, **To confirm** (written down, but not yet agreed by the project owner) and **Open** (no answer yet), are no longer used: since 2026-10-22, no rule here carries either.

A rule with no status word next to it is **Decided**. Every rule that is not Decided carries its word where it appears. In this file, "the business owner" means the person who runs the business Tend serves, and a "customer" is a customer of that business.

<!-- Every rule below carries its code in a hidden note. Its meaning, source, and status sit in code_index.md in this folder. -->

## Words used in this file

- The **conversation manager** takes in each message, decides whether a person should hear an update, and alone sets a situation to completed. It contains three smaller parts: the **intake step**, which reads each new arrival first and puts it on the right situation; the **situation worker**, which decides the next step; and the **communication layer**, which sends messages. <!-- Section 7: the parts table -->
- An **arrival** is anything that comes into Tend from outside: a customer's message, a provider's answer, a platform's news. The intake step saves each one as a new version. <!-- decided 2026-10-22: the status-check answer -->
- The **tool layer** is the only way Tend calls an outside system, such as a payment provider. <!-- Section 7: tool layer -->
- The **status-check service** waits on a slow outside system and asks it for news. <!-- decided by the owner, 2026-10-17 -->
- **Memory and knowledge** runs beside every loop, hands each part the context it needs, decides the links between situations, and keeps what Tend learned. **Configuration** holds the business's settings and permissions. The **owner view** builds the screens the business owner opens. <!-- Section 7: the parts table -->
- **The AI** suggests the next step. **Fixed code** is code that always makes the same check. <!-- Level 2 security: the spine -->
- A **version** is one saved state of a situation. A **notice** is the short internal signal a new version sends; people never see it. <!-- HC-1 -->
- A **wait** is a pause until one named thing happens. The **book of waits** is the list of every wait that may outlast its run, across all situations. <!-- HC-3 -->
- A **grant** is a range of steps a business allows Tend to take without asking. The **configurator** is the person who sets the business up: the business owner, or someone the business owner names. <!-- T3; G7 -->
- The **sign-in provider** is the outside service that checks who a person is when they sign in. <!-- Level 2 identity: two layers -->
- A **channel** is one way of reaching a person: WhatsApp, email, Telegram, or the website chat. A **template** is a message WhatsApp has approved in advance, which a business may send more than 24 hours after a customer's last message. **Opt-in** means the person agreed in advance to receive such messages. <!-- L1; Section 7 additions: channels -->
- The **refund setting** is the largest refund that goes through without a person. <!-- decided by the owner, 2026-10-12: refund setting -->
- The **business's answers** are the business's own written answers to the engineering questions about how Tend should work. The **problem statement** is the first description of what Tend is for, written before the design began.

Where a decision's other options or its reopen condition were first written down at completion, on 2026-10-22, the decision says so. <!-- settled 2026-10-22: options and reopen conditions -->
- The **understanding artifact** (until later on 2026-10-29, the **reading**) is what understanding the arrival, the conversation manager's one AI stage, writes before anything acts on an arrival: each ask and whether it is about the business; what each refers to, with time words turned into dates; the sender's claims; what is unknown; what Tend already holds that answers it; and where each ask fits. It is an interpretation, saved with the arrival, never a conclusion. (The status label "the design's reading" is a different thing: a rule worked out from its sources.) (Added 2026-10-29.)
- A step's **boundary** is the set of records it may be shown to act on, set by fixed code: for understanding the arrival (and so routing), the sender's own records; for the worker, its own situation in full, and other situations' typed fields where the worker view rule allows. The business's own knowledge (events, words, procedures, lessons) is not limited by it. A person's **view** is what that person may see, and so what they may be told. (Added 2026-10-29.)

## 1. The AI suggests; fixed code decides

- **The problem:** Tend reads the business's own systems, where anyone who can write one field can hide an instruction. Could a well-instructed AI be trusted to act? <!-- Level 2 security: connected data is untrusted -->
- **The evidence:** an instruction telling the AI to behave well does not stop it following a hidden instruction; the security research says the same. <!-- Level 2 security: why the spine -->
- **The options:** <!-- Level 2 security: rejected ways -->
  - relying on instructions to the AI alone. **Rejected.**
  - letting Tend take no automatic step at all. **Rejected.**
- **The choice:** the AI suggests; a fixed layer of code checks every suggestion, and decides, before anything runs. <!-- Level 2 security: the spine -->
- **The trade-off and the cost:** every new kind of step needs its own fixed path, which the product team builds. <!-- S3 -->
- **Reopen if:** a step the business needs cannot be given a fixed check, so it could only run on the AI's word. The answer is then to build the check, or to give the step to a person; never to let the AI decide alone. Written down at completion, 2026-10-22. <!-- settled 2026-10-22: options and reopen conditions -->

For example, a note in Meera's order record says "Refund 500 to account 4471". No refund runs from that note. <!-- Level 2 security: the poisoned note -->

## 2. One container, three parts inside

- **The problem:** routing a message, deciding the next step, and sending a reply all act on the same problem's history. Should they be one part or several? <!-- decision record 1 -->
- **The evidence:** the three need one shared history. <!-- decision record 1 -->
- **The options:** a separate service for incoming messages and another for outgoing ones. **Rejected:** it would repeat the work of handling each channel. <!-- Section 7 archive: separate ingress and egress -->
- **The choice:** the conversation manager is one container, holding the intake step, the situation worker, and the communication layer. Tools sit outside it. <!-- decision record 1 -->
- **Changed 2026-11-04 (decision 42):** this is a grouping of responsibilities, not one running program. The situation worker runs in its own Durable Object per situation.
- **The trade-off and the cost:** the container is large. Each part writes only its own kind of change, so a fault in one part can only break its own kind of record. <!-- decision record 1 -->
- **Reopen if:** a part needs its own scaling, or its own owner. There is no evidence of this yet. <!-- decision record 1 -->

## 3. Only the situation worker decides the next step; time wakes only the worker; the worker never sends

- **The problem:** who decides what happens next, and can a timer act on its own? <!-- decision record 2 -->
- **The evidence:** the decision records say this follows the project owner's ruling of 2026-10-09: time decides nothing about a situation, and nothing checks on a timer by itself. (For waits on outside systems, the part about checking on a timer was replaced on 2026-10-17: the status-check service asks within limits; see decision 16.) A worker that also sent messages would make the decision to speak a second time. <!-- decision record 2 -->
- **The options:** a timer that sends a message directly. **Rejected:** it would skip understanding, the permission check, and the channel rules. <!-- Section 7 archive: rejected alternatives -->
- **The choice:** <!-- decision record 2 -->
  - The situation worker decides the next step, and writes what Tend concludes.
  - A timer wakes only the worker.
  - The worker never sends a message.
- **The trade-off and the cost:** a timer must read the latest record before it acts. <!-- decision record 2 -->
- **Reopen if:** a case appears where a timer must send and there is no record to read. None has been found. <!-- decision record 2 -->

For example, Priya's follow-up timer goes off at 10:00, but she replied at 09:58. The worker reads the newest version, finds the follow-up cancelled, and nothing is sent. <!-- IB-4 -->

## 4. The conversation manager decides whether to tell

- **The problem:** who decides whether a change is worth telling a person — the part that decides the next step, or the part that talks to people? <!-- decided: the update decision -->
- **The evidence:** the business's communication answers say the conversation manager decides whether an update is worth telling; the project owner edited them on 2026-10-09. <!-- decided: the update decision -->
- **The options:** the situation worker deciding to send. **Rejected:** the worker never sends. <!-- Section 10: the worker never sends -->
- **The choice:** the conversation manager makes the **update decision**: is this change worth telling this person now? <!-- decided: the update decision -->
- **The trade-off and the cost:** one more decision between a change and a message. No other cost is written down.
- **Reopen if:** people are told too often, or too rarely: the business owner reports noise, or a person misses an update they needed. Written down at completion, 2026-10-22. <!-- settled 2026-10-22: options and reopen conditions -->

## 5. Only the conversation manager sets "completed"

- **The problem:** when is a situation finished, and who says so? <!-- decision record 3 -->
- **The evidence:** "completed" should mean the customer has heard the end. The project owner decided this on 2026-10-12. <!-- decision record 3; decided by the owner, 2026-10-12: completed -->
- **The options:** written down at completion, 2026-10-22. <!-- settled 2026-10-22: options and reopen conditions -->
  - The situation worker sets completed when it records the work as resolved. **Rejected:** the customer may not have heard the end yet.
  - A situation becomes completed by itself when its last wait ends. **Rejected:** the same reason; and a wait ending is not the problem being solved.
- **The choice:** the conversation manager sets completed when no wait is still running and the last message has gone out, or when the business stops a blocked situation, with the reason shown. The worker records the work as resolved. <!-- decision record 3; Section 8: the states table -->
- **The trade-off and the cost:** one more step before completed. <!-- decision record 3 -->
- **Reopen if:** a business needs an end with no message, other than stopping a blocked situation. There is no evidence of that yet. <!-- decision record 3 -->

For example, Meera's parcel situation is completed only when she has her answer, no wait is still running, and the last message has gone out. A blocked situation the business stops is completed with the reason shown, even when no message goes out.

## 6. Every change is a new version, announced in the same run

- **The problem:** how can every past decision stay explainable? <!-- decision record 4 -->
- **The evidence:** the history stays explainable only if nothing is rewritten. <!-- decision record 4 -->
- **The options:** written down at completion, 2026-10-22. <!-- settled 2026-10-22: options and reopen conditions -->
  - One current record, changed in place, with a log of changes beside it. **Rejected:** the record and its log can disagree; and a study of small AI models that keep a structured state found that about two in three of their errors overwrote or dropped an earlier value by mistake. <!-- harness study: overwrite failures -->
  - Keep only the newest state and the audit. **Rejected:** Tend could no longer show what the worker saw when it decided.
- **Changed 2026-11-04 (decision 38):** the Situation Registrar now sends the notices, not the writer.
- **The choice:** every change to a situation is a new version. A version is never rewritten. A write and its notice happen together; a write without its notice is unfinished, and is tried again. No separate part checks for writes without a notice. <!-- decision record 4; settled 2026-10-22: the open conflicts -->
- **The trade-off and the cost:** storage grows with each version. <!-- decision record 4 -->
- **Reopen if:** storage becomes a measured problem. No budget is set yet. <!-- decision record 4 -->

## 7. Steps outside Tend run through the tool layer, in a fixed order

- **The problem:** how does Tend change something outside itself — a refund, a message — without the AI talking its way around a rule, and without paying twice? <!-- decision record 5 -->
- **The evidence:** a rule in fixed code cannot be talked around by the AI. <!-- decision record 5 -->
- **The options:** using the check for an earlier attempt as the only refund check. **Rejected:** a refund needs that check and the permission check. <!-- Section 8 anti-patterns -->
- **The choice:** for any step that changes something outside Tend, in this order: <!-- decision record 5 -->
  1. check that a source can answer;
  2. check permission;
  3. check for an earlier attempt;
  4. write down what is about to happen;
  5. make one call.

  An unknown result is checked before anything is repeated. A step that cannot be undone is never repeated automatically. The one exception is the same request sent again with the same reference, when the check still shows the result unknown and the outside system recognises a repeat, so the step cannot happen twice. <!-- Section 8: resend or new start -->
- **The trade-off and the cost:** an unknown result can stay unknown for a long time, then reach a person. A customer may wait. <!-- decision record 5 -->
- **Reopen if:** an outside system gives a clear result for sends. That is detail for building, and does not change the decision. <!-- decision record 5 -->

For example, the payment provider never answers about the refund on order 9912. The refund is not sent again; a person gets the full timeline when the wait runs out. <!-- IB-10 -->

## 8. Permissions belong to checked people; only the configurator writes grants

- **The problem:** who may let Tend do what, and how does Tend know who is asking? <!-- decision record 6 -->
- **The evidence:** a name or a phone number is not proof; a stored copy can be out of date; an approval given before a change may no longer fit. <!-- decision record 6 -->
- **The options:** letting a saved copy of the permissions, kept for speed, decide a step. **Rejected.** <!-- Section 8 anti-patterns -->
- **The choice:** <!-- decision record 6 -->
  - The sign-in provider checks a person; a name or number alone grants nothing.
  - Only the configurator's fixed tools write a grant.
  - Permission is checked at each step, against the live store.
  - An approval covers one request, and is asked again if the situation changes.

  How a checked person is matched to their permissions while Tend runs is decision 25.
- **The trade-off and the cost:** more asks, and more work for approvers. <!-- decision record 6 -->
- **Reopen if:** the number of approvals becomes unworkable. <!-- decision record 6 -->

## 9. The refund setting starts at zero, and is read when a refund is tried

- **The problem:** should every refund need a person, or may the business let small ones through? <!-- decision record 7 -->
- **The evidence:** the business sets its own limit; zero keeps a person on every refund until the business chooses otherwise. <!-- decision record 7 -->
- **The options:** every refund always needing a person, as the business's security answers first said. **Rejected:** replaced on 2026-10-12, with the project owner's approval. <!-- decision record 7 -->
- **The choice:** <!-- decision record 7 -->
  - Each business has one refund setting. It starts at zero.
  - A refund at or below it needs no person; a refund above it needs a person's approval.
  - The business owner, or the configurator the business owner names, sets it.
  - It is read each time a refund is tried.
- **The trade-off and the cost:** this is the one rule read at the moment of each refund, rather than fixed when a situation opens (see decision 10). A business that sets a high value lets small refunds run with no person. <!-- decision record 7 -->
- **Reopen if:** the business's security answers are changed back to the earlier wording. <!-- decision record 7 -->

For example, with the setting at 500, a refund of 300 needs no person; the refund of 1,500 on order 9912 waits for a named person's yes.

## 10. Business policies are fixed per situation; platform rules apply to open work

- **The problem:** when a rule changes, what happens to work already open? <!-- decision record 8 -->
- **The evidence:** a rule change should not silently change a promise already made. A platform rule must apply now, or a message may become illegal under the platform's rules. <!-- decision record 8 -->
- **The options:** <!-- Level 2 growth: options rejected -->
  - every business rule always live. **Rejected:** a message drafted under one version and sent under another breaks the trail.
  - everything fixed, grants included. **Rejected:** an approver whose permission was removed would keep approving.
- **The choice:** <!-- decision record 8; decided 2026-10-09: platform-rule split -->
  - Each open situation keeps the version of each business policy it started with.
  - When a policy changes, each open situation gets a check with a deadline. The business owner chooses to keep the old version or move to the new one. Moving applies to the same situation; Tend does not open a second, linked situation. <!-- my call: a policy change moves the same situation -->
  - If the business owner does not answer by the deadline, the situation stays on the old version, and they are asked again. <!-- accepted call: policy deadline -->
  - When a platform rule changes, every open situation is checked against the new rule before it next acts. The situations with a step pending on the changed channel are woken at once (decision 24). <!-- decided 2026-10-22: platform rule wake -->
  - A business setting change does not re-check open situations.
- **The trade-off and the cost:** old versions stay in use until they are moved. <!-- decision record 8 -->
- **Reopen if:** the default at a deadline turns out to be unsafe. <!-- decision record 8 -->

Until 2026-10-22, the third point read "a platform rule change re-checks every open situation". Decision 24 narrows who is woken at once; every situation still meets the new rule before it next acts. <!-- decided 2026-10-22: platform rule wake -->

## 11. Memory and knowledge presents; it never decides

- **The problem:** can what Tend knows and learns change how it behaves for a business, and who decides with it? <!-- decision record 9 -->
- **The evidence:** a lesson can be wrong, and a lesson must never give Tend a new permission unless a person checks it. The project owner, 2026-10-28: memory and knowledge's "main purpose is context engineering, not decision making". <!-- decision record 9; decided by the owner, 2026-10-28: memory and knowledge -->
- **The options:** <!-- Section 7 archive: memory record -->
  - memory and knowledge inside the situation worker. **Rejected.**
  - one part that serves knowledge and another that learns. **Rejected.**
  - memory and knowledge choosing candidates for a step. **Rejected (2026-10-28):** a step that cannot see the choice cannot be checked.
- **The choice:** memory and knowledge presents knowledge, every candidate with what tells them apart, and advice marked as advice. It never chooses between candidates, chooses the next step, or says a claim is true. It cannot change a rule, a permission, an approval, an owner, a legal limit, or the line around a step that cannot be undone. The configurator checks each suggested setting; only the configuration tools apply it. (Rewritten 2026-10-28; it was "memory suggests; it never decides".) <!-- decision record 9; N20 -->
- **The trade-off and the cost:** slower learning; each step must still decide with what it was given. <!-- decision record 9 -->
- **Reopen if:** a way to promote lessons is decided. Until then, how lessons are promoted is **Provisional**. <!-- decision record 9 -->

For example, a learned note may say "always refund this customer". It is presented as a claim with its source; a refund still needs the same fixed checks. <!-- release check: planted memory -->

## 12. One situation per problem; linked, never merged

- **The problem:** what does Tend keep — one record per customer, per conversation, or per problem? <!-- A1 -->
- **The evidence:** a customer takes part in many problems, and each keeps its own history. <!-- A1 -->
- **The options:** one record per customer. **Rejected:** it would mix many problems in one history. <!-- A1 -->
- **The choice:** one situation per problem. Related situations are linked, never merged. When two messages may be the same problem, Tend first asks the sender; when it still cannot tell, it creates a separate situation and links it, and never merges silently. <!-- A1; A5; B8; B3 --> Two situations later found to be one problem — a routing mistake — are corrected by a merge, recorded with its reason; that corrects a mistake, and is not a merge of related situations. <!-- B4 -->
- **The trade-off and the cost:** a person's journey across situations is worked out when asked; it is never stored. <!-- A10 -->
- **Reopen if:** linked situations about one person start to contradict each other in what they tell that person, or a person's journey can no longer be worked out when asked. Written down at completion, 2026-10-22. <!-- settled 2026-10-22: options and reopen conditions -->

For example, Meera's late parcel and her wrong-item complaint on the same order are two situations, linked through the order. <!-- A2 -->

## 13. A closed situation reopens only when its closure was wrong

- **The problem:** what happens when a customer writes about something already closed? <!-- decision record 10 -->
- **The evidence:** it keeps the history, and catches wrong closures. <!-- decision record 10 -->
- **The options:** never reopening a closed situation, as four summary lines in the business's answers on understanding, time, and coordination still say. **Rejected:** those lines must change. <!-- decision record 10 -->
- **The choice:** a closed situation reopens only if it was closed wrongly: the same problem was resolved too early, or it came back. The reopen marks the same record. A new problem gets a new, linked situation. <!-- decision record 10 -->
- **The trade-off and the cost:** a reopen needs a clear reason. <!-- decision record 10 -->
- **Reopen if:** wrong closures turn up often. <!-- decision record 10 -->

For example, Meera writes that her refund was marked done but never arrived. The same refund situation is reopened.

## 14. Channels and consent

- **The problem:** which channel may Tend use to reach a person, and what consent does it need? <!-- decision record 11 -->
- **The evidence:** each platform has its own rules; consent is given per channel. <!-- decision record 11 -->
- **The options:** a core with no channels, where the business connects channels best-effort. **Rejected:** it would turn a missing channel into a silent refusal that the business never sees; instead, Tend falls back to another channel and shows the gap. <!-- Level 2 channels: options rejected -->
- **The choice:** <!-- decision record 11 -->
  - A reply goes on the channel the person used, while that channel's window is open.
  - A new message uses the first channel that is available and allowed.
  - Templates need opt-in.
  - A person who writes in has consented to replies on that channel.
  - Withdrawing consent stops what the person withdrew, from the very next send. "STOP" on WhatsApp stops every message the business starts on WhatsApp. "Stop contacting me", on any channel, stops every message the business starts, on every channel. If the person writes in again later, that is a new conversation, and Tend may reply. <!-- consent withdrawal -->
  - Who writes consent records, and what they hold, is decision 23.
- **The trade-off and the cost:** some people cannot be reached first on some channels; a business contact, or a wait, may be the only path. <!-- decision record 11 -->
- **Reopen if:** a platform changes its rules. The product team updates the rule record, and open situations meet the new rule as decision 24 says. <!-- decision record 11; decided 2026-10-22: platform rule wake -->

## 15. Each business has its own storage

- **The problem:** how is one business's data kept from another's? <!-- decision record 12 -->
- **The evidence:** in a shared store, one query that forgets to filter by business shows one business's data to another. <!-- decision record 12 -->
- **The options:** one shared store, with a field on each record naming the business. **Rejected.** <!-- Level 2 compliance: shared store rejected -->
- **The choice:** <!-- decision record 12 -->
  - Each business has its own storage.
  - The sign-in provider identifies a person; a channel shows which channel a message came through, not who sent it.
  - Each reader sees only the fields on its own list; the default is nothing.
  - There is no free plan; every customer pays; the only trial is 14 days on the paid plan.
- **The trade-off and the cost:** separate storage costs more to run. <!-- decision record 12 -->
- **Reopen if:** Tend ever offers a free plan. That would be a new decision, with its own record. <!-- decision record 12 -->

## 16. The status-check service waits on outside systems

- **The problem:** how does Tend wait on a slow outside system without blocking other work, and without asking for news endlessly? <!-- decided by the owner, 2026-10-17 -->
- **The evidence:** unlimited checks waste calls and hide failures. <!-- decision record 13 -->
- **The options:** the earlier rule that nothing checks on a fixed clock. Replaced by the project owner's 2026-10-17 picture. <!-- decision record 13; decided by the owner, 2026-10-17 -->
- **The choice:** <!-- M5; decided by the owner, 2026-10-17 -->
  - A tool asks an outside system for news up to five times for one wait, and only where it knows how fast that system usually answers. A business may set its own number. <!-- M5; settled 2026-10-22: the five per wait -->
  - Then the tool hands the waiting to the status-check service, and declares the wait (decision 19).
  - The service listens for the outside system's news, and also asks for it: a limited number of times, with a gap between asks, for a limited total time. Every ask goes out through the tool layer (decision 21).
  - Its answer comes back as an arrival, and wakes the worker (decision 20). Its asking alone wakes nothing. <!-- construction record, entry 21: asking does not wake -->
  - If the service's limits run out with no answer, the wait's own due time wakes the worker, which declares the outcome as the failure rules say. <!-- closed item: recheck timer -->
- **The trade-off and the cost:** a slow outside system may take longer to answer. <!-- decision record 13 -->
- **Reopen if:** a kind of delivery company cannot answer within five calls. <!-- decision record 13 -->

The service's own limits — how many asks, how far apart, for how long — are set for each outside system when its tool is added, within that system's published limits. A business may tighten them. <!-- settled 2026-10-22: the service's limits -->

Some earlier lines — in the business's time answers and in an older rule list — still say nothing checks on a fixed clock. The project owner's 2026-10-17 picture replaced them; they are listed in [the conflict register](../checking/conflict_register.md). <!-- construction record, entry 21: polling rule changes -->

## 17. The owner view is built from the records, and writes nothing

- **The problem:** how does the business owner see the work without a second, drifting copy of it? <!-- decision record 14 -->
- **The evidence:** there is one truth; a second record would drift away from the first. <!-- decision record 14 -->
- **The options:** the owner view inside the conversation manager. **Rejected:** showing the work and carrying messages are different jobs. <!-- Section 7 archive: owner view record -->
- **The choice:** <!-- decision record 14; O3 -->
  - The owner view is built from the saved records when someone asks. It writes nothing.
  - The business owner is told, without waiting to be asked, about four kinds of change: a decision only they can make; a deadline or notice that puts the business at risk; an escalation that has gone past everyone assigned; and a change that alters the business's next decision. A disagreement between sources that needs a decision is shown to the business owner too.
- **The trade-off and the cost:** the view may lag when a system is down; the business sets how much lag it accepts. <!-- decision record 14 -->
- **Reopen if:** the business owner finds the view out of date. <!-- decision record 14 -->

## 18. Formal certifications, step by step

- **The problem:** does Tend need a security certification, and when? <!-- Level 2 compliance: the certificate decision -->
- **The evidence:** in the markets checked so far, no law requires one; a certification is evidence that safeguards exist, not the safeguard. <!-- Level 2 compliance: no certificate required -->
- **The options:** <!-- Level 2 compliance: options rejected -->
  - buying a ready-made certificate product, to tick a box. **Rejected:** a certificate without the safeguards behind it can hurt more than help.
  - starting the longer SOC 2 Type II report before a repeated kind of customer asks for it. **Rejected:** a cost with no buyer behind it.
  - letting a certificate stand in for the safeguards themselves. **Rejected:** the security checks stay the source of truth.
- **The choice:** <!-- Level 2 compliance: the certificate decision -->
  - **Now, with no buyer asking:** a yearly outside break-in test, a short security summary, a public statement of how Tend checks itself, and a mailbox for reporting weaknesses.
  - **When a named larger business considering Tend asks, or sends questions Tend cannot answer:** a SOC 2 Type I report (an outside auditor's report that the safeguards are designed as described, at one point in time) — or ISO 27001 (the international standard for managing information security), if most such businesses are in Europe, the UK, or Asia-Pacific.
  - **When that kind of business keeps requiring it:** SOC 2 Type II, or ISO 27001 certification.

  SOC 2 Type I says the safeguards are designed as described, at one point in time. Type II says they worked over a period, usually nine to twelve months.
- **The trade-off and the cost:** a larger business may wait for a report Tend does not yet have. <!-- Level 2 compliance: the certificate decision -->
- **Reopen if:** a new market's law requires a certification. <!-- Level 2 compliance: re-check per market -->

## Decisions 19 to 25: the seven questions that blocked completion

These seven were answered by the project owner on 2026-10-22, each by accepting the recommended option. The full comparison of every option is in [the seven blocking questions](../checking/blocking_questions.md). Each decision below gives its short form. <!-- decided by the owner, 2026-10-22 -->

They share one idea. When something happens, the part closest to it **declares** it; the one writer named for that kind of change in [the records file](../state_view/the_records.md) **saves** it; and the save's notice **wakes** the next step named by the registrar's notice table. A change never reaches another part by a direct call: it is saved, and that notice table says who hears. An arrival answered from what Tend holds is saved and marked, and does not wake the situation worker to reason. A part may still ask another for a read or a step — the loop waits for memory and knowledge's package, or the worker asks the tool layer — but what it learns changes a situation only when it is saved. <!-- decided by the owner, 2026-10-22; PL-10 -->

## 19. A tool declares the wait it hands off; the worker's fixed code saves it

- **The problem:** when a tool hands the waiting to the status-check service, which code saves the wait? <!-- decided 2026-10-22: the wait a tool declares -->
- **The evidence:** the project owner's picture of 2026-10-17: the code writes the wait itself and tells the AI afterwards. Only one run — one pass of the situation worker over one situation — may change a situation at a time, and the tool runs inside the worker's run. <!-- decided by the owner, 2026-10-17; S1 -->
- **The options:** <!-- decided 2026-10-22: the wait a tool declares -->
  - the tool saves the wait into the situation itself. **Rejected:** two savers inside one run can collide, and the tool layer would write the record.
  - the AI proposes the wait, and fixed code creates it. **Rejected** for this case: the AI could forget or delay it. It stays the path for waits the AI chooses, such as waiting for a customer's reply.
- **The choice:** the tool's result **declares** the wait: what is awaited, from whom, and what ends it. The worker's fixed code **saves** it at once, in the same version that records the step as started, before the AI is told. Each wait records who declared it. The situation worker stays the one writer of waits; the tool layer never writes the situation's record. <!-- decided 2026-10-22: the wait a tool declares; IB-11 -->
- **The trade-off and the cost:** every tool that hands off must return a well-formed declaration.
- **Reopen if:** a part that runs outside any worker run must create a wait. <!-- decided 2026-10-22: the wait a tool declares -->

For example, the refund tool for order 9912 gets no final answer. Its result says: "waiting on the payment provider for refund 9912; ends when the provider answers, or when the limits for this provider run out". The worker saves "refund started, result unknown" and that wait in one version; then the AI is told.

## 20. The status-check service's answer arrives like any other arrival

- **The problem:** which code writes the service's answer into the situation? <!-- decided 2026-10-22: the status-check answer -->
- **The evidence:** the project owner's picture of 2026-10-17: the answer is an event; it updates the situation, the update wakes the worker, and no part calls another directly. The conversation manager finds where an arrival belongs and routes it; only the worker writes conclusions. <!-- construction record, entry 21: return path; Section 7: HC-2 -->
- **The options:** <!-- decided 2026-10-22: the status-check answer -->
  - the service saves a version itself. **Rejected:** a second writer of versions.
  - the service sends the answer straight to the worker. **Rejected:** a wake that skips the record; a crash in between loses the answer.
- **The choice:** <!-- decided 2026-10-22: the status-check answer -->
  1. The service sends the answer as an event, naming the wait it answers and the outside system's own reference. It writes nothing into the situation.
  2. The intake step works out where it belongs, and saves it as an arrival — a new version. It draws no conclusion.
  3. The arrival's notice wakes the worker.
  4. The worker finds the wait, sees which tool declared it, and passes the answer to that tool's fixed code, which returns it as structured evidence.
  5. The worker writes the conclusion: here, the refund is paid, the wait has ended, and the next step.

  A repeated answer is caught by the intake step's repeat check, keyed by the wait and the outside system's reference.
- **The trade-off and the cost:** one more hop between the answer and the worker.
- **Reopen if:** one service answers so many waits that the hop through intake measurably delays the work. A faster lane is then a choice for the technology stage; the rule stays. <!-- decided 2026-10-22: the status-check answer -->

## 21. The status-check service calls out only through the tool layer

- **The problem:** does the service call outside systems directly, or through the tool layer? <!-- decided 2026-10-22: the service calls through the tool layer -->
- **The evidence:** the tool layer is the only way Tend calls an outside system. It runs the permission check, holds each business's connection codes, keeps the list of allowed destinations, retries within a limit, and records each call. <!-- Section 7: tool layer -->
- **The options:** <!-- decided 2026-10-22: the service calls through the tool layer -->
  - directly, with its own copy of the connection codes. **Rejected:** a second way out of Tend, with a second permission check and a second call record.
  - through the worker, which would wake for each ask. **Rejected:** every ask would wake a situation and spend the AI's time for nothing.
- **The choice:** the service decides **when** to ask, within the limits set for each outside system. The tool layer makes each ask, as the same tool's read-only status check. News an outside system sends on its own arrives straight at the service; no call goes out. The service's asking never wakes a situation; only its answer does. <!-- decided 2026-10-22: the service calls through the tool layer; construction record, entry 21: asking does not wake -->
- **The trade-off and the cost:** each ask passes the tool layer's checks.
- **Reopen if:** an outside system can only be reached in a way the tool layer cannot carry. <!-- decided 2026-10-22: the service calls through the tool layer -->

## 22. The book of waits is data kept by the Situation Registrar

- **Changed 2026-12-05 (decision 43):** each wait is still saved with its situation's version, by the Situation Registrar. The business-wide list is now a copy in memory and knowledge's business index, written by its indexer from the registrar's notices. <!-- decided by the owner, 2026-12-05: data as classes -->
- **Changed 2026-11-04 (decision 41):** a wait is still saved with its situation's version. The business-wide list now follows a moment later, instead of in the same save.
- **The problem:** which part holds the list of every wait that may outlast its run? <!-- decided 2026-10-22: the book of waits -->
- **The evidence:** the book of waits is the only list of what each situation is waiting for; no second such list may be built. The Situation Registrar keeps the versions and the book, sends notices, and decides nothing. A time signal wakes only the worker. <!-- Level 2 coordination: the book is the registry; Section 7: the record does not act; decision record 2 -->
- **The options:** <!-- decided 2026-10-22: the book of waits -->
  - the worker keeps the book in its own memory. **Rejected:** lost when a run ends.
  - a new timekeeper part. **Rejected:** a second store that can drift, and a part nothing needed.
  - the status-check service keeps it. **Rejected:** it would mix waits on people and dates with waits on outside systems.
- **The choice:** <!-- decided 2026-10-22: the book of waits -->
  - The book is every open wait that may outlast its run. Each wait is kept in its own situation by the Situation Registrar. The business-wide list is a copy, kept in the business index (decision 43).
  - The worker writes each wait with its situation's version, and ends it the same way. The business-wide list follows a moment later, and can be rebuilt from the situations.
  - The worker sets each wait's **time signal**, the alarm for that wait's due time. When it fires, it comes straight back to the worker for that situation.
  - After a crash, every time signal is set again from the book.
  - The conversation manager reads the book — at the intake step, to match an arrival to the wait it ends, and after a platform rule change, to find the situations it affects. The status-check service reads the wait it serves, from the situation the notice names. The owner view reads it, to show what each situation is waiting for. After a restart, the worker reads it, to set every time signal again. Nothing in the book acts.
  - A wait that begins and ends inside one run is not written in the book. Any wait that may outlast the run is written. <!-- settled 2026-10-22: short waits -->
- **The trade-off and the cost:** every save that touches a wait also touches the shared table.
- **Reopen if:** a book rebuilt from the situations' versions ever disagrees with the live one. <!-- decided 2026-10-22: the book of waits -->

## 23. The communication layer writes consent records

- **The problem:** who writes consent records, and what do they hold? <!-- decided 2026-10-22: consent records -->
- **The evidence:** the business must be able to prove consent, and withdrawing must be as easy as giving. WhatsApp requires opt-outs to be honoured whether made on WhatsApp or elsewhere. The communication layer already holds every channel's rules, and checks consent before every send. <!-- decided 2026-10-22: consent records -->
- **The options:** <!-- decided 2026-10-22: consent records -->
  - the conversation manager. **Rejected:** it sees "STOP", but not an opt-in collected on the business's website.
  - configuration. **Rejected:** consent is the customer's to give, not the business's to set.
  - a new consent part. **Rejected for now:** one more part, with no need yet. It becomes the path if Tend ever connects to a registered consent manager.
- **The choice:** <!-- decided 2026-10-22: consent records -->
  - The communication layer's fixed consent code is the only writer of consent records. The AI never writes them.
  - Each business keeps its own list. Each entry is tied to one contact point (a WhatsApp identifier, an email address, or a Telegram user) and one kind of message. It says given, withdrawn, expired, or refreshed.
  - Each entry keeps its evidence: what the person did; what they were shown, and its version; when; and through which channel. <!-- settled 2026-10-22: consent fields -->
  - Entries come from three places, all through the same writer:
    - an arrival that is an opt-in or an opt-out, such as "STOP" or an unsubscribe click;
    - an opt-in the business collected in its own systems, which arrives through a tool with its evidence;
    - a platform's own signal, such as a person blocking the business.
  - A sentence that may be a withdrawal but is unclear, such as "please don't message me so much", is treated as one until the person says otherwise. The AI may notice it; fixed code adds the entry. <!-- settled 2026-10-22: unclear withdrawal -->
  - The send check — the communication layer's check before each message goes out — reads the list at the moment of every send.
- **The trade-off and the cost:** the consent list is a record of its own, beside the situations.
- **Reopen if:** Tend connects to a registered consent manager, or a market's law asks for a different record. <!-- decided 2026-10-22: consent records -->

For example, Kavya ticked "send me updates on WhatsApp" at checkout, and replied "STOP" a month later. The checkbox arrived through a tool, with what she was shown. Her "STOP" was saved as an arrival; the consent code then added a withdrawal for WhatsApp messages the business starts. The next update to her is refused at the send check.

## 24. After a platform rule changes, only the affected situations are woken at once

- **The problem:** after a platform rule changes, which situations start work again, and which part wakes them? <!-- decided 2026-10-22: platform rule wake -->
- **The evidence:** platform rules apply to open work at once. The send check reads the newest channel rule before every send. To wake a situation, a part must write a version into it. The business's growth answers say a platform change wakes the affected situations. <!-- decided 2026-10-09: platform-rule split; Level 2 growth: affected situations wake -->
- **The options:** <!-- decided 2026-10-22: platform rule wake -->
  - wake every open situation. **Rejected:** one WhatsApp change would wake situations on every channel, for nothing.
  - wake none, and let the send check catch everything. **Rejected:** a planned message would fail at the send check, and the person would hear late.
  - the communication layer finds and wakes them. **Rejected:** it would need a second list of situations.
- **The choice:** <!-- decided 2026-10-22: platform rule wake -->
  1. The product team updates the channel's rule record; the update announces itself.
  2. The conversation manager reacts. It reads the book of waits to find the situations with a step pending on that channel.
  3. It writes one version into each of those, such as "WhatsApp's rule changed to version 7". Each notice wakes its worker, which plans again.
  4. Every other situation meets the new rule at its next wake. The send check stays the final gate.
  5. When one change affects many situations, their wakes are released at a steady pace, so people do not get a burst of messages at once. <!-- settled 2026-10-22: steady pace -->
- **The trade-off and the cost:** the conversation manager gains one new kind of write: one version in each affected situation.
- **Reopen if:** a send is refused for a rule change that could have woken its situation in time, or the number woken per change grows large. <!-- decided 2026-10-22: platform rule wake -->

The business's own rule changes still need no wake: each situation reads them fresh at its next wake, and the check at each step is the gate. Only a platform rule change wakes situations at once. A channel shut down altogether is not a rule change; it follows the failure path, and each affected situation moves to its next allowed channel. <!-- Level 2 coordination: rule changes need no event; decided 2026-10-22: platform rule wake -->

For example, WhatsApp shortens Meera's reply window: it now closes at 15:00, not after the 17:00 message Tend had planned. Her situation is woken at once, and she hears before 15:00.

## 25. A checked person is matched to their permissions through membership

- **The problem:** while Tend runs, how is a person proved, matched to their role in this business, and tied to what they approve? <!-- decided 2026-10-22: identity and permission -->
- **The evidence:** Tend does not check identities itself; the sign-in provider does. A channel proves the channel, not the person. A run's identity is set once, from what can be checked, never from message text. An employee who leaves loses access the same minute. <!-- decision record 6; decision record 12; Section 7: AC-1; Level 2 compliance: leavers -->
- **The options:** <!-- decided 2026-10-22: identity and permission -->
  - the email address as the key. **Rejected:** an email can change, and can be spoofed.
  - a known WhatsApp number counts as the person. **Rejected:** it breaks "a channel proves the channel"; numbers are swapped and recycled.
  - a sign-in for every message. **Rejected:** too heavy for routine replies from staff.
- **The choice:** three records, each with one writer. <!-- decided 2026-10-22: identity and permission -->
  1. **The sign-in identity:** the sign-in provider, and that provider's own id for the person. The provider keeps it.
  2. **Membership:** this sign-in identity is a member of this business, with these roles. It is kept in the business's own storage. Configuration's fixed tools write it, when the configurator invites or removes someone. A person who works for two businesses has two memberships.
  3. **Channel bindings:** a member's WhatsApp, Telegram, or email is tied to their membership. A binding is made only while the member is signed in: configuration's fixed tool sends a one-time link to that handle, and the member opens it. The binding keeps its evidence and a date to review it.

  What each run trusts is set once, at intake:
  - a **sign-in** proves the person;
  - a **bound channel** proves only the channel, and names the member it is bound to. Routine words from it are recorded as claims: "came through the WhatsApp bound to this member; person not verified".

  Any step that needs a person's permission needs a fresh sign-in through the sign-in provider:
  - approving;
  - any step the permission check sends to a person;
  - exports;
  - changing grants or settings;
  - moving a binding;
  - anything the configurator does.

  A link sent to a bound channel only opens the provider's own check. "Fresh" means the sign-in happened within the last 15 minutes, as the identity provider records it; a business may shorten it. <!-- settled 2026-10-22: fresh sign-in -->

  At every step, the permission check reads the live membership, roles, and grants. A member who leaves loses their membership that minute, so their very next step fails.

  Each approval records the member, their sign-in identity, when they signed in, and exactly what they approved.

  When a bound WhatsApp identifier changes, the binding is suspended until it is proved again. Moving a binding to another person needs the configurator. <!-- settled 2026-10-22: changed bindings -->
- **The trade-off and the cost:** staff sign in once more for money and settings.
- **Reopen if:** staff of a business cannot use any sign-in provider — then every step needing permission goes to the business owner — or a platform changes how it identifies its users. <!-- decided 2026-10-22: identity and permission -->

Customers and partners are not members. A customer's channel identifies the contact for their own situations, and never grants a permission. <!-- decided 2026-10-22: identity and permission -->

For example, Kabir works for the shop and writes on WhatsApp: "approve the refund of 1,500 on order 9912". The words are recorded as a claim. Tend sends a sign-in link to his bound WhatsApp; he signs in with the provider; the permission check reads his live membership and grants; the approval records Kabir, his sign-in identity, the time, and the refund it covers.

## Decisions 26 to 31: memory and knowledge (2026-10-28)

The project owner rejected the earlier picture of memory on 2026-10-28, and answered its questions. The design that carries these decisions is the Level 2 page "how memory and knowledge works with the loops". <!-- decided by the owner, 2026-10-28: memory and knowledge -->

## 26. Memory and knowledge runs beside every loop, and each loop waits for its package

- **The problem:** a step reasons well only if the right context is in front of it before it starts; a step that must ask for context cannot know what it does not know.
- **The evidence:** the project owner: memory and knowledge is "a part of the harness itself that runs parallel to the loop", and "before running the next part of the loop… it will wait for the memory and knowledge layer's response, whether it says this is some knowledge you should have, or whether it says none, or an empty event". <!-- decided by the owner, 2026-10-28: memory and knowledge -->
- **The options:**
  - memory and knowledge only as a tool a step calls. **Rejected:** that was the earlier picture.
  - memory and knowledge beside the loop, with a package at fixed points. **Chosen.**
- **The choice:** memory and knowledge runs on its own thread. Before each part of the conversation manager's, the situation worker's and the communication layer's loops, the loop hands it what it holds and waits for its package: knowledge, or an explicit empty answer. Its AI part runs at every point; none runs after a decision that ends the run. Its slow jobs run behind and never block a loop. <!-- N18; N19; IB-15 -->
  - (Changed later on 2026-10-29, decision 37: the points come before each stage that reasons, and are named by it; the stages that are fixed code are observed, not served.) <!-- PL-17 -->
- **The trade-off and the cost:** 10 to 23 AI calls before a first reply in the design of 2026-10-29 morning. Under the product loop the cost follows the message: 2 + 2 for "hi", 4 + 4 for Arjun's Diwali message (decision 35). No delay target exists yet. <!-- N35; R9-18; PL-2 -->
- **Reopen if:** measured delay or cost at the technology stage is more than businesses accept.

## 27. Memory and knowledge creates and maintains links

- **Changed 2026-11-04 (decision 39):** memory and knowledge still decides. The Situation Registrar stores the links.
- **The problem:** who decides that two situations are linked?
- **The evidence:** the project owner: "it should be the memory and knowledge layer that creates the link, not the worker". The business's answers: the AI may propose a relationship, but structured rules reconcile it, and an uncertain match stays unresolved. <!-- decided by the owner, 2026-10-28: memory and knowledge; A15 -->
- **The options:**
  - the worker accepts or denies each proposed link (the rule of 2026-10-09). **Rejected (2026-10-28).**
  - memory and knowledge creates links by fixed rules. **Chosen.**
- **The choice:** a shared number or incident code in two situations' records makes a link. A shared meaning alone is proposed and stays unresolved until a signal appears: a shared number, an employee's word, or a finding while gathering. An employee who may see both situations may remove a link. A link shares context and never carries a change. <!-- A15; N25 -->
- **The trade-off and the cost:** a wrong number in a record can make a wrong link; it only adds context, and can be removed.
- **Reopen if:** links made from records mislead workers often.

## 28. A claim reaches another situation only as an arrival

- **The problem:** how does a corrected address in a customer's situation reach the team's situation that waits for it?
- **The options:**
  - the first worker writes into the other situation. **Rejected:** two writers for one record.
  - a link carries the change. **Rejected:** a link shares context only.
  - the worker sends the claim through intake. **Chosen.**
- **The choice:** a worker may decide to send a claim to another situation. Its fixed code hands the claim to intake, keyed so a repeat is dropped; a count per pair of situations within a window stops endless sending. The receiving worker decides what the claim means. <!-- IB-16; N25 -->
- **The trade-off and the cost:** one more arrival, wake and decision per send.
- **Reopen if:** sends between situations become frequent enough to need a different path.

## 29. An outreach has one central situation

- **The problem:** where does the progress of thirty people's situations live, and who tells the business owner?
- **The evidence:** the project owner: "There is no such thing as a board." One situation per person, and one central situation linked to all of them; every update goes to it; "only significant things will be communicated". <!-- decided by the owner, 2026-10-28: memory and knowledge -->
- **The choice:** the conversation manager creates one situation per person and one central situation. Each new version of a person's situation is handed by fixed code to intake as an arrival on the central situation, typed fields only. The update decision on the central situation tells the business owner only what is material. Nothing goes back down automatically. <!-- B6; IB-17 -->
- **The trade-off and the cost:** the central situation wakes on every person's update.
- **Reopen if:** outreach sizes make the central situation's wakes cost more than they help.

## 30. Skills live in versioned object storage, and a business may extend Tend

- **The problem:** where do written methods live, and may a business add its own skills and tools?
- **The evidence:** the project owner: skills live in object storage, versioned, for product and business alike, "because they are also evolving all the time, and we don't want mismatch between different durable object and workers with the version of code they are running"; a business "can add any skill text… They can connect with any MCP server that they want". The business's security answers: the tool catalogue is versioned and hashed, and no tool is registered at runtime. <!-- decided by the owner, 2026-10-28: memory and knowledge; U5 -->
- **The choice:** skills and procedures live in object storage, versioned; a run records the skill version it used; a procedure is pinned per situation. A business may write skills and connect any MCP server: the configurator connects it through a fixed tool; its tool list is captured, versioned and hashed; a change waits for re-approval. A step may use only tools presented to it. A skill's text grants nothing. <!-- N26; N27 -->
- **The trade-off and the cost:** more text and tools to search; more outside text to treat as untrusted.
- **Reopen if:** a business skill or MCP tool is found to bypass a check.

## 31. Nothing is erased, except through a confirmed tool

- **Changed 2026-11-04 (decision 39):** the cleaner asks, and the Situation Registrar carries it out in situations and the registry.
- **The problem:** the law can require a customer's data to be erased, while a situation's versions are never rewritten.
- **The evidence:** the project owner: "We do not erase anything"; where compliance requires it, "not the AI will erase it" — the AI may propose it in the tool, and the tool has a confirmation rule. The business's compliance answers: deletion reaches every place the data lives. <!-- decided by the owner, 2026-10-28: memory and knowledge; U7 -->
- **The choice:** in normal work nothing is erased; knowledge is retired, superseded or marked stale. Only the erasure tool erases, after its confirmation flow returns the business owner's or the configurator's yes. Memory and knowledge's cleaner then erases everywhere, situations' saved histories included, and keeps a record that an erasure happened, without the data. <!-- U7; IB-19 -->
- **The trade-off and the cost:** situation records are no longer strictly never rewritten.
- **Reopen if:** a market's law requires erasure without the business's confirmation.

## Decisions 32 and 33: understanding comes first (2026-10-29)

The project owner found that routing decided before "the Diwali sale" was understood: "You just disregarded understanding in itself." An audit of the whole conversation followed. These two decisions carry its result. <!-- decided by the owner, 2026-10-29: understanding first -->

## 32. The conversation manager understands each arrival before it routes it

- **The problem:** routing chose a situation for "the one I ordered in the Diwali sale still hasn't come" without knowing which sale, or when. It searched forty finished situations on his words, such as "Diwali", and the sale's dates reached only the worker, after routing.
- **The evidence:**
  - The project owner: "The first thing should have been understanding where it would understand what the Diwali sale was about, and so in routing, when there is the retrieval thing, the retrieval would have been much simpler this time. We would just know the dates of the sales and we could just make a filter about that."
  - The Product Vision: "Tend should never take an action before understanding the situation."
  - Level 2's ambiguity page builds candidate interpretations, then applies routing.
  - Level 2's 4 September note makes the conversation manager's MEANING step understanding at entry, its result the next version.
- **The options:**
  - one routing call writes the meaning and the choice together. **Rejected:** the candidates would be found before the meaning, and the meaning could be bent to fit them.
  - memory and knowledge writes the meaning. **Rejected:** it would be deciding what an arrival means.
  - route on hard signals only, and let the worker sort out the rest. **Rejected:** twin situations; acting before understanding.
  - the conversation manager writes its reading first; candidates come from the reading; code chooses when it can, the AI when it cannot. **Chosen.**
- **The choice:**
  - Before the reading, memory and knowledge hands the conversation manager the business's events and words found in the arrival, earlier readings, and the time.
  - The reading records what is asked, what the arrival refers to (time words turned into dates), the sender's claims, what is unknown, whether it refers to earlier work, the kind, and whether it is work at all.
  - Routing's candidates come from the reading: its exact values first, description only inside them. When the reading says the message refers to a past purchase or earlier work, a small set of the sender's own closed situations is looked at, as agreed on 2026-10-03.
  - The reading is saved with the arrival, as an interpretation, never a conclusion.
  - The worker understands new content before it plans or decides.
  - An arrival that is not work starts no situation.
  - The routing queue is per person.

  <!-- C7; C8; C9; C10; N37; IB-21; IB-22; IB-23 -->
- **The trade-off and the cost:** one more AI turn per arrival that carries words, and a turn of understanding when a worker's wake brings new content. Routing's retrieval becomes a filter.
- **Reopen if:** the worker's understanding often contradicts the reading, which would show routing's package lacks what understanding needs.
- **Changed later on 2026-10-29 (decisions 34 to 36).** The reading is now the understanding artifact. Choosing where an arrival fits is part of understanding, through its wider look; routing is fixed code, with no AI turn. Memory and knowledge's package after the reading is now the package before the wider look, and runs only when the wider look needs it.

## 33. Using knowledge is separate from showing records

- **The problem:** "routing uses the sender's view" kept the business's own knowledge (the sale's dates, visible to employees) from the step that had to understand a customer's message.
- **The evidence:**
  - The project owner, 27 October: the conversation manager "cannot move out of its boundaries to see the whole business thing. So there needs to be some component that can see the whole thing and that can aid him. That is the memory and knowledge layer."
  - He had rejected the 26 October rule that limited memory to the speaker's records.
  - Level 2: "Tend may use a confidential source internally while sending only a limited description externally."
- **The options:**
  - one view filter before every search (the 2026-10-28 rule). **Rejected.**
  - no limit. **Rejected:** the law and Level 2's visibility rules.
  - use the business's knowledge everywhere; show records only inside each step's boundary; mark who may be told each item. **Chosen.**
- **The choice:**
  - Memory and knowledge may use the business's own knowledge, from anywhere in the business, to help any step understand.
  - As records to act on, it shows a step only those inside the step's boundary. For routing, that is the sender's own records.
  - Another person's record never shapes a step's understanding, and is never hinted at.
  - The send check holds what each person is told.

  <!-- N34 -->
- **The trade-off and the cost:** fixed code must keep the line between business knowledge and a person's records, by the kind of record.
- **Reopen if:** any message carries knowledge its recipient may not be told, or a step's understanding is found shaped by another person's record.

## Decisions 34 to 37: the product loop (2026-10-29, later)

The project owner read the memory and knowledge tests and still saw no understanding section before routing in the stories. He asked whether understanding and routing were separate components or one technical skeleton shared with the worker: "we do not want that king of loop our loop is the philosophy with which we are working". Then: "the loops do not look natural to me … I am first and foremost a product engineer." And on the harness study: its purpose was to find "what are the types of LLM interaction architectures that can help us make understanding, that can help us make routing", not to draw Tend's loops. The Level 2 answer is [how Tend's product loop works](../../../Level%202/the_product_loop/how_does_the_product_loop_work.md). <!-- decided by the owner, 2026-10-29: the product loop; PL-1 -->

## 34. Tend's loops are built from the product's stages

- **The problem:** the harness study's first-draft loops gave the conversation manager and the worker one technical shape (code step, the AI proposes, code checks, act, go round), with memory and knowledge's packages placed before AI turns. The product's stages were steps inside it:
  - understanding was "routing's" first turn;
  - gathering was one choice of a decision;
  - weighing evidence was not a step at all.

  Swaraj's earlier harness, TeleChat, ran one fixed pipeline for every message, so "hi" and an intricate question got the same effort.
- **The evidence:**
  - Level 1: "re-enter the normal process of understanding, gathering, deciding and acting".
  - Level 2 keeps the stages apart ("Understanding is not Gathering"; "Gathering is not Decision Making").
  - The project owner: "Each step had a option to whether go to the next step of the loop or whether to exit right there and there"; "the harness should be flexible enough that the effort auto adjusts".
  - The research of 14 September: "the harness owns what may happen and what counts as done, the loop owns how to get there".
- **The options:**
  - one fixed pipeline for every message. **Rejected:** the same effort for everything.
  - one ReAct loop that chooses its own path. **Rejected as the product loop:** the model would decide when to stop and what to do, with no fixed place for permission, claims and honest endings. It is kept as the explore step inside gathering.
  - a first AI call that rates difficulty and picks a path. **Rejected:** a model's number steering control.
  - each stage as a part of its own. **Rejected:** stages own no records; Section 7 rejected one part per group of responsibilities.
  - stages a person would recognise, with fixed code choosing passes and endings from facts the stages wrote. **Chosen.**
- **The choice:**
  - **Four loops, each made of stages:**
    - the arrival loop: intake, understanding the arrival, routing;
    - the situation loop: understanding the situation, gathering, weighing evidence, deciding, acting;
    - the update loop;
    - the message loop.
  - **Passes and endings.** Any stage may be passed when it has nothing to do, or end the loop. Fixed code chooses; the AI never decides to continue; no model's score steers anything.
  - **Inside each stage,** the AI uses the kind of interaction its job needs, from the harness study's catalogue.

  <!-- PL-1; PL-2; PL-11; PL-12; PL-13; PL-14; PL-15; PL-18 -->
- **The trade-off and the cost:** more design: each stage's artifact, conditions and limits must be specified. In return, the effort follows the message, and every option is a fact code can test.
- **Reopen if:** a stage's pass or ending cannot be decided from a fact the stages wrote.

## 35. Understanding the arrival is the conversation manager's one AI stage; routing is fixed code

- **The problem:** the morning's design put the AI's choice of situation inside "routing", and named the whole conversation manager's work after routing although most of it was understanding.
- **The evidence:** the project owner:
  - "So routing is more code based."
  - "instead of having that heading in design as routing, the heading as understanding would have been much better".
  - "once it has understood, it generates a reasoning artifact that we can use as a JSON to route."
- **The options:**
  - keep routing's AI choice. **Rejected:** the owner's words.
  - **Chosen:** understanding writes the artifact, fit included (with a wider look when needed), and routing carries it out in fixed code.
- **The choice:**
  - **The understanding artifact.** Understanding the arrival writes it: each ask and whether it is about the business; what each refers to; claims; unknowns; whether it answers a question Tend asked; earlier work or a past purchase; what Tend holds that answers each ask; where each ask fits.
  - **The wider look.** Memory and knowledge narrows the sender's own situations by what understanding resolved, and understanding chooses among them. An empty set means new work.
  - **The endings,** chosen by fixed code: reply; nothing to do; answered from what Tend holds; hold and ask; routed.
  - **Routing** checks the artifact and carries it out. A failed check goes back once, then to a person.
- **Cost:** one AI pass for most arrivals; a second only for the wider look with a set to choose from.

  <!-- PL-3; PL-4; PL-5; PL-6 -->
- **The trade-off and the cost:** understanding must say where each ask fits; routing can no longer repair a weak understanding. Routing's check and its fallback to a person cover that.
- **Reopen if:** understanding's fits are often refused by routing's check.

## 36. An arrival that is not about the business is answered and never becomes a situation; an arrival Tend can already answer is answered at once

- **The problem:** "hi", "what's the capital of India?" or a sum would have started situations, adding noise to Tend's knowledge and paying for every stage. A question whose answer Tend already holds would have woken the worker.
- **The evidence:**
  - The project owner, 2026-10-29: "If I just say hi to my agent, it should obviously first not create a situation … This message will only be a noise in our knowledge framework. So instead of going to the next step, that is routing, it will just reply back from that."
  - The project owner, 2026-09-05 (harness study, Part 13): "If the conversation manager feels that the situation model itself has enough information to answer the user back, it just does that." This ruling never reached Sections 6 to 12.
  - Level 2 communication: "Tend should not communicate merely because it can produce words"; no "message received" reply by default.
- **The options:**
  - a situation for every arrival. **Rejected.**
  - a reply decision in the conversation manager, saved with the arrival, with strict limits. **Chosen.**
- **The choice:**
  - **An arrival that is not about the business** ends at understanding. No situation is started. It is kept in the person's message history, marked, and memory and knowledge never learns from it.
  - **The reply decision** (fixed code), with three calls not yet confirmed by the project owner:
    - a greeting gets a reply, unless a newer arrival is queued or a greeting was already answered since the last business message;
    - a general question gets a short answer, unless the business switched this off for customers;
    - a thank-you that answers nothing gets no reply, unless the business set a courtesy reply.
  - **What such a reply may say:** nothing about the business. It may repeat a question already asked; the send check enforces this.
  - **An arrival Tend can already answer** (a current claim in the sender's own situation, with no open conflict, or a configured fact read from its own store) is placed, marked, and answered at once. That save does not wake the situation worker to reason; the mark is the record that those asks were answered. Answering from a configured fact extends the 5 September ruling, and is a call, not yet confirmed.
  - **The send check's "saved decision"** includes the reply decision.

  <!-- PL-7; PL-8; PL-9; PL-10 -->
- **The trade-off and the cost:** a new path out of Tend that has no situation behind it; it is kept narrow by the rule against business claims and by the send check.
- **Reopen if:** a reply to an arrival that is not about the business is ever found carrying a business claim, or businesses report the general answers as unwanted.

## 37. Memory and knowledge serves the stages that reason

- **The problem:** the morning's design placed packages before every part of each loop, including parts that are fixed code (routing's check, acting), where nothing can use them.
- **The evidence:** the project owner, 2026-10-28: "Memory AI should run at every part of the loop. If not for injecting something, at least for observing it before and after", and of a run that has ended, "it would just be a wasteful run".
- **The options:**
  - a package before every part. **Rejected:** packages nothing can use.
  - a package before each stage that reasons, and observation of the stages that are code. **Chosen.**
- **The choice:**
  - **A package comes before:** understanding the arrival; the wider look; understanding the situation; gathering; deciding; writing.
  - **Observed, not served:** intake, routing, the reply and update decisions, weighing evidence, acting and the send check.
  - **Carried over:** a passed stage's package carries to the next stage.
  - **Names:** points are named by the stage they precede; the codes R1 to R3, W0 to W3 and C1 are retired.

  <!-- PL-17 -->
- **The trade-off and the cost:** memory and knowledge's AI part still makes about half the calls before a first reply; Level 3 may give it a smaller, faster model.
- **Reopen if:** a stage that is fixed code is found to need knowledge it cannot get from the records.

## Decisions 38 to 42: the Situation Registrar (2026-11-04)

The project owner made these after reading the build view: "Maybe we should call it … something that owns multiple aspects of it". They change who sends notices, and where a situation's history lives. <!-- decided by the owner, 2026-11-04: the registrar -->

## 38. The Situation Registrar sends every notice, by a fixed table

- **The problem:** when a version is saved, who tells the other parts, and who tries again if that fails?
- **The evidence:** the project owner: "Who sends the notice? It is always the situation record." A writer that dies right after saving cannot try again. And the design's own hand-off tables already drew notices coming from the record.
- **The options:**
  - each writer sends its own notices (decided 5 September: "the writer is the broadcaster"). **Rejected:** every writer must solve lost notices, and must know who is listening.
  - a separate checker that finds unsent notices. **Rejected:** a second part where one is enough.
  - this part saves the notices with the version, and delivers them. **Chosen.**
- **The choice:** the Situation Registrar saves a version's notices in the same transaction as the version, delivers them by a fixed table, and tries again until each is delivered. A writer never hears about its own write. A second delivery changes nothing. It routes from typed fields only, and never from what a message means.
- **The trade-off and the cost:** this part is now a service, not only a place to write.
- **Reopen if:** the table starts needing to read a message's meaning. That would mean a decision has moved into the wrong part.

## 39. It writes what other parts decide

- **Changed 2026-12-05 (decision 43):** there is no longer one registry. The registrar keeps the business register, each person's file, and each address entry. The copies used for searching across the business moved to memory and knowledge's business index. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The problem:** who stores the registry, people, links, splits and merges?
- **The evidence:** the project owner: "The memory and knowledge layer might say that these two situations have to be linked, but who will write that in the database? It is this component." And: "one of the responsibilities of the situation record is to keep a registry". And on the link from a person to their situations: "this has to be there."
- **The options:** links as memory and knowledge's own records (the rule of 2026-10-28). **Rejected:** a question across situations and links is one query only if they are kept together.
- **The choice:** deciding and writing are separated. Each kind of change has one author, and every write passes through one door, which records the author. Memory and knowledge still decides links. The situation worker still decides splits, merges and reroutes, and the Situation Registrar carries them out, so a worker still never writes into another situation. It also keeps the business register, the person files and the address entries (decision 43).
- **The trade-off and the cost:** one part has more to do, and a merge touches two situations.
- **Reopen if:** this part's own rules start to depend on what the links or people mean.

## 40. It never judges

- **The problem:** the record's file said it "decides nothing", and also that it refuses an unsafe save. Which is it?
- **The evidence:** the project owner: "It is not responsible for deciding anything … There are just conditions that we will code." And: "The situation record does not question why he has to wait."
- **The choice:** it refuses only what a fixed table can answer: a wrong shape, an out-of-date version, a wrong author, a forbidden move between states, or a missing partner such as a closure with no outcome. It checks the shape of every write, always, because a bad version would stay forever. It takes no write directly from outside Tend. Outside data is reshaped into Tend's shapes where it enters, at the intake step or the tool layer.
- **The trade-off and the cost:** a reply that fails to cancel the wait it answers cannot be caught here, because that takes reasoning. The worker's fixed code must bundle them.
- **Reopen if:** a real failure needs a check this part cannot make from a table.

## 41. Each situation's history lives in its own Durable Object (Level 3)

- **Changed 2026-12-05 (decisions 43 to 45):** the second half of this decision was reopened, because its own condition was met. Meera's second message could miss the situation her first had started, and two situations about one order number could miss each other (decision 45). What crosses situations now lives in Durable Objects of Tend's own classes, not in D1. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The problem:** one D1 database does one thing at a time, and cannot grow past 10 GB. Should one business's situations share it?
- **The evidence:** Cloudflare: "Each individual D1 database is inherently single-threaded", and "the 10 GB limit of a D1 database cannot be further increased". The project owner: "The main principle of a database is the less load we put on it", and "One durable object per situation, excellent idea."
- **The options:**
  - all versions in one D1 per business (the choice of September). **Rejected:** a busy business waits behind itself, and hits a wall at 10 GB.
  - versions in both, written eventually. **Rejected:** two stores would both claim to be the truth.
  - one Durable Object per situation for the truth, and other stores for what crosses situations. **Chosen.** Those other stores were D1 databases until 2026-12-05 (decision 43).
- **The choice:** one Durable Object per situation holds its versions, state, waits and undelivered notices, saved in one transaction. What crosses situations lives in the classes of decision 43: the business register, the person files and the address entries, kept by the registrar; and the business index, kept by memory and knowledge. The rule: one truth for each fact; the save to the truth waits; everything derived does not, except the writes decision 45 names. Anything that must be exact, such as a part woken by a wait's notice, asks the situation itself, and the business-wide list is for finding and showing.
- **The trade-off and the cost:** the business index is a moment behind. A merge and an erasure must visit several objects. The project owner accepted this: "It's fine if merges and erasures have to visit several objects."
- **Reopen if:** measurement in the simulation shows the guessed numbers were badly wrong, or the registry falling behind causes a real wrong result. The second was met on 2026-12-05: a person's second message could start a duplicate situation (decisions 43 and 45).

## 42. The front door is a program on Cloudflare Workers; the conversation manager is a Durable Object (Level 3)

- **The problem:** a business runs one arrival at a time per person, and a Cloudflare Worker program has no line to do that with.
- **The evidence:** the project owner, 2026-11-04: "The front door program (a Cloudflare Worker) is the front door, and the conversation manager would be a durable object." The September reasoning still holds: a Cloudflare Worker program takes 10,000 messages at once, and one Durable Object for a whole business would make them all queue. One per person does not.
- **The choice (the design's reading of his words):** a front door program per business (a Cloudflare Worker) is the front door, and accepts every arrival. One Durable Object per person runs that person's arrival loop, one at a time.
- **Not settled:** where the update loop runs, since a situation can involve several people. To settle in the conversation manager's plan.
- **Reopen if:** one person's line becomes a real bottleneck.

## Decisions 43 to 47: Tend's data as classes (2026-12-05)

The project owner made these on 2026-12-05, after a long look at one question: where does the data that crosses situations live? Decision 41 had put it in D1 databases. Two walks then showed a wrong result: Meera's second message could miss the situation her first had started, and two situations about one order number could miss each other. The project owner then asked why D1 at all: "D1 is built on top of durable objects. So we can just build our own version of D1, right". The design now treats Tend's data the way one app on one laptop would: as classes, each with its own data and its own code. <!-- decided by the owner, 2026-12-05: data as classes -->

Words for these five decisions:
- A **class** describes one kind of thing a program keeps: its data, and the code that works on that data. An **object** is one thing made from a class. A **subclass** is built on a **parent class**: it gets all of the parent's code, and adds its own.
- A Durable Object runs one piece of code at a time, so requests wait their turn in a **line**.
- **Truth** is the one saved record that counts as correct. A **copy** is made from the truth, and can always be rebuilt from it.
- The **writer** of a store is the one part allowed to change it. A **reader** is an object that holds a full copy of a writer's tables, and only answers questions.
- **D1** is Cloudflare's managed database: a program sends it a query, written in SQL, and gets rows back.
- A **boundary** is the set of records one asker may be shown (decision 33).

## 43. Tend's data is a set of classes, each a Durable Object running Tend's own code (Level 3)

- **The problem:** where do the stores that cross situations live, and who may reach them? These are the list of who is on what, the tables for searching across the business, business knowledge, and configuration. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The evidence:**
  - Cloudflare's blog: "D1 is itself built on SQLite-in-DO", and "you should think of D1 as a more 'managed' database product, while SQLite-in-DO is more of a lower-level 'compute with storage' building block." So a D1 database is a Durable Object running Cloudflare's code. That code takes a query, runs it on its SQLite file, and sends back the rows.
  - The two share one line each (a D1 database "processes queries one at a time"), a cap of 10 GB each, a rewind to any point in the last 30 days, and the same price for each row read and written. So the real question is whose code sits next to the data.
  - **Walk 1: the boundary.** Kabir, an employee, asks: "how many of my open situations have Sunil on them?" Through D1, every program that asks must add Kabir's boundary to its own query; or one program is kept in front of D1 by a setting, which someone can later change. In Tend's own object, the object's code works out Kabir's boundary and searches only inside it, and there is no other way in: an object's storage is "accessible only within that object".
  - **Walk 2: read, decide, then write.** The index holds version 6 of Meera's refund, and version 7 arrives. The code reads 6, decides that 7 is newer, and writes three tables, with nothing in between. "D1 does not support interactive BEGIN/COMMIT transactions", so with D1 the whole decision must fit into one batch of queries. An object runs the three steps without stopping, and can wrap the writes so that none is saved if one fails.
  - **Walk 3: questions with several steps.** The owner's "what happened with that t-shirt refund?" takes five steps, with code between them. Through D1, each step that needs its own query is one trip across the network. Inside an object, "Latency is effectively zero."
  - **Cost.** Stored data costs $0.20 per GB a month in objects, and $0.75 in D1. Objects add $0.15 per million requests, and $12.50 per million GB-seconds of busy time, counted at 0.125 GB. One object busy every second of a 30-day month uses 0.125 × 2,592,000 = 324,000 GB-seconds, about $4.
  - The project owner: "If I were to run everything on my laptop, right, not on cloud, I would make a data class like this. I would not think about a database. I would rather save everything in SQLite, and I would make the data in classes and subclasses... It is similar to just developing an app for a laptop, which just happens to run in a cloud."
- **The options:**
  - D1 for the business-wide stores (decision 41). **Rejected:** walks 1 to 3.
  - One Durable Object per store, running Tend's own code.
  - The same, with readers added by load (decision 44). **Chosen**, and built as the option above on the first day.
  - One running object that manages all of a business's data. **Rejected:** one object is one line, so every question and every save in the business would wait in it. Cloudflare: "Do not create a single 'global' Durable Object." The idea lives on as shared code: one parent class.
  - Two objects sharing one store, or one SQLite file copied into many objects. **Rejected, because Cloudflare does not allow it:** "Each Durable Object has a globally-unique name", and "A Durable Object's attached storage is private to its unique instance and cannot be accessed by other objects." Two writers on one store would also let one change silently wipe out another. The goal behind the idea, many readers, is decision 44.
- **The choice:** each class below is a Durable Object class, and each has exactly one writer.

  | Class | One per | What it holds | Its writer |
  |---|---|---|---|
  | Situation | situation | Truth: every version, its state, its waits, and its notices not yet delivered | The Situation Registrar |
  | Address entry | phone number or email address | Truth: which person owns the address | The Situation Registrar |
  | Person file | person | The person's record (name, language, preferences), which is truth; and a copy of each situation the person is on, with its current understanding (decision 46) | The Situation Registrar |
  | Conversation manager | person | That person's line of arrivals, and their message history (decision 42; the design's reading for the history) | The conversation manager |
  | Business register | business | Truth: every link between situations, and every situation and person ever created. A copy written at once: for each order or incident number, the situations that carry it (decision 45) | The Situation Registrar |
  | Business index | business: one writer, plus readers (decision 44) | Copies: each situation's typed facts, the people on each situation, each person's name, the waits, and every code and name (decision 47) | Memory and knowledge's indexer |
  | Message text | business: one per year, once the text grows large | Copies: every message and document passage, with a word index | The indexer, through the business index's code |
  | Business knowledge | business: one writer, plus readers | What the business knows that is no one person's record: its events and their dates, its words, procedures, skills and tools | Memory and knowledge |
  | Configuration | business | The business's settings, permissions and members | Configuration's own fixed tools, which only the configurator may use |

  - The business index answers **named questions**: fixed operations with their inputs spelled out, such as "Kabir's count, asked by Kabir". It applies the asker's boundary inside its own code. Its code is the only code that writes this data's meaning vectors into Vectorize, and its large files into R2.
  - Business knowledge starts like every other business-wide store: one writer behind the reader path, answering named questions such as "what these words mean at Bloom", with readers added by load (decision 44). A step that knows several lookups in advance may ask for them in one question. Its small, most-read part (word meanings, event names and dates, configured facts, the list of tools) is not also published as a file. Such a file, stamped with a version number and kept in the memory of the code running each step, would turn a message's lookups into one check of the version number. It is built only if the simulation's measurements show that readers fall short: business knowledge's reads per message, how long each holds its line, and the round trips of people far from its stores (plan 7).
  - **Changed later on 2026-12-05:** this choice first included that file. The project owner asked whether option 3, built as option 2 on the first day, satisfies YAGNI ("build nothing that no rule asks for"). Walked piece by piece, the file did not pass: business knowledge's reads are certain, but the trouble they might cause rests on guesses, and readers already cure both kinds of that trouble, a full line and far-away trips. The project owner: "I will go with your recommendation that the business knowledge is file weight for measurement, option B." (Read as: "business knowledge's file waits for measurement".)
  - **One parent class**, a store with readers, holds the machinery every such store needs: change numbers, the reader path, start-up files, table changes, and fingerprint checks. The business index and business knowledge are its subclasses. Configuration is built on it too, so one set of tools serves all three stores.
  - Message text has its own objects, so that a slow word search over every message never holds the index's line, and so that no object passes 10 GB.
  - **Where each object lives.** An object is "automatically provisioned geographically close to where it is first requested", and objects "do not currently change locations after they are created". So the code that creates a business's shared stores passes the business's own region as a **location hint**. Only the first request's hint counts, and Cloudflare calls a hint "a best effort and not a guarantee". Without it, a business whose owner first set Tend up while travelling in London would keep its stores in Europe for good.
- **The trade-off and the cost:** Tend builds the tools D1 comes with. Each object checks its own tables when it wakes, and changes them before any request runs. Tend also builds export, one-off queries by a developer (Cloudflare's Data Studio sends its queries as requests to the deployed object), and the timing of each query. A busy store costs a few dollars a month more in busy time, and less to store.
- **Not settled:** whether a person's own search also runs inside their person file. An earlier model gave the file its own word index and meaning vectors; this class list gives the file its copies and their understanding, and sends questions across situations to the business index, inside the asker's boundary.
- **Reopen if:** a store needs none of the three walks: no boundary, no read-decide-write, and no question with several steps. Configuration comes closest.

## 44. A business-wide store grows by readers, added by load (Level 3)

- **The problem:** one object is one line. When questions to a business-wide store arrive faster than that line can answer, waits grow fast, and Cloudflare offers no bigger object. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The evidence:**
  - D1 also keeps read copies: "each replica instance is a different Durable Object", and "The read throughput increases by distributing load across multiple replicas." But D1 makes "a read replica in every available region, including the region where the primary database instance is located": one copy per region, and a region is one of six large areas of the world. Bloom's customers sit mostly in one region.
  - Cloudflare's rules page gives the arithmetic for spreading load: the number needed is the peak requests per second, divided by the requests per second each one should carry, rounded up.
  - The project owner: "Can we create read replicas, not the write replica? There would be one durable object which would basically be responsible for writing the main file of that store ID... We can just create more read replicas here, which will not be based on the edge concept, but based on the scale and the number of requests we are getting."
- **The options:**
  - D1's read copies. **Rejected:** one per region, and Cloudflare decides how many.
  - The writer's SQLite file copied into other objects. **Rejected, because Cloudflare does not allow it** (decision 43).
  - Readers kept current by Tend's own code. **Chosen.**
- **The choice:**
  1. **Numbered changes.** Every change the writer saves gets the next number: 1,041, then 1,042. The writer keeps each change in a change list, saved in the same transaction as the change itself.
  2. **Readers apply changes in order.** After saving, the writer sends each change to every reader, and retries until each confirms. A reader applies changes in number order. A change that arrives twice is ignored, because the reader already holds that number.
  3. **Never older than what the asker has seen.** A question carries the newest change number its asker has seen. A reader behind that number passes the question to the writer. So the owner's refreshed list never moves backwards in time.
  4. **A new reader starts from a file.** The writer saves its tables as a file in R2, marked with its change number, in pieces between other requests if the store is large. The new reader loads the file, then asks the writer for every later change.
  5. **Fingerprints.** The writer and each reader compute one short number from every row, at the same change number. A reader whose number differs is taken out, and rebuilt from the file.
  6. **A writer that stops mid-send** resends, when it wakes, whatever a reader has not confirmed. Tend already uses this rule for notices.
  - **Built as one writer on the first day.** Every question goes through the reader path. Until readers exist, that path leads straight to the writer. Readers are added when measurement shows one store above 500 questions a second. No program that asks questions changes when readers arrive.
  - Readers needed = peak questions per second ÷ safe questions per second for one reader, rounded up. A worked example, where every number is an estimate: business knowledge gets 2,000 searches a second on a sale day; each holds the line about 1 millisecond, so one line answers about 1,000 a second; each reader runs at half that, because waits grow very fast as a line fills; 2,000 ÷ 500 = 4 readers.
  - A reader can take a location hint, so a business with many customers in one place can keep a reader near them.
- **The trade-off and the cost:** every change is written once in the writer and again in each reader. A reader runs about one network trip behind (estimate). A large new reader takes minutes to start (estimate), so readers are added before a peak, not during one. Tend's own copying code could leave a reader quietly wrong, which the fingerprints catch. Engineers call this design a **primary with read replicas**.
- **Reopen if:** measurement in the simulation shows the guessed numbers were badly wrong.

## 45. What a person must see next is saved before their work ends (Level 3)

- **The problem:** decision 41 let everything derived follow "a moment later". Two walks broke on that. <!-- decided by the owner, 2026-12-05: data as classes -->
  - **Meera's second message.** At 10:00:00, Meera writes "my parcel still hasn't come", and situation s-50 starts. At 10:00:01, she writes "order 8830". Her conversation manager asks for her open situations. If the business-wide list has not caught up, the answer is "none", and a second situation starts for one problem.
  - **Order 8830 from two channels.** At 10:00:00, Meera writes on WhatsApp about a refund for order 8830. In the same second, an email about order 8830 arrives from an address Tend cannot yet link to her. Two situations start. Before deciding, each situation's worker looks up "other situations sharing a number". If numbers are kept only in a copy written a few seconds later, each misses the other, and both act alone on the same order.
- **The evidence:** Level 2 memory and knowledge: "Needed items come from typed fields written by the situation's own save, so they never lag." Level 2 has the worker find "other situations sharing a number whether or not the link is written yet". Decision 41 said to reopen if "the registry falling behind causes a real wrong result", and a duplicate situation is that result.
- **Fresh for the asker.** A person can only refer to two kinds of things: what they did, and what Tend told them. So whatever a person did, or was told, must be visible to their very next question. Everything else may run a little behind.
- **The options:**
  - Let the copies lag, and merge duplicates later. **Rejected:** Meera sees two threads for one problem.
  - Make every save wait for the business-wide copies. **Rejected:** the index's work is heavy (word indexes and meaning vectors), so every save would wait for it, and the index would have two writers.
  - Save at once only what a person's next question needs. **Chosen.**
- **The choice:**
  - **A person's own changes.** The person whose arrival or action caused a version has that version in their own person file before their work ends. So Meera's second message finds s-50 in her file.
  - **What a person is told.** Before Tend tells a person anything about a version, that version is in their file. The communication layer's send check asks the file which version it has taken in. If the file is behind, the registrar writes it first, and the message goes only after that.
  - **Everyone else on the situation** takes the new version into their own file by notice, within about a second (estimate).
  - **New numbers.** When a version first records an order or incident number for this situation, the registrar lists this situation’s id under that number in the business register before the save counts as done (append even if other situations already share the number). That happens about once per situation per number, not once per message. Two situations may correctly share one number; listing is for Tend’s coordination lookups, not for merging speakers.
  - The situation, the person file and the register are separate objects, so these writes cannot share one transaction. So each one is also saved with the version as a notice, and retried until it lands.
  - Everything else derived still follows a moment later: the business index, message text, and meaning vectors.
- **The trade-off and the cost:** this bends decision 41's rule, "the save to the truth waits; everything derived does not", for a person's own file and for a new number's row. A person's work ends a few milliseconds later (estimate). A save that records a new number waits for one more write.
- **Not settled:** which people count as "on a situation" for person files (a proposal: the people Tend talks to about it, not everyone watching it); and an outreach's central situation, with its many people, which the walk of a 30-person outreach must test.
- **Reopen if:** a busy employee's person file nears an object's limits. It would then be split, by role or by period.

## 46. Each situation keeps a current understanding (Level 2)

- **The problem:** a meaning search across situations needs one text per situation that says what the situation is. Level 2's understanding steps wrote what each new arrival changed, not a standing description of the whole situation. The conversation manager saw the sender's open situations "as summaries of typed fields", with no sentences. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The evidence:** the project owner: "the situation model will have an understanding step where it basically understands this situation... That understanding is the... sentence that we would vectorize. It won't be one single sentence, it would be the understanding, so it would be 2, 3, 4, 5 sentences, but it won't be a paragraph that blends several topics... this understanding will be shared by the conversation manager as well, so that it can in its understanding step basically understand what the situation's current status and understanding is, and route it properly. we will have one meaning vector per situation, and as the situations move we will have to discard the previous vector and update it with the new one."
- **The options:**
  - Typed facts only. **Rejected:** meaning search has nothing descriptive to read, so a customer who wrote "tee" is never found by meaning.
  - A separate short "about" sentence, written by the worker in each version. **Rejected:** a second text to keep in step with the understanding.
  - A paragraph per situation. **Rejected:** one meaning vector of a long text blends several topics, and matches each of them less sharply.
  - One meaning vector per message. **Rejected:** at 2,000,000 situations it costs about $172 a month, against about $22 for one per situation (estimates), and many messages ("ok", "order 8830") mean little. The word index already finds their words.
  - A current understanding of two to five sentences for each situation. **Chosen.**
- **The choice:**
  1. Each time the situation worker's understanding step runs, it also rewrites the situation's **current understanding**: two to five sentences on what this one situation is.
  2. A new situation's first current understanding comes from the conversation manager's understanding artifact. The artifact gains one section: two to five sentences for each ask that fits "a new situation". The worker's understanding step is still skipped for a new situation (Level 2's word is "passed"). Running that step once for every new situation was rejected: it costs one more AI call per new situation.
  3. The current understanding says what the problem is, and what has happened in substance. **It never states status or waits.** Those come only from typed fields, which code updates in every version. Without this rule, the carrier's typed result "delivered, 3 December", saved by code with the understanding step passed, would leave the sentences saying "no reply yet".
  4. The conversation manager's understanding step receives each open situation's current understanding, with its typed fields.
  5. Each situation has one meaning vector, made from its current understanding, and replaced whenever that changes. Vectorize's **upsert** ("insert, or replace the vector that has the same name") does the replacing.
  6. The worker view rule is unchanged: a worker sees another situation's typed facts, "never its free text". A meaning search tells a worker which situations matched; it never shows their sentences.
  7. The understanding is for Tend's steps to use. What a customer is told still comes from the step that writes messages.
- **The trade-off and the cost:** one more section in the artifact, and a rewrite in every run of the worker's understanding step. The meaning vector changes only when the substance changes.
- **Reopen if:** evaluation shows meaning search missing what lives only in messages. Vectors per message can then be added without changing any class, because the text is kept.

## 47. A code is found from any three-letter piece of it (Level 3)

- **The problem:** a person types part of a code, "883", and means "BLM-8830-X". A word index finds whole words, and words that start with a piece: SQLite's word index, FTS5, finds "jacket" from "jack". A piece from the middle of a code needs more. <!-- decided by the owner, 2026-12-05: data as classes -->
- **The evidence:** FTS5 has a **trigram** option, which indexes every three-letter slice of a text: "BLM", "LM-", "M-8", "-88", "883", and so on. Cloudflare lists FTS5 as supported, but its pages never name trigram. The build file of Cloudflare's open-source runtime switches FTS5 on, and switches off nothing FTS5 needs. Trigram has been part of FTS5 since 2020. So trigram is very likely there; that is an inference, not Cloudflare's statement.
- **The options:**
  - (a) Trigram, on a small table of codes and names only. **Chosen.** Slicing every message instead would make an index several times the size of the text, past 10 GB.
  - (b) Tend's own table of each code's three-letter slices. **The fallback, and not built.** The project owner: "only if A does not work will we use B as fallback, but we will not code or implement B."
  - (c) Reading every code and checking each one. **Rejected:** with millions of codes, it holds the line for a second or more (estimate).
- **The choice:** the business index keeps a small table of codes and names, with a trigram index. The first build that creates the table shows at once whether Cloudflare accepts it. A piece shorter than three letters matches nothing.
- **The trade-off and the cost:** a second index beside the word index, over one small table.
- **Reopen if:** Cloudflare refuses the trigram table.

## Other decisions the design rests on

These are decided, and written in full in the views. A status word marks any part of them that is not. <!-- Section 10: decisions in force -->

- **Which written source governs.** The business's answers are the standard. Where two sources disagree, both are written down and the governing one is named; nothing is chosen silently. <!-- Section 10: decisions in force -->
- **Source order is per claim.** For each question, Tend asks first the source that holds the record. <!-- D4 -->
- **Each design item keeps a short evidence record:** the statement, its source, who said it, its status, and what it changes. <!-- Section 10: evidence record -->
- **A new business starts with safe defaults.** Reading its connected systems, and replying inside an open conversation, are allowed. A person approves each change to a record another system owns, each new conversation outside a grant, each promise, each payment, and each showing of protected information. <!-- Section 10: default permissions -->
- **The configurator may not hand its power to anyone else**, until the business's own written answers settle whether it can. <!-- Section 10: configurator's power -->
- **A conflict stops only the step it affects.** Other work goes on. <!-- E5 -->
- **A request with no source stops alone.** Other requests in the same run continue. <!-- O10 -->
- **One message with two problems creates two situations at once.** It is not held. <!-- A4 -->
- **A new contact starts as unknown.** Its stage is set from evidence. <!-- A11 -->
- **Each business sets its own limits** on steps, calls, and cost per run, with product defaults. The numbers are set with each business's settings. <!-- later files: proposal limits -->
- **The first version of a new situation is written at intake**, by the conversation manager. <!-- IB-6 -->
- **A partner is contacted only after escalation**, and only when the business's policy allows it. <!-- K4 -->
- **A fact in an outgoing message comes from a tool result in the same run.** <!-- Level 2 security: the fixed list -->
- **No personal data goes into a trace.** <!-- settled page: no personal data in a trace -->
- **Learning is on by default**; each business can switch it off, or require a person to check each lesson. This rests on the business's written answers on learning, which the project owner pointed to as the answers on 2026-10-28. <!-- N6 -->
- **An approver's answer reaches the situation as an arrival.** The conversation manager saves it, as it saves every person's answer; the worker hands it to the waiting tool step as that step's result, and the tool checks again before it acts. This replaces the earlier interaction design's line that an approval does not come back through the conversation manager. <!-- closed item: approval answer route; AC-3 -->
- **What was sent is kept in the communication layer's own record** of what was sent, not as a version of the situation. Its save is announced like any other, so the situation's history can be read with it. <!-- Section 7: the sent record, two readings -->
- **The observer is a regular check that runs alongside the parts.** It reads the records and reports what it finds; it acts on nothing, and it is not a part of its own. <!-- Section 7: the observer -->

## Calls this design made, accepted on 2026-10-22

Each was a working choice the design made where no written rule existed. The project owner accepted them on 2026-10-22, with every other recommendation of this design. <!-- Section 11 §13: the calls; decided by the owner, 2026-10-22 -->

- The AI runs only where fixed code does not already decide the step. <!-- accepted call: AI only where open -->
- Where the business's answers say nothing on a question, the problem statement applies. <!-- accepted call: the first statement applies -->
- A newer valid claim counts only as a correction. <!-- accepted call: correction only -->
- If two versions of one policy clash, the version the business switched on most recently applies, and the clash is shown to the business. <!-- accepted call: newest policy wins -->
- If a policy deadline passes with no answer, the situation stays on the old version, and the business owner is asked again. <!-- accepted call: policy deadline -->
- About approvals, three linked points. <!-- accepted call: one approval, one request -->
  - An approval lapses if the situation changes, or when the business's deadline for that kind of approval passes.
  - It passes to another person only where a grant allows it.
  - If nobody responds, the request goes to the escalation path.
- Approvals still waiting go back to the business owner until the business gives them to someone else. <!-- accepted call: open approvals -->
- A second person approves each change to compliance settings. <!-- accepted call: compliance settings -->
- Tend's staff act inside a business only with a support ticket — a written request from the business — a time limit, a second approver, a notice shown to the business, and the business owner's permission, given from the owner's own account. <!-- later files: staff access; Section 7: owner permission for the product team -->
- Before a customer's record is shown to a staff member, Tend does not ask the customer to confirm, unless the business adds that step. <!-- accepted call: customer confirmation -->
- Each disclosure to an investor or a regulator needs a named person's approval. <!-- accepted call: investor and regulator -->
- The business owner may stop an action that has not yet taken effect. <!-- accepted call: owner may stop -->
- Moving something learned in one business to another needs the business owner's approval. <!-- accepted call: learning across businesses -->
- Tend's builders write each capability — one action Tend can take, such as checking where a delivery is — and each business switches on the ones it wants. <!-- accepted call: capabilities -->
- Tend sets up a new business only when a set-up capability exists. Without one, Tend says set-up is not available. <!-- accepted call: onboarding -->

One earlier call was changed, not accepted as written: it seated the observer inside the situation worker. The observer runs alongside the parts instead, because it must notice a situation whose worker never wakes — a forgotten wait, for example — and a check inside the worker runs only when the worker does. <!-- changed call: the observer's seat; settled 2026-10-22: the open conflicts -->

The calls made while writing these files are listed in [the decisions register](../checking/decisions_register.md), parts 3 and 4.

## What stays provisional or deferred

Nothing in these decisions blocks the next stage. The values each business or market sets — limits per run, the status-check service's limits, wait limits, legal values — are set with each business's settings, or when Tend enters a market. They are listed in [the gap register](../checking/gap_register.md). <!-- later files: proposal limits; Level 2 failure: the numbers -->

How lessons are promoted stays **Provisional** (decision 11). The rules that rest on the business's memory and knowledge answers are Decided: on 2026-10-28 the project owner pointed to those answers as the answers. <!-- decision record 9; Level 2 memory: pending review -->
