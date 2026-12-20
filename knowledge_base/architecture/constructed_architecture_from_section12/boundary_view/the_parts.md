# The parts of Tend — what belongs together, and what does not

This file answers one question: what belongs together inside Tend, and what does not?

Tend is the software that keeps a business's operational problems moving. Each problem is one **situation**: one late parcel, one refund, one message to a possible customer. <!-- A1 -->

Tend is built from ten **parts**. For each part, this file says:
- **What it is:** its job, in one line.
- **What it does:** the responsibilities it carries.
- **What it owns:** the records it keeps, and the kinds of change it may write.
- **What it may decide.**
- **What lies outside it:** what it never does, and who does that instead.
- **What would make it change:** the kind of new need that would mean changing this part.
- **Why it stays separate:** why it is not merged with the part next to it.
- **When it is down:** what happens if it cannot be reached.

The full list of Tend's responsibilities is in [the summary of responsibilities](../responsibility_view/responsibilities_at_a_glance.md). Why each choice was made is in [the decisions file](../decision_view/the_decisions.md).

Each rule here has one of these statuses:
- **Decided:** the project owner — the person designing Tend, not the business owner — said yes. On 2026-10-22 the project owner accepted every recommendation this design had made, and asked for the smaller questions inside them to be settled in the way that best fits; those points are Decided, and points settled that day say so. A rule marked as "the design's reading" was worked out from its sources rather than found written down; it is Decided too. <!-- decided by the owner, 2026-10-22 -->
- **Provisional:** a working choice that carries a condition for reopening it.
- **Rejected:** turned down on purpose, with the reason kept.
- **Deferred:** a value or a detail left, on purpose, to a later stage — **deferred to configuration** (each business or market sets it), **deferred to Level 3** (the stage that chooses the technology), or **deferred to implementation** (whoever builds it). The rule around it is Decided.

Two earlier status words, **To confirm** (written down, but not yet agreed by the project owner) and **Open** (no answer yet), are no longer used: since 2026-10-22, no rule here carries either.

**Updated 2026-10-28.** The project owner replaced the part called "memory" with **memory and knowledge**. Those points are Decided. <!-- decided by the owner, 2026-10-28: memory and knowledge -->
- It runs beside every loop.
- Before each part of each loop runs, it hands that part a **package**: knowledge to use, or an explicit empty answer.
- It creates and maintains the links between situations.
- It keeps skills and procedures.
- An outreach has a central situation.

A rule with no status word next to it is **Decided**: it has a source the project owner accepted. Every rule that is not Decided carries its word where it appears. In this file, "the business owner" means the person who runs the business Tend serves.

<!-- Every rule below carries its code in a hidden note. Its meaning, source, and status sit in code_index.md in this folder. -->

## Words used in this file

- A **version** is one saved state of a situation, after a change. An old version is never changed. <!-- HC-1 -->
- A **notice** is a short internal signal that a new version exists. People never see it. A **message** is what a person sends or receives. <!-- Section 7: the change channel -->
- An **arrival** is anything that comes into Tend from outside: a customer's message, an outside system's answer, a platform's news. The intake step saves each one as a new version. <!-- decided 2026-10-22: the status-check answer -->
- A situation's **state** is running (Tend is working on it), waiting (paused until a named thing happens), blocked (no safe step is left, and no one is left to escalate to), or completed (closed). <!-- states: liveness; Section 8: the states table -->
- A **wait** is a pause on a situation until one named thing happens. The **book of waits** lists every wait that may outlast its run, and what will end it. A **time signal** is the alarm set for one wait's due time. <!-- HC-3; decided 2026-10-22: the book of waits -->
- A **claim** is one statement from one source, with a time. <!-- E1 -->
- **The AI** suggests the next step. **Fixed code** is code that always makes the same check. The AI never decides alone. <!-- Level 2 security: the spine -->
- The **permission check** is the fixed check before every step that changes anything outside Tend, or reveals information. It answers Allow, Deny, or "a person must approve first". It reads the **trusted permission store**, the one place where the business's permissions are kept. <!-- T2; AC-4 -->
- A **grant** is a range of steps a business allows Tend to take. <!-- T3 -->
- The **configurator** is the person who sets the business up: the business owner, or someone the business owner names. <!-- G7 -->
- A **member** is a person who works for the business, proved by the sign-in provider the business uses (the outside service that checks who a person is when they sign in). Customers and partners are not members. <!-- decided 2026-10-22: identity and permission -->
- A **capability** is one action the business has switched on, such as checking where a delivery is. <!-- P1 -->
- A **run** is one pass of the situation worker over one situation. <!-- S1 -->
- A **channel** is one way of reaching a person: WhatsApp, email, Telegram, or the website chat. <!-- L1 -->
- A **link** is a recorded connection between two situations, such as two problems on the same order. Memory and knowledge decides links, and the Situation Registrar stores them. <!-- A3; A15 -->
- A **package** is what memory and knowledge hands a part of a loop before that part runs: knowledge to use, or an explicit empty answer. <!-- N19 -->
- To **escalate** is to pass work to the next person on the business's own list, when it is not done. <!-- J5 -->
- **Compliance settings** are the business's legal and platform rules for each country or region it works in. <!-- Section 7 additions: compliance settings -->
- A **design reading** (written "the design's reading") is something the design inferred where nobody had written a rule. It is not the conversation manager's reading of an arrival. The project owner accepted every design reading in this file on 2026-10-22. <!-- change drivers: situation registrar -->
- Tend's **product loop** is four loops, each made of **stages**: the **arrival loop** (the conversation manager: intake, understanding the arrival, routing), the **situation loop** (the situation worker: understanding the situation, gathering, weighing evidence, deciding, acting), the **update loop** (the conversation manager's update decision), and the **message loop** (the communication layer). A stage is a component of a loop, not a part: it runs inside one of the ten parts. Any stage may be passed when it has nothing to do, or end the loop when its finding makes the rest pointless; fixed code chooses. (Added 2026-10-29; the Level 2 page is [how Tend's product loop works](../../../Level%202/the_product_loop/how_does_the_product_loop_work.md).) <!-- PL-1 -->
- The **understanding artifact** is what understanding the arrival writes before anything acts on an arrival: each ask and whether it is about the business; what each refers to, with time words turned into dates; the sender's claims; what is unknown; what Tend already holds that answers it; and where each ask fits. It is an interpretation, saved with the arrival, never a conclusion. Until later on 2026-10-29 it was called the **reading**; the status label "the design's reading" is a different thing. <!-- PL-3 -->
- A step's **boundary** is the set of records it may be shown to act on, set by fixed code: for understanding the arrival (and so routing), the sender's own records; for the worker, its own situation in full, and other situations' typed fields where the worker view rule allows. The business's own knowledge (events, words, procedures, lessons) is not limited by it. A person's **view** is what that person may see, and so what they may be told. (Added 2026-10-29.)

## What a part is

A part is a group of work that: <!-- Section 7: what a part is -->
- does one job;
- writes one kind of change, or a small set of kinds;
- can be changed, run, and fixed together.

A part is not justified by its name, its storage, or the servers it runs on. <!-- Section 7: what a part is -->

A group of work is its own part when it is a whole job that one part can carry from start to finish, and any smaller piece could not finish its job alone. <!-- Section 7 additions: smallest complete problem -->

A part's name is only a label. Its meaning is the line under "What it is". For example, "tool layer" means "the only way Tend calls an outside system". <!-- method: names are labels -->

This file says what each part does. It does not say what software builds it; that is chosen later. <!-- method: logical, not technical -->

## The ten parts at a glance

| Part | Its job | What it must never do |
|---|---|---|
| Situation Registrar | Keeps each problem's saved history as a list of versions, with the book of waits; sends every notice; keeps the business register, and each person's file and addresses; writes what other parts decide about them | Decide or judge anything; rewrite an old version |
| Situation worker | Works one problem through the situation loop (understanding, gathering, weighing evidence, deciding, acting), and writes what Tend concludes | Send a message; set a situation to completed |
| Conversation manager | Takes each arrival and understands it (its one AI stage); answers it, keeps it, or places it on the right problem by fixed code; decides whether a person should hear an update; sets completed | Decide the next step for the problem |
| Communication layer | Shapes, checks, sends, and records each message; keeps the consent records | Decide what to say |
| Tool layer | The only way Tend calls an outside system, such as a payment provider, a shipping system, or a messaging channel | Repeat a step that cannot be undone when its result is unknown |
| Status-check service | Waits on an outside system while the work goes on | Decide anything about a situation |
| Memory and knowledge | Runs beside every loop and hands each stage that reasons a package before it runs; finds knowledge; creates and maintains links; keeps skills, procedures and learned knowledge; learns | Decide anything; change a rule, a permission, or a setting |
| Owner view | The screens people open, built from the records when asked | Write anything |
| Configuration | The business's settings, permissions, and members, written only by the configurator's fixed tools | Be written by anyone else |
| Improvement | Learns from saved records of past runs, to improve the product | Change a business rule |

<!-- Section 11 §5: the parts table; Section 7: the parts table; decided 2026-10-22: the book of waits; decided 2026-10-22: consent records; decided 2026-10-22: identity and permission -->

The last column is the short version of "What lies outside it" in each part below.

The conversation manager holds the intake step, its arrival and update loops, and the communication layer. The situation worker is a separate part, outside the conversation manager.
- The situation worker and the communication layer are parts of their own, with their own jobs and rules, so they are counted among the ten.
- The **intake step** is the fixed step inside the conversation manager that reads each new arrival first. It is not counted among the ten.

The tool layer is outside the conversation manager. <!-- decided by the owner, 2026-10-10: what the conversation manager contains -->

The Situation Registrar holds the history and delivers the notices, and decides nothing. The other nine decide or act. <!-- Section 11 §5: the parts table -->

The intake step and the situation worker never call each other directly. One writes a version of the situation; its notice wakes the other, which reads it. The Situation Registrar, and its notices, are the only connection between them. <!-- Section 7: the parts never call each other -->

The worker reaches outside systems only through the tool layer. The tool layer returns what it found to the worker as evidence. <!-- IB-7 -->

For example, Meera, a customer of the business, writes "Where is my parcel?":
1. The conversation manager matches her message to her open parcel situation, and saves it there as a new version. The Situation Registrar then sends a notice.
2. The notice wakes the situation worker. It decides to ask the carrier, the delivery company. The permission check says Allow, and the tool layer asks. The carrier answers "out for delivery, due Tuesday". The worker saves that answer as a new version.
3. That version's notice wakes the conversation manager. It decides Meera should hear this now, because she asked and the answer is in.
4. The communication layer runs its send check — its check before each message goes out — sends Meera "Your parcel is out for delivery, due Tuesday", and records what it sent.

<!-- Section 7: how the two parts work together -->

## 1. The Situation Registrar

Older files call this part the situation record.

**What it is.** Each problem's saved history, kept as a list of versions, and the door every write to a situation passes through. <!-- Section 11 §5: the parts table; decided by the owner, 2026-11-04: the registrar -->

**What it does.**
- It keeps each problem as one record, with its whole history. Each version can be read on its own. <!-- A1 -->
- It sends every notice, by a fixed table, and tries again until each is delivered.
- It keeps the business register (every link, every situation and person ever created, and the situations carrying each number), and each person's file and addresses. <!-- decided by the owner, 2026-12-05: data as classes -->
- It writes the links, splits and merges other parts decide.

<!-- decided by the owner, 2026-11-04: the registrar -->

**What it owns.** The versions of each situation, its outcome when it closes — one of the eight endings listed in [the situation file](../responsibility_view/the_situation.md) — and its state; the business register, with its links; the person files and address entries; the notices not yet delivered. <!-- A1; A3; states: liveness; decided by the owner, 2026-11-04: the registrar -->

It also keeps the **book of waits**: every open wait that may outlast its run, across a business's situations. A wait that begins and ends inside one run is not written there; any wait that may outlast the run is. A wait is saved with its situation's version. The business-wide list is a copy in memory and knowledge's business index, updated a moment later, and can be rebuilt from the situations. <!-- decided 2026-10-22: the book of waits; decided by the owner, 2026-11-04: the registrar; decided by the owner, 2026-12-05: data as classes -->

**What it may decide.** Nothing. It refuses only what a fixed table can answer: a wrong shape, an out-of-date version, an author who may not make that change, or a missing partner such as a closure with no outcome. It never asks why. <!-- Section 8: two writers, one record; decided by the owner, 2026-11-04: the registrar -->

**What lies outside it.** It never rewrites an old version. A correction is a new version, and the old one stays as history. <!-- HC-1 -->

It never becomes the truth about another system's facts. The carrier's tracking data stays with the carrier; the record keeps what Tend was told, with its source and time. <!-- Level 1: does not own other systems' facts; E1 -->

It never sets a wait's alarm. The situation worker sets each time signal. It never takes a write from outside Tend: outside events pass the intake step or the tool layer first. <!-- decided 2026-10-22: the book of waits; Section 7: HC-2; decided by the owner, 2026-11-04: the registrar -->

**What would make it change.** The business needs the record to remember a kind of fact about a problem that it has no place for today, such as a new kind of claim, or a new part needs to hear about a kind of change. This is the design's reading. <!-- change drivers: situation registrar; decided by the owner, 2026-11-04: the registrar -->

**Why it stays separate.** The conversation manager, the situation worker and memory and knowledge all write through it, and each part's news reaches the others through it. So it belongs to none of them alone. <!-- Section 8: two writers, one record; Section 7: the parts never call each other; decided by the owner, 2026-11-04: the registrar -->

**When it is down.** No step is taken that cannot be saved. Arrivals are held where they came in until they can be saved; nothing is sent; no decision is made. When work is interrupted — by a crash, a restart, or an update to Tend — each situation is rebuilt from its newest saved version and continues; it does not start over. Every time signal is set again from the book of waits. <!-- H6; settled 2026-10-22: part outages -->

## 2. The situation worker

**What it is.** The part that works one situation: it runs the situation loop, and writes what Tend concludes. <!-- Section 7: the parts table; PL-1 -->

**What it does.** The situation loop's stages, each run only when it has something to do: understanding what a change adds; gathering, by an information plan that reads and asks people only for information; weighing evidence, in fixed code; deciding the next step; acting, in fixed code. Also keeping work alive over time, bringing people in, arranging meetings and contacting partners, and handling failure. <!-- Section 7: the parts table, worker rules; PL-11; PL-12; PL-13; PL-14; PL-15 -->

**What it owns.** It writes: <!-- Section 7 writer table: who writes what -->
- its understanding of new content, and the information plan; <!-- C10; PL-12 -->
- gathered facts and claims, conflicts, and corrections;
- the next step, and what should be said;
- waits, each with its entry in the book of waits;
- the wait a tool declares — states in its result, in a fixed form: what is awaited, from whom, and what ends it — when it hands work to the status-check service. The worker's fixed code saves it at once, in the same version as the step that was started, before the AI is told. Each wait records who declared it; <!-- decided 2026-10-22: the wait a tool declares; settled 2026-10-22: one version for a step and its wait -->
- outcomes, and the record that the work is resolved;
- work for a person;
- a claim it decides to send to another situation, which its fixed code hands to intake as an arrival there. <!-- IB-16 --> It moves a situation between running, waiting, and blocked. It reopens a situation only when its closure was wrong. <!-- Section 8: the states table -->

It also sets each wait's time signal. When the signal fires, it comes straight back to the worker for that situation. <!-- decided 2026-10-22: the book of waits; decision record 2 -->

**What it may decide.** <!-- Section 7 additions: run steps; A15; IB-16; F7; F8 -->
- The next step, inside the rules and grants the business sets.
- Whether a run has made enough progress to stop, and which stage runs next: fixed code, from what the stages wrote. <!-- PL-15 -->
- What a link means for its own situation. It no longer accepts or denies links; memory and knowledge creates them. <!-- A15 -->
- Whether to send a claim to another situation, within the per-pair send count. <!-- IB-16 -->
- It decides on the newest version, before every action, after memory and knowledge's package; deciding is checking the work against what was first asked. <!-- F7; F8; N19 -->
- What an outside system's answer means, using the fixed code of the tool that declared the wait. <!-- decided 2026-10-22: the status-check answer -->

**What lies outside it.**
- It never sends a message. The conversation manager decides whether to tell; the communication layer sends. <!-- Section 10: the worker never sends -->
- It never sets a situation to completed. The conversation manager does. <!-- decided by the owner, 2026-10-12: completed -->
- It never calls an outside system itself. The tool layer does. <!-- Section 7: tool layer -->
- It never approves its own step. Fixed code checks permission. <!-- Level 2 security: three invariants -->

**What would make it change.** The business changes how its work is handled: a policy, such as the limit for refunds without a person, or how long Tend waits for a carrier. Or a new kind of situation appears. This is the design's reading. <!-- change drivers: situation worker -->

**Why it stays separate from the intake step.** The intake step reads each arrival first. The worker decides the next step. They change for different reasons: new channels change the intake step, and the business's way of working changes the worker. <!-- Section 7 archive: rejected alternatives -->

**Rejected:** the intake step as the only writer of a situation. <!-- Section 7 archive: rejected alternatives -->

Deciding the next step and sending a message are separate jobs. So the part that decides the next step never sends. <!-- method: decide and send are separate; Section 10: the worker never sends -->

**When it is down.** Its waits stay in the record and in the book. The conversation manager keeps saving arrivals; their notices wait. When the worker is back, it reads each situation's newest version, and every time signal is set again from the book; one whose due time passed while the worker was down wakes it at once. A worker that crashes mid-run continues the work from the newest saved version; it does not start over. <!-- H6; settled 2026-10-22: part outages -->

## 3. The conversation manager

**What it is.** The part that reacts when something happens — a new arrival, a change, or a timer — and decides whether people should hear an update. It holds the intake step, its arrival and update loops, and the communication layer. The situation worker is a separate part. <!-- Section 7: the parts table; decided by the owner, 2026-10-10: what the conversation manager contains -->

**What it does.** Its two loops (since 2026-10-29):
- **The arrival loop:**
  - intake;
  - understanding the arrival, its one AI stage, which writes the understanding artifact;
  - the arrival's ending, chosen by fixed code: reply, nothing to do, answered from what Tend holds, hold and ask, or routed;
  - routing, fixed code that carries the artifact out;
  - the reply decision.
- **The update loop:** deciding whether a change is worth telling a person.

Also recording what came in, and setting a situation to completed. <!-- Section 7: the parts table; Section 7 writer table: who writes what; PL-3; PL-5; PL-6; PL-8; PL-16 -->

**What it owns.** <!-- Section 7 writer table: who writes what; IB-16; IB-17 -->
- The first version of each new situation, written at intake, with what came in.
- Each arrival: each incoming message, each person's answer, and each outside system's answer, such as the status-check service's. It saves each as a new version. With each arrival that carries words, it saves its understanding artifact, written before anything acts on the arrival: an interpretation. It draws no conclusion from any arrival. <!-- decided 2026-10-22: the status-check answer; Section 7: HC-2; C8; IB-21 -->
- Whether an update is worth telling, and each reply decision, saved with its arrival. <!-- PL-8 -->
- Each arrival that is not about the business, or has nothing to do, kept in the person's message history with its understanding artifact; no situation is started for it. <!-- PL-7 -->
- Each claim one situation's worker sends to another, saved as an arrival there. <!-- IB-16 -->
- In an outreach, each person's update, saved as an arrival on the central situation. <!-- IB-17 -->
- Completed.
- After a platform rule changes, one version in each situation with a step pending on that channel. <!-- decided 2026-10-22: platform rule wake -->

**What it may decide.** <!-- Section 8: routing outcomes; decided: the update decision; decided by the owner, 2026-10-12: completed; Section 8: the states table -->
- What an arrival means: understanding the arrival writes it first, with the business's meanings of its words in front of it. <!-- C7; C8; PL-3 -->
- Where each ask fits, among the situations presented to understanding; the wider look, when needed, chooses among a small set memory and knowledge narrowed by what understanding resolved. Routing, fixed code, carries the fit out; "cannot tell" asks the sender; it never guesses. One arrival loop per person runs at a time, keyed by the person ID. <!-- N20; N37; B10; IB-22; PL-4; PL-6 -->
- Whether to answer an arrival at once: a reply to one that is not about the business (saying nothing about the business), or an answer from what Tend holds (a current claim in the sender's own situation, or a configured fact). <!-- PL-8; PL-9; PL-10 --> An outside system's answer names the wait it answers, and the intake step reads the book of waits to find it. <!-- decided 2026-10-22: the status-check answer -->
- Whether an update is worth telling the person. This is the **update decision**.
- Which business an arrival belongs to, and who sent it: fixed once, at intake, from what can be checked. A sign-in proves a person; a channel bound to a member proves only the channel. <!-- AC-1; decided 2026-10-22: identity and permission -->
- That a situation is completed, once no wait is still running and the last message has gone out.
- That a blocked situation is completed, when the business stops it. The reason is shown.
- Which situations to wake after a platform rule changes: those with a step pending on that channel, read from the book of waits. Many wakes are released at a steady pace. <!-- decided 2026-10-22: platform rule wake; settled 2026-10-22: steady pace -->

**What lies outside it.** It never decides the next step for a problem; the situation worker does. It never sets waiting or blocked. It never writes a conclusion. <!-- Section 11 §5: the parts table; Section 8: the states table; Section 7: HC-2 -->

**What would make it change.** A new channel, a new way something can arrive, or a change in when a person should hear an update. This is the design's reading. <!-- change drivers: conversation manager -->

**Why it stays separate.** Every arrival and every message out passes through it. Keeping its job narrow keeps that path short, and lets its effort follow the arrival:
- it understands each arrival;
- it answers what needs no situation, and places the rest by fixed code;
- it leaves the reasoning about a situation to the worker.

It writes what an arrival means, never what Tend concludes. (Corrected 2026-10-29: this said "it records and routes", which dropped the understanding Level 2 gives it at entry.) <!-- Section 7 archive: conversation manager record; HC-2; C7 -->

**When it is down.** Incoming messages are held. Nothing is sent. <!-- Section 7: failure and unavailability -->

## 4. The communication layer

**What it is.** The part that shapes, checks, sends, and records each message. <!-- Section 7: the parts table -->

**What it does.** Saying the right thing to the right person, after the worker has written what should be said and the conversation manager has decided to tell. Following each channel's rules. Keeping each business's consent records. <!-- Section 7: the parts table; decided 2026-10-22: consent records -->

**What it owns.** <!-- Section 7 writer table: who writes what -->
- Its own record of what was sent: the message, the reason, the evidence used, the next responsibility, the wait, and the result. A delivery receipt is recorded there too. This record is not a version of the situation. Its save is announced like any other, naming the situation, so the situation's history can be read with it. <!-- Section 7: the sent record, two readings -->
- Each channel's rule record. The product team updates it, through a fixed tool. <!-- L1 -->
- The **consent records**, written only by its fixed consent code: one list per business, by contact point and kind of message, each entry with its evidence. Entries come from an opt-in or opt-out that arrives, from an opt-in the business collected in its own systems, and from a platform's own signal. <!-- decided 2026-10-22: consent records; settled 2026-10-22: consent fields -->

**What it may decide.** <!-- L3; Section 8: the send check -->
- Which channel to use, by the channel rules. A reply stays on its channel while that channel's window is open: an email is answered by email. A new message uses the first channel that is available and allowed.
- Whether a message may be sent. This is the **send check**:
  1. the decision to send is saved;
  2. the permission check says Allow;
  3. the channel's rules are met, read fresh, with the consent records;
  4. the message holds only the details the person may see.

**What lies outside it.** It never decides what to say; the situation worker writes that. It never decides whether to tell; the conversation manager does. It sends through the tool layer, which makes every outside call and retries a failed send. <!-- Section 11 §5: the parts table; M4 -->

**What would make it change.** A new channel, a change in a messaging provider's rules, or a change in the law on consent to messages. This is the design's reading. <!-- change drivers: communication layer -->

**Why it stays separate from the situation worker.** The part that decides the next step never sends. A message goes out only with a saved decision to send, an Allow from the permission check, and the channel's rules met. <!-- method: decide and send are separate; IB-5 -->

**When it is down.** Nothing is sent. What should be said, and each decision to tell, stay saved. When it is back, each waiting message passes the send check again, against the newest version, rules, and consent; a message its situation has moved past is not sent, and the update decision is made again. <!-- settled 2026-10-22: part outages -->

## 5. The tool layer

**What it is.** The only way Tend calls an outside system: a payment provider, a shipping system, or a messaging channel. <!-- Section 7: the parts table; M4 -->

**What it does.** Making sure each call is allowed, as the place where the permission check runs before every call. Working through the business's own systems. Retrying a short failure. Making the status-check service's asks. <!-- Section 7: tool layer; decided 2026-10-22: the service calls through the tool layer -->

**What it owns.** <!-- Section 7: tool layer; Section 7: tool layer writes; Section 7 additions: connection codes -->
- The state of its tries for each call.
- The note of what it is about to do, written before a step that cannot be undone — before any money moves.
- The record of each important call it makes.
- Each business's connection codes, the password-like codes that open the business's systems. The AI never sees them.
- The approval step: when a person must approve first, the request goes through it. The AI never calls it. <!-- T7 -->
- Each tool's list of places it may reach. A place not on the list is refused. <!-- Section 7 additions: destinations -->

It writes no version of a situation. <!-- Section 8: the save protocol -->

**What it may decide.** <!-- Section 7: tool layer -->
- Whether a call may run, by the fixed permission check, reading the trusted permission store at that moment.
- Whether a short failure is retried, within a set limit.
- Whether a step that cannot be undone was already started, by checking the situation's saved starts and its own notes for an earlier attempt, before the new note is written. That check is not a permission check: a refund needs both. <!-- IB-8 -->

**What lies outside it.** <!-- Section 7: tool layer; Section 8: resend or new start -->
- It never decides the next step.
- It never writes the situation's record. What it returns is evidence; the situation worker decides what it means.
- It never repeats a step that cannot be undone on an unknown result. It first asks the other side for the result. Only if the result is still unknown, and the other side recognises the same reference, may it send the same request again with that reference. No other repeat is made.
- It asks an outside system for news at most five times for one wait, and only where it knows how fast that system usually answers. A business may set its own number. Then it hands the waiting to the status-check service, and its result declares the wait. <!-- M5; settled 2026-10-22: the five per wait; decided 2026-10-22: the wait a tool declares -->

**What would make it change.** A new outside system or capability, or an outside system that changes how it works. This is the design's reading. <!-- change drivers: tool layer -->

**Why it stays separate.** Every call to the outside world must pass one permission check, and one note of intent before money moves. Keeping all calls in one part keeps those checks in one place. This is the design's reading. <!-- closed item: tool layer reason -->

**Rejected:** a tool writing its result into the situation as truth. <!-- Section 7 archive: rejected alternatives -->

For example, Tend's refund for order 9912 goes to the payment provider. The tool layer checks permission, checks that no earlier refund was started, writes a note that the refund is about to go, and makes one call. The provider gives no final answer. The tool layer does not send it again. The refund tool asks for news a few times, then hands the waiting to the status-check service; its result declares the wait. The worker saves "refund started, result unknown" and the wait in one version, and only then is the AI told. <!-- IB-8; IB-10; IB-8: the record check; IB-11; decided 2026-10-22: the wait a tool declares -->

**When it is down.** If the tool layer is down, the situation worker does not save any change that depends on it. <!-- Section 7: failure and unavailability -->

## 6. The status-check service

**What it is.** The one place that waits on an outside system while the work goes on. <!-- decided by the owner, 2026-10-17 -->

**What it does.** It keeps work alive over time while an outside system is slow. It listens for news the outside system sends on its own. It also asks for news itself: a limited number of times, with a gap between asks, for a limited total time. <!-- decided by the owner, 2026-10-17 -->

It decides **when** to ask. The tool layer makes each ask, as the same tool's read-only status check, so every call out of Tend still passes one permission check and is recorded once. News an outside system sends on its own comes straight to the service; no call goes out. <!-- decided 2026-10-22: the service calls through the tool layer -->

**What it owns.** Nothing in any situation. When the answer comes, it sends it as an event, naming the wait it answers and the outside system's own reference. The intake step saves it as an arrival; the arrival's notice wakes the situation worker. The service's asking never wakes a situation; only its answer does. <!-- decided 2026-10-22: the status-check answer; construction record, entry 21: asking does not wake -->

It learns of each wait it must serve from that wait's notice, and reads the wait from the situation the notice names. It keeps its own **record of asks**: for each wait it serves, how many asks it has made and when it may ask next — like the tool layer's record of its tries. It is not a list of what situations wait for: it is never used to match an arrival, it is rebuilt from the book of waits after a restart, and it decides nothing about any situation. <!-- settled 2026-10-22: the service's own list -->

**What it may decide.** Nothing about any situation. It decides only when to ask, within its limits. <!-- Section 11 §5: the parts table; decided 2026-10-22: the service calls through the tool layer -->

**What lies outside it.** It never decides what an answer means; the situation worker does, using the fixed code of the tool that declared the wait. It never creates a wait; the tool declares it, and the worker saves it. When its asking runs out with no answer, the wait's own time signal wakes the worker, which declares the outcome as the failure rules say; the business's escalation path then runs. <!-- decided by the owner, 2026-10-17; decided 2026-10-22: the status-check answer; closed item: recheck timer -->

Its limits — how many asks, how far apart, for how long — are set for each outside system when its tool is added, within that system's published limits. A business may tighten them. <!-- settled 2026-10-22: the service's limits -->

**What would make it change.** How long outside systems take to give a final answer, and how they report it. This is the design's reading. <!-- change drivers: status-check service -->

**Why it stays separate.** It serves many situations at once, so the situation worker never has to stop and wait. <!-- decided 2026-10-09: the status-check service; decided by the owner, 2026-10-17 -->

For example, Tend's refund for order 9912 is waiting for the payment provider. The status-check service asks the provider for news through the tool layer, and listens for its notice. Two days later the provider says "refund 9912 paid". The service sends that as an event for the refund's wait. The intake step saves it; the worker wakes, reads it through the refund tool's code, records the refund as paid, and ends the wait.

**When it is down.** Waits stay in place inside their limits. Past a wait's limit, its time signal wakes the situation worker, which records a failure. <!-- Section 7: failure and unavailability; decided 2026-10-22: the book of waits -->

## 7. Memory and knowledge

**What it is.** The part that does context engineering for every part of Tend's work. It sees the whole of one business, and decides nothing. The project owner: "an agency within the agency", whose "main purpose is context engineering, not decision making". Knowledge is situations, skill files and business rules linked together, with reasoning over them. <!-- N18; N20; decided by the owner, 2026-10-28: memory and knowledge -->

**What it does.** <!-- N19; N22; N23; A15; N26; N27; N28 -->
- Runs on its own thread, beside the four loops. Before each stage that reasons, the loop hands it what the loop holds and waits for its package; the stages that are fixed code it observes, and does not serve. <!-- PL-17 -->
- Finds knowledge. Two fixed parts (the arrival loop's and the situation loop's), plus a small lookup for the communication layer, fetch records by exact values, with no AI. An AI part works out what else a step needs, and asks the retrieval capability, the piece that decides how to search:
  1. fixed code first limits the search: records to the step's boundary; the business's own knowledge from anywhere in the business, marked with who may be told it; and the values the step understood, as exact filters;
  2. it searches several ways at once, by exact values, keywords, meaning, and links;
  3. it combines and re-sorts the results;
  4. a final check in fixed code drops anything replaced, out of date, or not visible.
- Presents every candidate with what tells them apart, context with its record, and advice marked as advice.
- Creates and maintains the links between situations.
- Keeps skills and procedures, the product's and the business's, in object storage, versioned; presents the subset of the business's tools, MCP tools included, that each part needs.
- Learns, behind the loops: lessons, business words, business events, and subjects the worker established.
- Carries out an erasure the erasure tool has confirmed.

**What it owns.** <!-- Section 7: memory and knowledge -->
- Which situations are linked. It decides this, and the Situation Registrar stores the links.
- Learned items: lessons, business words, business events, learned subjects, and the candidates for settings it proposes. The business owns its knowledge.
- Skills and procedures, versioned.
- Its indexes, including the business index and message text, and its record of what it presented at each point. <!-- decided by the owner, 2026-12-05: data as classes -->
- Its own record of experience: what it presented, what was used, and what it learned.
- The templates that put together Tend's instructions for each step. Improvement may edit these, within set limits.

It writes nothing into a situation, except when it carries out a confirmed erasure. <!-- N33; U7 -->

**What it may decide.** What to look for, and how to arrange what it found. Nothing about the work: it never chooses between candidates, chooses the next step, or says a claim is true. Its links follow fixed rules: a shared number or incident code from records makes a link; a shared meaning alone stays unresolved until a signal. <!-- N20; A15 -->

**What lies outside it.** <!-- Section 7: memory and knowledge -->
- It never changes a business rule, a grant, an approval, a permission, an owner, a legal limit, or the line around a step that cannot be undone.
- It never sends a message, and never calls outside; the worker reaches the web, and memory and knowledge learns what the worker established. <!-- N28 -->
- It never applies a setting. It proposes; the configurator checks; only the configuration tools apply it.
- It never erases on its own; only the erasure tool's confirmation starts an erasure. <!-- U7 -->

**What would make it change.** A new kind of knowledge to keep, a better way to find things shown by evaluation, or a new loop that needs its packages. This is the design's reading. <!-- change drivers: memory and knowledge -->

**Why it stays separate.** A worker sees one situation, and the conversation manager one sender; neither may read the whole business. Something must see the whole business and help them both. Its knowledge also changes when the business's knowledge changes, not at every save. <!-- Section 7: memory and knowledge; Section 7 archive: memory record -->

**Rejected:** memory and knowledge inside the situation worker. <!-- Section 7 archive: memory record -->

**Rejected:** one part that serves knowledge and another that learns, because both would own the same knowledge. <!-- Section 7 archive: memory record -->

**Rejected (2026-10-28):** memory and knowledge as only a tool a step calls when it chooses to. The project owner: it is "a part of the harness itself that runs parallel to the loop". A step can still ask it questions, in its written reasoning. <!-- decided by the owner, 2026-10-28: memory and knowledge -->

**When it is down.** If no package arrives, the loop waits a set time, then the step goes to a person. For routing, that person is the one the business named to place arrivals Tend could not place. If only its AI part fails, the package carries the fixed items, and the step goes on. Missing knowledge never stops a decision; the worker treats the gap as something to gather, or as "Tend cannot know this here". <!-- N31; settled 2026-10-22: memory unreachable -->

## 8. Configuration

**What it is.** The business's settings, permissions, and members, written only by the configurator's fixed tools. <!-- Section 7: configuration; decided 2026-10-22: identity and permission -->

**What it does.** Holding the business's settings, and handling change. It is the only writer of the trusted permission store. <!-- Section 7: configuration; AC-4 -->

**What it owns.** <!-- Section 7: configuration -->
- Grants, written only by the configurator's fixed tools.
- **Membership:** which proved people are members of this business, with which roles. A person who works for two businesses has two memberships, one in each. <!-- decided 2026-10-22: identity and permission -->
- **Channel bindings:** a member's WhatsApp, Telegram, or email, tied to their membership. A binding is made only while the member is signed in, through a one-time link sent to that handle. It keeps its evidence and a date to review it. A changed WhatsApp identifier suspends it until it is proved again; moving it to another person needs the configurator. <!-- decided 2026-10-22: identity and permission; settled 2026-10-22: changed bindings -->
- The business's settings, each with a fixed shape and its own check, not free text.
- The rules that check each setting.
- The life of each new capability, in order: requested; evaluated; written; given its contract (its limits, failure behaviour, and whether it can be undone); checked; tested; switched on; watched; retired.
- The life of each business policy, in order: drafted; checked; switched on; versioned; replaced or expired; retired.
- The business's compliance settings, for each market. <!-- Section 7 additions: compliance settings -->

**What it may decide.** Whether a proposed setting passes its check, before it is applied. When a change reaches open situations: <!-- Section 7: configuration; Q3 -->
- a business policy is fixed when a situation opens; a change reaches an open situation only when the business owner chooses to move that situation to the new version;
- when an outside platform, such as WhatsApp, changes its rules, every open situation meets the new rule before it next acts; the conversation manager, not configuration, wakes the affected ones (see the conversation manager above); <!-- decided 2026-10-22: platform rule wake -->
- a change to a business setting does not wake open situations.

**What lies outside it.** No AI, no background program, and no part of memory and knowledge may change a grant or a membership. The configurator may not hand its power to another person, until the business's own written answers settle whether it can. <!-- Section 7: configuration -->

The configurator is a member whose role is configurator. Every configurator action needs a fresh sign-in through the sign-in provider: within the last 15 minutes, unless the business has set less. <!-- decided 2026-10-22: identity and permission; settled 2026-10-22: fresh sign-in -->

A missing or unsupported setting is shown as a gap, never refused silently. <!-- Q4 -->

A second person approves each change to compliance settings. <!-- accepted call: compliance settings -->

**What would make it change.** A new kind of setting, a new country's legal rules, or a new way of versioning a policy. This is the design's reading. <!-- change drivers: configuration -->

**Why it stays separate.** If the AI could change a grant, it could give itself permission to send a refund. One writer, through fixed tools, keeps the permission store trusted. <!-- AC-4; Section 7: configuration -->

**When it is down.** A copy kept for speed can never allow a step. The safe result is to refuse or hold the step, with the reason, until the trusted store is back. The settings already in force stay safe. When the store is back, each held step is checked again from the start, against the live store; nothing held during the outage runs on an earlier answer. <!-- scratch: configuration unavailable; AC-4; settled 2026-10-22: access after the store returns -->

## 9. The owner view

**What it is.** The screens people open — for the business owner, the administrator, and the product team — built from the saved records when asked. <!-- Section 7: the parts table -->

**What it does.** Showing the work to the people who need it, and explaining a step at each person's depth. It reads the book of waits to show what each situation is waiting for. <!-- O1; O4; decided 2026-10-22: the book of waits -->

**What it owns.** Nothing. It writes nothing. <!-- Section 8: the save protocol -->

**What it may decide.** Nothing about the business's work. Each person's role decides what they see. <!-- T11 -->

**What it shows without being opened.** Four kinds of news reach the business owner without waiting to be found: a decision only the business owner can make; a deadline or notice that puts the business at risk; an escalation that has gone past everyone assigned; and a change that alters the business's next decision. <!-- O3 -->

On the product team's screens, personal details are hidden. <!-- recorded earlier: masked prompts -->

**What lies outside it.** It never writes to a situation. It never sends a message to a customer. <!-- Section 8: the save protocol; Section 7 archive: owner view record -->

**What would make it change.** The business owner asks for a screen that does not exist yet, such as a list of every refund waiting on a payment provider. This is the design's reading. <!-- change drivers: owner view -->

**Why it stays separate from the conversation manager.** Showing the work and carrying messages are different jobs. <!-- Section 7 archive: owner view record -->

**Rejected:** the owner view inside the conversation manager. <!-- Section 7 archive: owner view record -->

**When it is down.** The records are not affected. The business owner's attention may be delayed. Each business sets how long a delay it accepts. <!-- Section 7: failure and unavailability; Section 7: owner view lag -->

## 10. Improvement

**What it is.** How the product team makes Tend behave better for every business, from checked records of past runs. <!-- Section 7: improvement -->

**What it does.** Improving the product. <!-- Section 7: improvement -->

**What it owns.** Proposed changes to the instruction templates that memory and knowledge keeps, within the limits memory and knowledge sets. The records of past runs it learns from are kept apart from memory and knowledge. <!-- Section 7: improvement -->

**What it may decide.** Nothing about any one business's work. A change is accepted only after fixed checks, reference cases, and a review. <!-- Section 7: improvement; Level 2 prompt constitution: the optimiser gates -->

**What lies outside it.** It never writes one business's rule into the instructions used for every business. It never changes a business rule. It never changes a tool's description or Tend's core rules; people change those, through the product team. <!-- Section 7: improvement; Section 7 additions: optimiser limits -->

**What would make it change.** A pattern across many past runs shows Tend making the same mistake at one step, and the product team changes how it learns from that. This is the design's reading. <!-- change drivers: improvement -->

**Why it stays separate from memory and knowledge.** Both read the same records of past runs, but they produce different things. Memory and knowledge keeps one business's knowledge. Improvement changes the product's behaviour for every business. A lesson from one business's refunds, applied to every business, would change how every business is treated. <!-- Section 7 archive: improvement record; N15 -->

**When it is down.** It cannot change how Tend behaves now, any business's knowledge, any situation, or any permission. The records of past runs stay available, so it can catch up later. <!-- scratch: improvement unavailable -->

## Two things that are not parts

### The observer

The observer watches Tend itself. Its checks:
- the AI and channel providers are working;
- a fixed reference case still runs without its steps drifting or a check being skipped;
- a sample of closed situations shows none closed with a question that has no ending, and no claim told to a customer without evidence;
- how often Tend had to answer "Tend cannot know this here";
- no wait has passed its due time with no wake reaching its worker;
- alerts on spikes in refusals, messages sent, or cost; on any access across businesses; and on outgoing traffic to any outside service not on the approved list.

The full list, with the rules each guards, is in [the rules that always hold](../constraint_view/the_rules_that_always_hold.md). It reports what it finds as a notice, like everything else, and never acts on it. <!-- Section 7: the observer; IA-19; decided 2026-10-22: the book of waits -->

It is a regular check that runs alongside the parts. It is not a part of its own, and it does not sit inside the situation worker: it must notice a situation whose worker never wakes, such as a forgotten wait, and a check inside the worker runs only when the worker does. <!-- Section 7: the observer; changed call: the observer's seat -->

### The fixed code around the AI

The fixed code that runs every step and checks every suggestion is not a separate part. Each part is built with it. The permission check runs in the tool layer and the communication layer. The trusted permission store it reads is written only by configuration. The full rules are in [the file on the rules that check every step](../responsibility_view/harness_and_compliance.md). <!-- Section 9: no new boundary for dimensions; Section 7: tool layer; AC-4 -->

Time, failure, and security are not parts either. Each one touches every part, so none gets a part of its own. For example, a refund must pass the permission check whichever part starts it. Watching Tend is the observer, described above. <!-- Section 9: no new boundary for dimensions -->

## Which part owns each responsibility

| Responsibility | Owning part |
|---|---|
| 1. One record per problem | Situation Registrar; the conversation manager sets completed |
| 2. Routing | Conversation manager: routing, fixed code that carries out the understanding artifact |
| 3. Understanding | Conversation manager: understanding the arrival, its one AI stage; situation worker: understanding the situation, when there is something new to place |
| 4. Gathering | Situation worker's gathering stage, by its information plan, through the tool layer and memory and knowledge's retrieval |
| 5. Weighing evidence | Situation worker's weighing stage: fixed code treating conflicts by the business's rules |
| 6. Choosing the next step | Situation worker's deciding stage |
| 7. Permission | The fixed check in the tool layer and the communication layer; configuration writes its store, its memberships, and its channel bindings |
| 8. Time and waiting | Situation worker writes every wait, including those a tool declares, and sets each time signal; the book of waits is kept by the Situation Registrar; the status-check service waits on outside systems |
| 9. People | Situation worker creates the work; the communication layer sends it; the conversation manager records the answer |
| 10. Meetings and partners | Situation worker; the communication layer contacts the partner |
| 11. Communicating | Conversation manager decides whether to tell; communication layer sends |
| 12. Channels | Communication layer, including the consent records; the conversation manager wakes the affected situations after a platform rule change |
| 13. Failure and recovery | Situation worker declares it; tool layer retries transient failures |
| 14. Memory and knowledge | Memory and knowledge |
| 15. Settings and change | Configuration |
| 16. Improving the product | Improvement |
| 17. The business view | Owner view |
| 18. Recording and explaining each step | The part that takes a step writes its record; the owner view explains it at each person's depth |
| 19. Watching Tend | The observer, which runs alongside the parts |
| 20. The business's systems | Tool layer |
| 21. The fixed code around the AI | Every part's fixed code |
| 22. Keeping each business's data apart, and the law | Every part's fixed code; configuration holds the compliance settings |

<!-- Section 7: the parts table; Section 7 writer table: who writes what; O7; O4; decided by the owner, 2026-10-22 -->

## What Tend as a whole does not own

Tend does not: <!-- Level 1: what Tend does not own -->
- define how a business operates, or create its policies;
- decide the business's strategy: who the ideal customer is, which market to target, what to offer, or at what price;
- decide who owns the business;
- replace the business's existing systems, or become the record of another system's facts — it may read and use that information, but the business's system stays its source;
- need to find sales leads as a core job; a business may use an outside service for that;
- invent missing information, or ignore conflicting information;
- override the business's approvals, or replace a judgment the business requires a person to make;
- check who a person is; the business's sign-in provider does that;
- own a person's lasting identity; it uses the identities the business and its identity systems provide;
- carry messages itself; it sends and receives through the communication platforms;
- control outside services, or treat an outside agent's output as truth, permission, or an instruction;
- decide how an outside partner does its work;
- give a partner the full record of a customer or the business.

Who is in charge of each of these instead, and how Tend works with them, is in [the non-responsibilities register](../checking/non_responsibilities_register.md). <!-- settled 2026-10-22: the full refusal list -->

## What was considered and turned down

Each of these was weighed and turned down on purpose: <!-- Section 7 archive: rejected alternatives -->
- **Rejected:** the AI's conversation as the truth of a situation. A later run could not read it safely, and it could not be audited.
- **Rejected:** a timer that sends a message directly. It would skip understanding, the permission check, and the channel rules.
- **Rejected:** one fixed pipeline for every message, the harness study's first-draft loops: the same effort for "hi" and for intricate work. Replaced on 2026-10-29 by the product loop. <!-- PL-1; PL-2 -->
- **Rejected:** each stage of the product loop as a part of its own. A stage is a component of a loop; it owns no record, and runs inside one of these ten parts. This keeps the rejection below of one part for each group of responsibilities. <!-- PL-1 -->
- **Rejected:** the intake step as the only writer of a situation. It would join reading messages with deciding the next step.
- **Rejected:** a tool writing its result into the situation as truth. A tool returns evidence; the situation worker decides what it means.
- **Rejected:** one part for each group of responsibilities. That would make many small parts that must constantly coordinate.
- **Rejected:** a second writer of a situation's conclusions. A reply and the cancelling of the wait it answers must be saved together, in one version, by one writer.
- **Rejected (2026-11-04):** each writer sending its own notices. A writer that dies right after saving could not try again, and every writer would have to know who listens. <!-- decided by the owner, 2026-11-04: the registrar -->
- **Rejected:** a separate timekeeper part to hold the book of waits, or the status-check service holding it. The book is data kept by the Situation Registrar. <!-- decided 2026-10-22: the book of waits -->
- **Rejected:** a separate part for consent. The communication layer keeps the consent records; a part of its own becomes the path only if Tend connects to a registered consent manager. <!-- decided 2026-10-22: consent records -->
- **Rejected:** a second way out of Tend for the status-check service. Its asks go through the tool layer. <!-- decided 2026-10-22: the service calls through the tool layer -->

Nothing about time, failure, growth, or security was found that needs a new part, or a split of an existing one. <!-- Section 9: no new boundary for dimensions -->

## Open questions, and what is set later

Nothing in this file is open. The values each business sets — such as the owner view's accepted delay, and the status-check service's limits for each outside system — are listed in [the gap register](../checking/gap_register.md). <!-- Section 7: owner view lag; settled 2026-10-22: the service's limits -->
