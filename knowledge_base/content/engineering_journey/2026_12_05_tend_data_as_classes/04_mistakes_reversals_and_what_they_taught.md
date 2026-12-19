# Mistakes, reversals, and what they taught

**What this file is.** It records every mistake and reversal on the way to deciding where Tend keeps its data, on 5 December 2026: yours, mine, the Cursor agent's, and the 4 November decision's. Each one says what was believed, what turned out to be true, and what was right underneath. It is a record, not the design. The design is decisions 43 to 47 in `knowledge_base/architecture/constructed_architecture_from_section12/decision_view/the_decisions.md`.

**Who is speaking.** "You" is Swaraj. "I" is the assistant you worked with in Claude Code. "The Cursor agent" is the agent in the chat before this one. Your messages and my replies are numbered in order: Message 1, Reply 1, and so on, up to Message 7; Reply 5 answers Messages 5 and 6 together. Bloom is a made-up clothing shop in Mumbai, a city in India, used in Tend's tests; Meera, Priya and Wei are its customers, Kabir is an employee, and Sunil and Farah are delivery contacts. "Lesson 1" is the lesson taught on 4 November, which guessed about 1 millisecond per read and 5 per save. **Words used here.**
- A **situation** is one business problem Tend handles, such as a refund. Each change to it is saved as a new **version**.
- The **Situation Registrar** saves every version, then sends a short internal signal, a **notice**, to each part that must react. **Memory and knowledge** is the part that puts the right facts in front of each step that reasons.
- A **Durable Object**, or DO, is a small program Cloudflare runs for Tend, with its own private SQLite database. It runs one request at a time, so requests wait in a **line**.
- **D1** is Cloudflare's database product. Underneath, each D1 database is a Durable Object running Cloudflare's code.
- The **registry** was a business-wide list of every situation, its people and its status, kept a moment behind. Since 5 December it no longer exists: the **business register** keeps links and every situation and person ever created, and memory and knowledge's **business index** keeps copies for finding.
- **Vectorize** is Cloudflare's store for **meaning vectors**: lists of numbers an AI model makes from a text, so texts with similar meanings can be found together.
- **Level 1**, **Level 2** and **Level 3** are your three levels of design. Level 1 frames Tend's problems. Level 2 decides how Tend solves them, before any technology. Level 3 chooses the technology.

Each idea is built from zero in `02_whose_code_sits_next_to_the_data.md`.

---

## 1. How the storage decision moved

```mermaid
flowchart TD
  S["September<br/>versions and the registry in one database<br/>one save writes both<br/>so the list never lags"] --> N["4 November<br/>each situation's versions in its own Durable Object<br/>a registry D1 per business, a moment behind<br/>a D1 each for configuration and learned knowledge"]
  N --> B["The break<br/>memory and knowledge promised its needed items never lag<br/>the registry that answers them now lagged<br/>Meera's second message could start a second situation"]
  B --> R2["Reply 2<br/>a person file per person<br/>a business directory behind, still D1"]
  R2 --> R3["Reply 3<br/>person files plus a full index<br/>the index split into lookup and text, still D1"]
  R3 --> D["5 December<br/>every store a Durable Object running Tend's own code<br/>one writer each, readers added by load<br/>what a person must see next is saved before their work ends"]
  D --> Y["Later on 5 December<br/>your YAGNI question, walked piece by piece<br/>business knowledge's file waits for measurement"]
```

**What 4 November got right.** Moving each situation's versions into its own Durable Object means no save in one situation ever waits for a save in another. An owner's campaign to 50,000 people runs in 50,000 separate lines. That part stands unchanged.

**What 4 November missed.** It checked every part that reads the business-wide list of waits, and found no harm in that list running a moment behind. It did not check the parts that read the registry. Memory and knowledge's file promised that the sender's open situations, read from the registry, "never lag". So the decision was sound for what it was checked against, and broke where the registrar meets a neighbour.

**The rule it bent.** 4 November said: "the save to the truth waits; everything derived does not." 5 December keeps that rule for everything except two writes: a person's own file, and a new number's row in the business register. The person's file is written before the work that caused the change ends. The number's row is written before the save that first records it counts as done.

**The book of waits has had three homes.** The book of waits is Tend's record of open waits: for a customer's reply, a carrier's answer, or a date. Before 4 November, it was one shared table in the same database as the versions, so a wait and the business-wide list were saved together. On 4 November the list became a copy a moment behind. On 5 December the list moved into memory and knowledge's business index, still a copy; each wait's truth stays with its own situation.

---

## 2. Your mistakes, and what was right underneath each

In Message 4, about the 4 November decision, you said: "Forget what I decided on 4th November. I was stupid." That is too hard on yourself. The decision was sound for the needs it was checked against; it missed a neighbour's needs, which is the very meta-problem you named in your first message. The reversal you then pushed for was right.

| What you thought | What turned out to be true | What was right underneath |
|---|---|---|
| "Cloudflare is always running", so objects keep their data like a running program | An object sleeps when idle and its working memory is wiped; only what it saved survives | The picture of data as classes and objects became the design |
| Queues are "for managing time", so a queue helps under load | A queue turns overload into delay; it adds no lines, so it is not scaling | Right for work that may wait: meaning vectors in batches, notices for a part that is down, a large campaign |
| A cache between D1 and the registry would spread the load | Once a message is tied to a situation, its ID travels with it; the registrar never looks it up | You saw this yourself: "I have deviated us into a wrong school of thought" |
| One Durable Object per business replaces the D1s and removes the limit | One object per business is the same single line as one D1 | Your instinct that Tend's own objects fit better was right, for a reason found later: whose code sits next to the data |
| One Durable Object can hold several SQLite files | One object holds one SQLite database; more databases means more objects | A fact about the platform to learn; nothing underneath needed correcting |
| A Durable Object holds 10 GB and D1 only 500 MB, or 5 GB | That compares two plans; on the paid plan both hold 10 GB | A fact about the platform to learn: compare plans like with like |
| Memory and knowledge "does not care about the person", so one person-independent index serves every search | It must care whenever it searches records about people; showing Priya's situation to the step reading Meera's message breaks a design rule | Right for business knowledge, and right that business-wide search needs its own copy |
| D1 and objects "only keep 30 days of data" | 30 days is how far back a restore reaches | The question surfaced a real gap: a rewind brings erased data back, so erasures must run again |
| "Model 1 did not work" | In its strongest form it works | It loses exactly where you felt it would: one shared line per business, and customers kept apart only by code |
| Two objects can share one store ID, or one SQLite file can be copied into many objects | "Each Durable Object has a globally-unique name"; that uniqueness stops one change from silently wiping out another | The goal, readers chosen by load and not by region, was right and became decision 44 |
| A Worker could open an object's SQLite through a store ID | An object's storage "cannot be accessed by other objects" | A fact about the platform to learn. That privacy is what lets a store's own code guard who sees its data |
| We could install any SQLite extension | Objects support "a subset of SQLite extensions" | The subset includes word search, which is all Tend needs |
| An object for a user in Singapore should run in Singapore | An object is set up near the request that first creates it, and never moves | Placement matters: the location hint at business creation came from this question |
| "we already have that" (a standing understanding of each situation) | Partly: the understanding step existed, but wrote only what changed | Your design added the current understanding and improved Level 2 |
| How to build Tend is "a complete 100% gap" | Too strong: the stack, the set of technologies Tend is built with (TypeScript on Cloudflare), was chosen, the registrar's storage was chosen, and first arithmetic existed | The real gap was narrower: questions that cross parts, their numbers, and how each meeting point works |

---

## 3. My mistakes, and what changed each

**1. I leaned toward one business registry that Meera's first message waits for (reply 1).** In reply 2 I recommended a file per person instead. What moved me was writing down the questions of one path, especially "Meera's open situations, fresh for her", and three facts: Level 1 asks that "A business can grow from one person to a large team without Tend changing shape"; Level 2 says scope is part of meaning; and Cloudflare's own rules name "a user's data" as a unit that gets its own object. I said in reply 2 that my lean had changed, and why.

**2. I got Vectorize's filtering backwards (reply 2).** I said a business-wide meaning search returns at most 50 or 100 results, so cutting them down to Meera afterwards might leave none. Cloudflare's page says the "filter is applied first, and the topK results are taken from the filtered set". I corrected it in reply 3.

**3. Business knowledge went back and forth (replies 2 to 5).** In reply 2 I put it in a Durable Object with copies we would make ourselves. That silently contradicted the 4 November decision to give learned knowledge its own D1. In reply 3 I withdrew it for that reason, kept business knowledge on D1, and proposed publishing its small, most-read part as a version-stamped file. In reply 4, once your question reversed D1 for every business-wide store, it came back as a Durable Object with readers. The mistake was not the idea; it was proposing against a decision without saying so. In reply 5, one piece of it came back into question: the file of its small, most-read part, which reply 3 proposed and decision 43 recorded (mistake 9).

**4. I gave a wrong reason for keeping Meera's file apart from her conversation manager (reply 2).** I said the conversation manager's AI calls would make the registrar's writes wait behind them. In fact, while an object waits on a call across the network, other requests may run. The real reason is ownership: one object should have one writer.

**5. I made business-wide search too small (reply 2).** I called the business-wide list a directory "for owner and staff screens". Six parts of Tend search across the whole business: the owner and employees, memory and knowledge's AI meeting a new phrase, the situation worker looking for situations sharing a number, the link keeper, the link finder, and the cleaner that carries out an erasure.

**6. I defended D1 with weak reasons (reply 3).** I wrote: "A Durable Object answers only the methods we write for it" and "Nothing here needs code next to the data. So D1, as decided on 4 November." You answered: "The reasons you are making are not making sense," and "you are strictly rigid on the idea of a D1 database." Reduced to what it is made of, D1 is a Durable Object running Cloudflare's code. Then the first reason turned out to be the point, because a store that answers only named questions applies the asker's boundary where no program can skip it. The second was false, because reading, deciding and writing with nothing in between needs code next to the data. I saved your correction as a standing rule for later sessions: break each Cloudflare product down into what it is made of, and design Tend's data like an app on one laptop.

**7. One rule was too compressed when I first stated it (reply 4).** I wrote that the registrar writes a person's file "before a save counts as done". The precise rule, from reply 2's walk and now in the design: the version goes into the file of the person whose message caused it before that work ends; anyone else's file takes it by notice within about a second; and before Tend tells a person anything about a version, the send check makes sure that person's file holds it. The design files record the precise form.

**8. I credited you with a figure you never gave (reply 3).** I wrote: "Your figure for an extreme customer, 10,000 finished situations". You gave no such figure; it was my own example.

**9. I put a piece into the design before walking it through YAGNI (reply 3, kept in reply 4).** I proposed business knowledge's file because its reads are certain and frequent. I did not ask whether the trouble those reads might cause was certain too. It was not: a full line rests on two guesses, 10 reads a message and 1 millisecond each, and far-away trips rest on a third, how many customers are far away. Readers already cure both. Your question "It satisfies our concept of Yagni, right?" made me walk each piece, and the file failed. In Message 7 you chose to let it wait for measurement.

**10. I overstated how easy readers are for business knowledge (reply 5).** I said any reader can answer its questions, however far behind the writer it runs. Decision 44's rule still holds: a question that has already seen a newer change than a reader holds goes to the writer. What is true is narrower: its answers may be minutes late, and a reader runs only about one network trip behind, so readers carry almost all of its questions. A review pass caught this after you had read reply 5.

**Mistakes caught before you saw them.** Separate review passes, other AI agents that only read and check, read each draft before it was sent.
- Before Reply 2, they caught that I had been unfair to today's design: in its strongest form it serves Meera both fresh and fast. They also caught two "contradictions" I had listed in Level 2 that were not contradictions, and campaign arithmetic that did not use the knowledge base's own numbers from November.
- Before Reply 3, a fact-check corrected the price of meaning vectors, one date and a page count, and caught a limit on calls that I had wrongly credited to lesson 1. One review argued for model A and showed where B's copies could go wrong. That added stories 11 to 13 and the notice rule that keeps each person file current, and while checking Level 2 for those points, I found the gap for new numbers.
- Before Reply 4, they caught a badly worded quote about the link finder, and a rule I was bending without saying so. One claim, about where D1 databases are placed, had not been checked; I read Cloudflare's page, and it held.
- Before Reply 5, they caught that I had called plan 7 "written" when it is only an outline; that I had counted a measuring piece as certain when no decision asks for it; that my campaign arithmetic ignored the knowledge base's own figure of 200 to 500 saves a second; and that the case for business knowledge's file should rest on our own table's words, "every thinking step, several per message" and "minutes late is fine". In these files, they caught three things credited to you wrongly: an idea of the Cursor agent's, an example figure of mine, and a phrase of mine.
- Before Reply 6, the reply with the handoff, they caught that I had written six of Reply 5's nine measurements into plan 7's outline as proposals, though Reply 5 promised to add them only if you agreed; I took them out. They also caught that I had quoted Message 7 with my own words in brackets; the files now quote your words as you wrote them, with my reading beside them.

---

## 4. The Cursor agent's mistakes, and what it got right

**Its mistakes.**
1. **It followed your last message.** It called your front-door reasoning right, and then called your correction of that reasoning right. An adviser who agrees with both sides gives you nothing fixed to push against; that was the circling you felt.
2. **Products came before questions.** The product on the table changed every few turns: D1, Vectorize, KV, AI Search, one Durable Object per business.
3. **It recommended AI Search before checking how AI Search takes in data.** You found the mismatch: AI Search indexes a data source connected to it, on its own; it is "a plug and play system for a particular data source ... our purpose is different." The agent then found that it reads that source on a schedule, too slow for situation versions.
4. **It mixed learned knowledge with a search copy of situations.** You caught it: "Learned knowledge was a different thing."
5. **It treated the registry's lag as fine.** Its module 2 kept one D1 registry as "the right default: list for finds; lag OK". That missed memory and knowledge's promise that needed items never lag.
6. **It skipped the checks its instructions required, and taught too thin.** When you called it out, it said: "I gave you a sketch, not a fundamentals lesson. That was my miss," and later admitted it had been skipping reflection, the review passes its instructions require on every draft. You had told it: "you are not following the @conversation with swaraj.md and its methodologu for subaents etc from the memories in @AGENTS.md".
7. **The job changed without anyone saying so.** The chat began as the registrar's learning and became a storage redesign for memory and knowledge.

**What it got right, by its last turns.** D1 is one Durable Object underneath, so one object per business is the same single line ("D1 already is that DO"). One object holds one SQLite database. AI Search is the wrong product. Find-lists should be split per person. Configuration fits a Durable Object. An outbox, saved in the same transaction as each version, means an update to a search list is never lost. What it lacked was the written list of questions and how fresh each answer must be for its asker. Without that list it could not tell which copies may lag and which may not, and it could not hold a recommendation against the next objection.

---

## 5. What these mistakes teach

- **Judge a part by its neighbours.** Your words: "The requirements of the interaction between registrar and memory and knowledge were not met." Before choosing a part's storage, list every other part that reads its data or hears its notices: what it asks, how often, how fresh, and what it does if the answer is late.
- **Reduce each product to what it is made of.** "D1 is built on durable objects" turned a product comparison into the real question.
- **Write the questions before choosing the stores.** A list judges every option the same way. Without one, each new need arrives as an objection, and the design circles.
- **Freshness belongs to the asker.** "Never lag" and "a moment behind" were both wrong as blanket rules. Whatever a person did, or was told, must be there for their next question; everything else may follow.
- **Name the fact that moves a recommendation.** Every change of lean in this conversation names what changed it, so neither of us has to guess whether it was pressure or evidence.
- **Walk each piece, not the bundle.** An option can pass YAGNI as a whole while one of its pieces does not. Ask of every piece: is the need certain? If not, which plan will measure it?
- **Say when a proposal contradicts a decision.** A silent contradiction costs more than the proposal is worth.
- **Write the exact rule, not its shorthand.** "Before a save counts as done" and "before the work of the person who caused it ends" are different rules with different costs.
- **Challenge both ways.** Several of your claims were wrong, and the replies said so with Cloudflare's own words. Several of mine were wrong, and you said so. The design is better for both.

---

## 6. What you saw that others missed

- The feeling that something was broken, before anyone could name it.
- The meta-problem: designing one part at a time leaves its meeting points for a coding agent to invent.
- "d1 is build on do and has the pain of one query at a time", the sentence that later decided the storage question.
- Data as classes, "an app for a laptop, which just happens to run in a cloud".
- Durable Objects over D1, held against my resistance until the reasons were found.
- Read copies chosen by load, not by region.
- Business-wide search as a core part, with your t-shirt and Kabir stories to test it.
- Graph data without a graph database, and no rigid interactor.
- Stories as tests, not the basis: stated again, and followed.
- The current understanding: two to five sentences, shared with the conversation manager, one meaning vector per situation.
- Cheap exact search first.
- Trigram for fragments, with a fallback decided but not built.
