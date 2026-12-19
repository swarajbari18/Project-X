# Engineering lesson 12: whose code sits next to the data

**Taught on:** 5 December 2026, in the conversation that decided where Tend keeps its data. It began as Stage 1 Learn for the Situation Registrar (Learn is the factory's first stage: every idea a component touches is learned before its plan is written) and became a storage design for the registrar and memory and knowledge together.

**Why this is on the list now.** Every plan of the registrar, and every store of memory and knowledge, rests on these ideas. They are what turned "D1 or Durable Objects?" into decisions 43 to 47 in the architecture's decisions file.

**How to read the labels.**
- **Fact:** a source says it. Cloudflare facts come from its documentation and blog, read on 5 December 2026.
- **My estimate:** a number I assumed. The simulation, Tend's planned test world where an AI agent plays every person, will measure it.
- **My read:** my reasoning. Challenge it.

The full story of the conversation, every question you asked, and every mistake made on the way are in `knowledge_base/content/engineering_journey/2026_12_05_tend_data_as_classes/`. This lesson keeps only the ideas.

---

## 1. A store is code plus a file

**The pieces.** SQLite is a small database program that keeps a whole database in one file. A **Durable Object** is an object of a class Tend writes, which Cloudflare runs; each one has its own private SQLite file. **D1** is Cloudflare's database product: a program sends it a query and gets rows back.

**Fact.** Cloudflare's blog: "D1 is itself built on SQLite-in-DO." (DO: Durable Object.) And: D1 is "a more 'managed' database product, while SQLite-in-DO is more of a lower-level 'compute with storage' building block."

**My read.** So a D1 database is a Durable Object running Cloudflare's code. That code takes any query, runs it on its file, and sends back rows. A Durable Object of Tend's is the same kind of thing running Tend's code. Both have one line, a 10 GB cap, a 30-day rewind, and the same price per row read or written.

You said the first half yourself in the Learn chat: "d1 is build on do and has the pain of one query at a time." The question it leads to is **whose code sits next to the data**.

---

## 2. One line, and the one exception

An object runs one piece of code at a time, so requests to it wait in a **line**. **Fact:** "An individual Object has a soft limit of 1,000 requests per second", and past that it queues, then returns "overloaded".

**The exception.** When the code stops to wait for something outside the object, such as another service's reply, the next request may run. Code that never stops to wait for anything outside holds the line until it finishes.

**Why waits explode near full** (lesson 1, section 7): requests arrive in bunches, and each waits for the ones ahead of it, so the busier the line, the longer a bunch takes to clear. Half busy, a request waits about half of one request's time; 90% busy, about 4.5; 99%, about 50. So "safe" means about half the line's capacity.

**An object sleeps.** When idle, its working memory is wiped; only what it saved survives. So an object is a class whose fields are saved to disk on every change.

---

## 3. Three things only Tend's own code next to the data can do

**Walk 1: the boundary lives inside the store.** A **boundary** is the set of records one asker may be shown. With D1, every program that asks must add the asker's boundary to its own query; one forgetful program leaks. With Tend's object, a program can only call a **named question**, such as `find(question, asker)`, and the object's code applies the boundary. **Fact:** an object's storage is "accessible only within that object".

**Walk 2: read, decide, write, with nothing in between.** Version 7 of Meera's refund reaches the business index. The code reads that it holds version 6, decides 7 is newer, and writes three tables. If version 8 had come first, it would skip 7, so an old notice arriving late changes nothing. **Fact:** "D1 does not support interactive BEGIN/COMMIT transactions"; with D1 the whole decision must be packed into one batch of queries. (BEGIN opens a transaction and COMMIT closes it; "interactive" means code can read and decide while it is open.)

**Walk 3: a question of several steps in one trip.** The owner's "what happened with that t-shirt refund?" takes five steps with code between them. Through D1, each step is a trip across the network. Inside the object, **fact:** "Latency is effectively zero."

**What Tend pays.** **Fact:** "D1 aims for a 'batteries included' feature set." With objects, Tend builds its own one-off queries, table changes, export, query timing and read copies. Cost does not decide it: storage is cheaper in objects ($0.20 against $0.75 per GB a month), and an object busy every second of a month adds about $4.

---

## 4. One name, one object

**Fact.** "Each Durable Object has a globally-unique name." Storage "is private to its unique instance and cannot be accessed by other objects." Objects support "a subset of SQLite extensions", including word search (FTS5).

**Why uniqueness is the point.** Suppose two objects could write the list of people on Meera's refund. In the same millisecond, Kabir adds Sunil through one, and the owner removes Farah through the other. Each reads the list before the other writes. Each writes back its own version. The second write wipes out the first, and nobody is told. With one object there is one line, so the second change sees the first.

So two objects cannot share a store, a SQLite file cannot be copied into many objects, and no program opens an object's file from outside.

---

## 5. Readers added by load

The **writer** is the one object allowed to change a store. A **reader** holds a full copy and only answers.

1. **Numbered changes.** Every change gets the next number (1,041, 1,042), and the writer keeps a list of changes saved in the same transaction as the change.
2. **In order, once.** The writer sends each change to every reader, retrying until confirmed. A reader applies changes in number order and ignores a number it already holds.
3. **Never backwards.** A question carries "at least change N". A reader that is behind passes it to the writer, so an answer never moves backwards in time.
4. **A start-up file.** A new reader loads a file of the writer's tables from R2, Cloudflare's file store, marked with its change number, then asks for every change after it.

Plus: a **fingerprint**, one short number computed from every row, compared at the same change number, catches a quietly wrong reader. A writer that stops mid-send resends on waking, because the change is in its saved list.

**How many.** Readers needed = peak questions a second ÷ safe questions a second for one reader. One reader's safe rate is about 500: half of the 1,000 a second in section 2. My estimate for a sale day: 2,000 ÷ 500 = 4.

**Fact.** D1 does this inside itself, but makes "a read replica in every available region": one per region, still a public beta. Tend's readers are as many as the load needs. Engineers call the design a **primary with read replicas**.

**Built as one writer on the first day.** Every question goes through the reader path, which leads straight to the writer until measurement shows a store above 500 questions a second. No caller changes when readers arrive.

---

## 6. Fresh for the asker

**The problem.** Meera writes "my parcel still hasn't come", then "order 8830" a second later. If her list of open situations is a copy updated a moment later, the second message misses the situation the first started, and Tend opens a second one.

**The idea.** A person can only refer to what they caused and what Tend told them. So:
1. Whatever a person's own message started or changed is in their own file before the work on that message ends.
2. Before Tend tells a person anything about a version, the **send check** makes sure their file holds it.

Everyone else catches up by notice within about a second. Computer science calls the general idea **causal consistency**.

**New numbers.** Meera's WhatsApp message and an email about order 8830 arrive in the same second and start two situations. The registrar writes the number into the business register before the save that first records it counts as done, so each worker finds the other before deciding. Two objects cannot share a transaction, so the number also travels as a notice saved with the version and retried until the register has it.

**The deciding question is always "how late may this answer be?"** That is why configuration cannot live in KV, Cloudflare's key-value store copied to many locations. **Fact:** "In other global network locations changes may take up to 60 seconds or more to be visible", so a removed permission could still read as granted.

---

## 7. Where an object lives

**Fact.** An object "is automatically provisioned geographically close to where it is first requested", and objects "do not currently change locations after they are created". A **location hint** counts only on the first request, and is "a best effort and not a guarantee". Jurisdictions exist for the EU, the US and FedRAMP; not India.

**Wei's walk.** Wei writes from Singapore. Her own objects are created by requests from near her, so they live near Singapore. Bloom's shared stores live in India. Two or three round trips of 50 to 80 milliseconds each (my estimate) add a tenth to a quarter of a second to a reply whose AI steps take seconds. That count was made while business knowledge's file was in the design; under option B (section 12), each question a step sends to business knowledge adds one more trip, unless a reader is placed near her.

**The London trap.** If Bloom's owner first set Tend up from London, Bloom's shared stores would live in Europe for good. So whatever creates a business must pass the business's own region as a location hint.

---

## 8. Classes on one laptop, and the copy you cannot avoid on many machines

Your framing: "It is similar to just developing an app for a laptop, which just happens to run in a cloud."

**On one laptop**, starting a situation makes two writes in one program's memory: the situation itself, and an entry in a "person to open situations" dictionary used for finding. If the program crashes between them, both are lost together, so they never disagree.

**On Cloudflare**, the situation is its own object, maybe on another machine, and the finding list lives elsewhere. Write 1 can succeed while write 2 is late. So once truth lives in many objects, a copy elsewhere cannot be avoided. Such a copy is called a **projection**, or **read model**.

**Truth and copies.** Truth is the one saved record that counts as correct. A copy is made from it and can be rebuilt from it. A copy can lag, be split by year, or be rebuilt; truth can do none of these. So keep truth small and in few places, and let the big things be copies.

**A parent class shares code, not a line.** "A store with readers" holds the shared machinery, and the business index, business knowledge and configuration build on it. One running object managing all the data would be one line for the whole business. **Fact:** "Do not create a single 'global' Durable Object."

---

## 9. A join instead of a graph database

A table with one row per person per situation (`situation, person, role`) holds the graph of who is on what. Kabir's "how many of my open situations have Sunil on them?" runs as: find Kabir's 20 rows through the index by person; find Sunil's rows; keep the 8 on both; check they are open. Each row is called an **edge**, and keeping what is on both lists is a **join**. A new kind of **interactor**, anyone who takes part in a situation, is a new word in the role column, so no kind is built in.

---

## 10. Finding: words, fragments, meaning, and combining by position

- **Cheapest path first** (Level 2, Tend's design of how it works, before any technology): an exact identifier goes to an exact lookup, a count to a structured query, a phrase to word search, and only a description to both word and meaning search.
- A **word index** (FTS5) lists, for each word, the rows that contain it. "Starts with" (jack → jacket) works on it directly.
- **"Contains"** (883 inside BLM-8830-X) needs the **trigram** index: every three-letter slice of the text. Decided: trigram on a small table of codes and names; our own slice table is the fallback, not built.
- A **meaning vector** is a list of numbers standing for what a text means. **Fact:** Vectorize's "filter is applied first, and the topK results are taken from the filtered set".
- **One vector per situation**, made from its **current understanding** (two to five sentences that never state status or waits), replaced by **upsert**: insert, or replace the vector with the same name. My estimate at two million situations: about $22 a month, against about $172 for one vector per message.
- **Why both searches run together for a description:** word search cannot know what it missed. It finds "t-shirt" and never finds "tee".
- **Combining by position**, because raw scores of the two searches cannot be compared: score each result as 1 ÷ its position in each list and add. Real systems add a constant, often 60, to each position. The name is **reciprocal rank fusion**.

---

## 11. Rewind is not expiry

**Fact.** Both stores can be restored to any point in the past 30 days (D1 on the paid plan; its free plan reaches back 7 days). Neither describes any expiry, so data stays until a command removes it; the 30 days is how far back a restore reaches. A restore is "a destructive operation" and hands back a **bookmark**, a marker for the moment just before it, so the restore itself can be undone.

**The consequence.** A rewind to a moment before a confirmed erasure brings the erased data back, so that erasure must run again. My proposal, not yet agreed: each erasure's record keeps Tend's internal number for the person, never a name or phone number, so it can be run again.

---

## 12. Where one object runs out, and what waits for measurement

You accepted option 3, readers added by load, built as option 2, one object per store, on the first day. Then you asked two things: does that satisfy YAGNI, and where does option 2 run out?

**YAGNI and the today rule, as two questions.** YAGNI, "you aren't gonna need it", is your factory's "build nothing that no rule asks for". Whatever is built early must be built, tested and carried, and it is often wrong, because it was built for a guessed need. Your rule "if it can be done today" guards the other side: never push to tomorrow what the product will certainly need, and when you do wait, name the written plan that settles it. Together they ask of each piece:
1. Will the product certainly need it? If yes, build it today.
2. If the need is uncertain, which written plan will show whether it is real?

| Piece | Certain or uncertain? | So |
|---|---|---|
| The reader path: one door for every question | Certain. Every program that asks a store anything needs a door, from its first line of code. | Build it today. |
| The version check: a store takes a situation's version only if it is newer than the one it holds | Certain. A notice can be sent again after a failure and arrive after a newer one, from the first day. | Build it today. |
| Readers, with the writer's numbered change list, start-up files and fingerprints | Uncertain. They matter only past about 500 questions a second, and every number behind that is a guess. | Wait for plan 7's simulation. (My read of decision 44's "built as one writer on the first day": the readers' machinery comes with the readers. Decision 43's parent class describes all of it, not what is built first.) |
| A file of business knowledge's most-read part, kept in each step's memory | Uncertain, for the same reason. | Wait (below). |

**Option 2's six limits.** They come from three facts about one object: one line, one place, at most 10 GB.
1. **One line for questions.** My estimate: a question holds the line about 1 millisecond, so about 1,000 a second, which is also Cloudflare's soft limit. Questions arrive at random moments, so some bunch up, and near full the waits add up (section 2). Safe is about half: 500 a second. Readers add lines: a sale day at 2,000 questions a second (my estimate) needs 2,000 ÷ 500 = 4.
2. **One line for changes.** Readers add lines for questions, never for changes: every change passes the writer's line, then is written again in each reader. The knowledge base's research estimates that one object makes about 200 to 500 saves a second. A campaign to 50,000 people sends 50,000 first versions to the business index: 100 to 250 seconds of the writer's line, which breaks "about a minute late" for the owner's screen. The cures are not readers. A **batch** saves many changes in one go, so the cost of a save is shared. A split by **key**, the value that decides which object holds a piece of data, such as the year, gives changes two lines. A **queue**, a holding list the writer works through at its own pace, turns a flood into a steady stream. A queue suits a copy that may run behind, never a person's own file.
3. **One place.** An object is set up near its first request and never moves. Wei writes from Singapore to Bloom's stores in India: two or three round trips of 50 to 80 milliseconds (my estimate) per message, counted while business knowledge's file was in the design; under option B, each question to business knowledge adds one. A reader placed near her by location hint keeps her questions near; her changes still travel to the writer.
4. **10 GB, and readers do not raise it**, because each reader holds a full copy. My estimates: about 2 KB per situation for the business index, indexes included, so about 4 GB at Level 1's two million situations; message text about 4.8 GB, plus a word index of a third to the same again, so 6.4 to 9.6 GB. That is why message text starts a new object each year once large. Only a split by key cures size.
5. **One slow question holds the line for everyone.** The owner's one-second search for "torn" makes every other question to that object wait up to a second. Option 2 already runs long word searches in message text's own objects, so Kabir's count in the business index never waits behind them. My read, untested: slow kinds of question could get readers of their own.
6. **A person file is one line too.** An employee on thousands of situations gets a write for every version of each. A file near its line's limit must be split, by role or by period. That is why "who counts as on a situation" matters (the proposal: the people Tend talks to about it).

**Business knowledge's file waits for measurement.** Business knowledge is read "every thinking step, several per message", which is certain, and its answers may be "minutes late", so a nearby copy is safe. That is the classic case for a **cache**, a copy kept close at hand to save trips. So a file was proposed: published in R2 with a version number, kept in the memory of the code running each step, and checked once per message against the newest version, as Level 2 requires ("Anything cached is checked against the newest version before it is presented"). But whether the reads overload one line rests on two guesses from lesson 1, about 10 reads a message and about 1 millisecond each. Whether far-away people pay too many trips rests on a third: how many customers are far away. Readers cure both, and for business knowledge they are easy: its answers may be minutes late, and a reader runs only about one network trip behind its writer (my estimate). Section 5's rule still holds: a question that has already seen a newer change than a reader holds goes to the writer. The file would add a publish step, a version question on every message, and a second way to read, all built and tested before any number asks for them. The case for building it now: someone far away pays one round trip per lookup, so ten lookups one after another at 50 to 80 milliseconds add half a second or more. You chose to wait (option B). Business knowledge starts as one object behind the reader path; the simulation counts its reads per message; readers come by load; the file comes only if readers fall short. Refusing the file forever without numbers would be the same mistake as building it without numbers.

---

## 13. What a senior would remember

- Reduce a product to its parts: where its code runs, how many lines it has, where its data lives, who can reach that data, what each unit costs.
- On this platform a store is code plus a file, with one line. Choose whose code sits next to the data.
- A unit cannot grow bigger. Make requests cheaper, add lines by splitting on the right key, and add readers where reads outgrow one line.
- Every copy needs three answers: how late may it be, who may trust it, how is it repaired.
- Freshness is per asker: your own changes and what you were told, now; everything else, a moment later.
- An object never moves, so its first request decides where it lives.
- Readers cure question load, not change load and not size. Build today what the product will certainly need; for what is uncertain, name the measurement and the plan that takes it.

---

## Learning work

**Explain it back.**
1. A D1 database and a Durable Object both have one line and 10 GB. So what exactly is different, and why did that difference decide Tend's stores?
2. Kabir adds Sunil to Meera's refund while the owner removes Farah. Walk what happens with one object, and what would happen if two objects could write the same list.
3. The owner sees a list as of change 1,042 and refreshes. The refresh reaches a reader that holds 1,040. What happens, step by step, and why does the list never move backwards?
4. Meera's second message arrives a second after her first. Which write must have landed, where, and before what?
5. Why can a business's shared stores end up in Europe for good, and what stops it?
6. Why does Tend run word search and meaning search at the same time for a description, instead of word search first?
7. Bloom sends a campaign to 50,000 people. Why do readers not help the business index keep up, and what does?
8. Business knowledge is certainly read several times per message. Why did that certain need still not justify building its file on the first day?

**Find it where it is missing.** Pick any store in the design and answer the three questions of a copy: how late may it be, who may trust it, how is it repaired.

---

## Sources

- Cloudflare facts, with links: `research_insights.md`, Part 3, at the root of the repository.
- The decisions: the architecture's decisions file, decisions 43 to 47.
- The conversation itself, told in full: `knowledge_base/content/engineering_journey/2026_12_05_tend_data_as_classes/`.
