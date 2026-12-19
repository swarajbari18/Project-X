# Whose code sits next to the data: every technical idea of 5 December 2026, from zero

**What this file is.** It explains, from the ground up, every technical idea that the conversation of 5 December 2026 used to decide where Tend keeps its data. Each idea starts from a problem, walks what the machine does, and only then gives the name engineers use. It is a record of what was explained, not the design. The design is decisions 43 to 47 in `knowledge_base/architecture/constructed_architecture_from_section12/decision_view/the_decisions.md`. Where this file and the design differ, the design wins.

**Who is speaking.** "You" is Swaraj. "I" is the assistant you worked with in Claude Code. The story of the conversation, in order, is in `01_the_story_from_a_circling_chat_to_data_as_classes.md`.

**Who is who.** Bloom is a made-up clothing shop in Mumbai, a city in India, used in Tend's tests. Meera, Priya, Wei and Arjun are its customers; Kabir and Lara are employees; Sunil and Farah are delivery contacts. Your messages and my replies are numbered in order: Message 1, Reply 1, and so on, up to Message 7. Message 6 arrived while I was writing these files, so Reply 5 answers Messages 5 and 6 together.

**Tend's parts named here.**
- A **situation** is one business problem Tend handles; each change to it is saved as a new **version**.
- The **Situation Registrar**, or registrar, saves every version, then sends a short internal signal, a **notice**, to each part that must react.
- The **front door** is the small program that receives every message first.
- The **conversation manager** decides which situation each message belongs to.
- The **situation worker** reasons about one situation and decides its next step.
- **Memory and knowledge** puts the right facts in front of each step that reasons.
- Some steps are **AI steps**: code sends text to an AI model, a program trained on huge amounts of text, and the model writes back an answer. An AI step takes seconds.

**Labels.** "Cloudflare:" before a quote means Cloudflare's own documentation or blog, read on 5 December 2026. "My estimate" means a number I guessed; the simulation will measure it. The **simulation** is Tend's planned test world on Cloudflare, where an AI agent plays every person, run before any real business uses Tend.

---

## 1. Data, tables and one file

Start with the smallest pieces.

- A **database** is a store that keeps facts and answers questions about them.
- It keeps facts in **tables**. A table is a grid. Each **row** is one record, such as one situation. Each **column** is one named value, such as its status.
- A **query** is one question sent to a database. It is written in SQL, the language databases understand.
- **SQLite** is a small database program that keeps a whole database, every table, in one file.
- An **index** is a second copy of a table's rows, kept sorted by one column. A lookup then jumps straight to the right rows, the way you find a name in a phone book without reading every page. An index holds copies of facts the table already has.
- A **transaction** is a group of writes saved all together, or not at all. If anything fails halfway, none of the writes is kept.

One fact matters for everything below. When a table and its index live in the same database, the database updates the index in the same save as the row. So the copy can never be behind. Keep that in mind; much of this conversation is about what happens when the copy lives somewhere else.

---

## 2. A Durable Object: a class whose fields are saved to a file, with one line

**On a laptop.** A **class** describes one kind of thing a program keeps: its data, and the code that works on that data. An **object** is one thing made from a class. A laptop app might have one `Situation` class and ten thousand `Situation` objects. A **subclass** is built on a **parent class**: it gets all of the parent's code and adds its own.

**On Cloudflare.** A **Durable Object** is an object of a class you write, which Cloudflare runs for you. Each one has its own private SQLite database. That database stays when the object is not running.

Two facts change the laptop picture:
- **An object sleeps.** When idle, Cloudflare stops it, and its **working memory**, the memory a running program uses, is wiped. Only what it saved to its own SQLite survives. So a Durable Object is a class whose fields are saved to disk on every change. You once pictured Cloudflare as "always running", so objects keep data like a running program. That part was not right; the saved file is what lasts.
- **An object has one line.** It runs one piece of code at a time, so **requests** to it, each one program asking it to do something, wait their turn in a **line**. There is one exception. Sometimes the code stops to wait for something outside the object, such as another service's reply. While it waits, the next request may run. Cloudflare's rules page says so. Code that never stops to wait for anything outside holds the line until it finishes.

**When the line is too long.** Cloudflare: "An individual Object has a soft limit of 1,000 requests per second." A **soft limit** is a guideline: simple requests may get more, heavy ones fewer. When too many requests pile up, the object will, "after attempting to queue them, return an overloaded error to the caller." To **queue** requests is to hold them in a waiting list.

**Why waits explode near full.** Your first lesson worked this out with standard queueing arithmetic. Requests do not arrive evenly: some arrive close together, and each waits for the ones ahead of it. The busier the line, the longer such a bunch takes to clear. When a line is busy half the time, a request waits about half of one request's time. At 90% busy, it waits about 4.5 requests' time. At 99%, about 50. So a line should run at about half its capacity. That is why "safe" in this file means half.

**One name, one object.** Each object has a name, such as `bloom:s-42`. Cloudflare: "Each Durable Object has a globally-unique name." One name means exactly one live object in the whole world. Section 7 shows why that uniqueness is the point.

**Two more pieces.**
- A **Worker** is a short program Cloudflare runs for each incoming request. Tend's front door is a Worker. It is not the same thing as Tend's situation worker.
- A **binding** is a handle that lets a program reach an object or a database. Cloudflare gives it only to the programs you list in its settings.

---

## 3. What D1 is made of

**D1** is Cloudflare's database product. A program sends it a query and gets rows back.

Cloudflare's blog: "D1 is itself built on SQLite-in-DO." (DO is short for Durable Object.) And: "you should think of D1 as a more 'managed' database product, while SQLite-in-DO is more of a lower-level 'compute with storage' building block." "Managed" means Cloudflare adds tools around it. "Compute with storage" means a program that keeps its own data next to it.

So a D1 database is a Durable Object running Cloudflare's code. That code does one job: take a query, run it on its SQLite file, and send back the rows. A Durable Object of Tend's is the same kind of thing, running Tend's code.

```mermaid
flowchart LR
  subgraph D1["A D1 database"]
    D1code["Cloudflare's code:<br/>take a query, run it,<br/>send rows back"] --- D1file[("SQLite file")]
  end
  subgraph TO["A Durable Object of Tend's"]
    Tcode["Tend's code:<br/>named questions, boundary,<br/>read, decide, write"] --- Tfile[("SQLite file")]
  end
  P1["Any program<br/>holding the binding"] -->|"any query"| D1code
  P2["Any program<br/>holding the binding"] -->|"only named questions"| Tcode
```

Both share the same physics:
- **One line each.** D1's limits page: each database "processes queries one at a time".
- **10 GB each.** One gigabyte holds about a billion letters of plain text.
- **A 30-day rewind each:** Cloudflare can put the store back as it was at any moment in the last 30 days (section 16).
- **The same price** for each row read and each row written.

You said this yourself before I did: "d1 is build on do and has the pain of one query at a time". **So the real question is whose code sits next to the data.**

---

## 4. Three walks: what Tend's own code next to the data can do

### Walk 1: the boundary lives inside the store

Level 2 is Tend's design of how it works, written without naming any technology. It has a rule about a **boundary**: the set of records one asker may be shown. **Fixed code**, ordinary code that does the same thing every time and is not an AI, sets each asker's boundary "before any search or ranking". (**Ranking** means putting results in order, best first.)

Kabir, a Bloom employee, asks: "how many of my open situations have Sunil on them?" Sunil is a delivery contact. Kabir's role lets him see only some of Bloom's situations.

With D1:
1. The program handling Kabir's question writes a query.
2. It must add Kabir's boundary to that query itself.
3. D1 runs whatever query arrives.

Several parts of Tend ask such questions: the owner's searches, employees' questions, and Tend's own background searches. Each must remember step 2. If one forgets, it can return situations Kabir must not see. A workaround exists: give D1's binding to only one program, which accepts only fixed questions. But that depends on a setting. If someone later gives the binding to another program, that program can send any query it likes.

With Tend's own object:
1. The program calls a **named question**: one fixed operation with its inputs spelled out, such as `find(question, asker)`.
2. The object's own code works out Kabir's boundary, and searches only inside it.
3. There is no other way in. Cloudflare: an object's storage is "accessible only within that object".

For data-protection law, this is the difference between "every program must be set up right" and "the store itself refuses".

### Walk 2: read, decide, then write, with nothing in between

Each saved change to a situation gets the next number, its **version**. The business index keeps a copy of each situation's **typed facts**: values saved in named places, such as kind, status or order number. After every save, Tend sends the index a copy of the change.

Version 7 of Meera's refund reaches the index.
1. The code reads which version the index already holds: version 6.
2. It decides that 7 is newer, so it applies it. If version 8 had arrived first, it would skip 7.
3. It writes three tables: the typed facts, the people on the situation, and the situation's words.

No other change may slip in between step 1 and step 3.

- **With D1:** "D1 does not support interactive BEGIN/COMMIT transactions". BEGIN opens a transaction and COMMIT closes it; "interactive" means the transaction stays open while code reads and decides. So with D1, the whole decision must be written into the queries themselves and sent as one batch. Cloudflare's own D1 page suggests a Durable Object when code must read first and then choose.
- **With Tend's object:** steps 1 to 3 run without stopping to wait for anything outside, so no other request can run in between. Cloudflare also lets an object wrap the writes in a transaction: if anything fails, none is saved.

This walk also solves a problem found in Reply 1: **notices arriving out of order.** A **retry**, sending a notice again after a failed try, can deliver version 6's notice after version 7's. Because each store applies a version only if it is newer than what it holds, an old notice changes nothing.

### Walk 3: a question of several steps, in one trip

Bloom's owner asks: "what happened with that t-shirt refund?" She does not remember the customer. Answering takes several steps, with code between them:
1. Keep only the refunds inside her boundary.
2. Word search: find the refunds whose messages contain "t-shirt".
3. Meaning search: find the refunds whose description is close in meaning (section 14).
4. Merge the two lists into one order.
5. For each result, fetch its status and the situations linked to it.

```mermaid
sequenceDiagram
  participant P as Program handling the owner's question
  participant D as D1
  participant O as Tend's business index object
  Note over P,D: Through D1, each step that needs a query is a trip
  P->>D: refunds inside her boundary
  D-->>P: rows
  P->>D: word search for t-shirt
  D-->>P: rows
  P->>D: status and links of each result
  D-->>P: rows
  Note over P,O: Through Tend's object, one trip
  P->>O: find(t-shirt refund, asked by the owner)
  O-->>P: ranked results with status and links
```

Each trip across the network, a **round trip** of a request and its answer, costs a few milliseconds, my estimate. Inside the object, Cloudflare's blog says: "Latency is effectively zero." (**Latency** is the wait between asking and getting the answer.) Both options pay for the meaning search, which runs in Cloudflare's separate store for meaning vectors. A question that fits in one query costs one trip either way, so this gain is real but modest.

---

## 5. What D1 gives that Tend must build

Cloudflare's rules page: "D1 aims for a 'batteries included' feature set." And: "With SQLite in Durable Objects, you may also need to build some of your own database tooling that comes out-of-the-box with D1."

- **One-off queries by a developer.** D1 takes them through Cloudflare's command-line tool. For objects, Cloudflare's website has Data Studio, which looks inside one object by sending requests to that object.
- **Table changes, such as adding a column.** D1 applies numbered change files. In an object, Tend's code checks its own tables each time the object wakes, and changes them before any request runs; Cloudflare offers a way to hold every request until that check ends. With a million objects, each updates itself the next time it is used, so nobody visits them all. This also answers a problem raised in reply 1: changing the shape of saved data across millions of objects.
- **Export** of a whole database as one file.
- **Timing** of each query.
- **Read copies**, one per region of the world. Section 8 builds Tend's own.

---

## 6. What it costs

From Cloudflare's pricing pages:
- A row read or written costs the same in both.
- Stored data costs $0.20 per GB a month in objects, and $0.75 in D1. For a 5 GB index: $1 against $3.75.
- Objects add $0.15 per million requests.
- Objects also charge for the time they are busy: $12.50 per million GB-seconds. A GB-second is memory size multiplied by seconds in use, and Cloudflare counts every object as 0.125 GB.

One object busy every second of a 30-day month: 0.125 × 2,592,000 seconds = 324,000 GB-seconds, about $4. Ten million questions in that month add $1.50. So a busy store costs a few dollars a month more as an object, and less to store its data. Cost does not decide the choice.

---

## 7. One name, one object: why two objects can never share one store

You asked whether two objects could share one store ID, or whether one SQLite file could be copied into many objects and read in parallel.

Cloudflare: "Each Durable Object has a globally-unique name." And: "To guarantee that only one instance of the Durable Object is created, the system must check that the Durable Object has not been created anywhere else." (An **instance** is one running copy.)

Uniqueness is the whole point. Suppose two objects could write one store:

```mermaid
sequenceDiagram
  participant K as Kabir, through object one
  participant L as The people on Meera's refund
  participant W as The owner, through object two
  K->>L: read the list: Meera, Farah
  W->>L: read the list: Meera, Farah
  K->>L: write Meera, Farah, Sunil
  W->>L: write Meera
  Note over K,W: Kabir's added Sunil is wiped out, and nobody is told
```

With one object there is one line. The two changes run one after the other, and the second one sees the first: the list ends as Meera and Sunil.

Three related claims, checked against Cloudflare's pages:
- **A store ID that a Worker could open without the object.** Cloudflare: "A Durable Object's attached storage is private to its unique instance and cannot be accessed by other objects." No page I read names a store ID separate from the object's own ID. Even Data Studio goes through the object.
- **Several SQLite files in one object.** One object has one SQLite database. More databases means more objects.
- **Installing any SQLite extension.** An **extension** is an add-on that gives SQLite a new ability. Cloudflare: "Durable Objects support a subset of SQLite extensions." That subset includes word search, called FTS5. No page describes loading our own. D1 runs on the same objects, so it offers the same subset.

The goal behind your idea, many readers chosen by load, can still be built. Section 8 builds it.

---

## 8. Readers added by load

Your words: "We can just create more read replicas here, which will not be based on the edge concept, but based on the scale and the number of requests we are getting". Cloudflare's **edge** is its network of data centres close to users.

Two words first:
- The **writer** is the one object allowed to change a store.
- A **reader** is an object that holds a full copy of the writer's tables. It only answers questions.

**Four moves.**
1. **One writer with numbered changes.** Every change the writer saves gets the next number: 1,041, then 1,042. The writer keeps each change in a list, and the list entry is saved in the same transaction as the change itself.
2. **Readers apply changes in order.** After saving, the writer sends each change to every reader, retrying until each confirms. A reader applies changes in number order. If a change arrives twice, the reader ignores the second copy, because it already holds that number.
3. **Never older than what the asker has already seen.** Bloom's owner sees a list as of change 1,042, then refreshes. The refresh may land on a reader that holds only up to 1,040. So the refresh asks for "at least 1,042". A reader that is behind passes the question to the writer. The list never moves backwards in time.
4. **A new reader starts from a file.** The writer saves its tables as a file in R2, Cloudflare's store for files, marked "from change 1,000". The new reader loads the file. Then it asks the writer for every change after 1,000. A large store's file is saved in pieces, between other requests. So the new reader replays every change since the first piece began. Replaying a change it already holds does nothing, because of the version check in walk 2.

```mermaid
flowchart LR
  C["A change from the indexer"] --> W["Writer<br/>saves change 1,042<br/>and its list entry<br/>in one transaction"]
  W -->|"send 1,042, retry until confirmed"| R1["Reader 1<br/>holds 1,042"]
  W -->|"send 1,042, retry until confirmed"| R2["Reader 2<br/>holds 1,040"]
  A["Owner refreshes:<br/>at least 1,042"] --> R2
  R2 -->|"behind, so pass it on"| W
  F[("Start-up file in R2<br/>from change 1,000")] -.->|"a new reader loads it,<br/>then asks for 1,001 onward"| R3["New reader"]
```

**How many readers.** Readers needed = peak questions per second ÷ safe questions per second for one reader, rounded up. Cloudflare's rules page gives the same arithmetic for spreading work across objects. A worked example, every number my estimate: on a sale day, Bloom's business knowledge gets 2,000 searches a second. Each search holds a line for about 1 millisecond, so one object answers about 1,000 a second. Each reader runs at half that, 500 a second. 2,000 ÷ 500 = 4 readers. Readers can take location hints too (section 9).

**What it costs.**
- **More writes:** every change is written in the writer and again in every reader.
- **Lag:** a reader runs behind the writer by about one network trip, a few milliseconds, my estimate.
- **Slow start:** loading a large new reader takes minutes, my estimate. Readers must be added before a peak, not during one.
- **Silent bugs:** our copying code could leave a reader quietly wrong. So the writer and each reader compute a **fingerprint** at the same change number: one short number computed from every row, which changes if any row differs. A reader whose fingerprint does not match is taken out and rebuilt from the file.
- **A writer stopping mid-send:** the change is still in its saved list, so when it wakes it resends whatever a reader has not confirmed. Tend already uses this rule for its notices: saved with the change, retried until delivered, harmless if delivered twice.

**D1 does almost this inside itself.** In Cloudflare's words:
- "each replica instance is a different Durable Object";
- "The read throughput increases by distributing load across multiple replicas";
- "All write queries are still forwarded to the primary database instance";
- "a read replica may be arbitrarily out of date".

A **bookmark** is D1's name for a change number. Cloudflare: a query can ask for "a database version that is at least as up-to-date as the provided bookmark".

The difference is who decides how many copies there are. Cloudflare: D1 makes "a read replica in every available region, including the region where the primary database instance is located". A **region** is one of six large areas of the world, such as Asia-Pacific.

Bloom's customers are mostly in one region. So Bloom gains about one extra line there (my inference). Tend's readers can be as many as the load needs.

D1's read copies have been a public beta, a test version, since 10 April 2025.

Engineers call this design a **primary with read replicas**. The primary is the writer; the replicas are the readers. One change number does three jobs: it puts changes in order, it makes a repeated delivery harmless, and it tells a reader whether it is fresh enough for the asker.

**Built as one writer on the first day.** Every question goes through the reader path. On the first day, that path leads straight to the writer. Readers are added when measurement shows one store above 500 questions a second. No program that asks questions changes when readers arrive. One parent class, "a store with readers", holds this machinery as shared code: change numbers, the reader path, start-up files, table changes and fingerprints.

---

## 9. Where an object lives

You asked why an object for a user in Singapore would not run in Singapore, "Are you sure about that?"

Cloudflare: an object "is automatically provisioned geographically close to where it is first requested" (provisioned means set up). And: "Durable Objects do not currently change locations after they are created." They run in many of Cloudflare's **data centers**, buildings full of its computers in hundreds of cities, but they are "not yet available in every Cloudflare data center".

So an object is set up near the request that first creates it, and stays there. An object can only be in one place, because it is one line.

```mermaid
sequenceDiagram
  participant Wei as Wei, in Singapore
  participant FD as Front door near Singapore
  participant Own as Wei's own objects, near Singapore
  participant Shared as Bloom's shared stores, in India
  Wei->>FD: a message to Bloom
  FD->>Own: her conversation manager, person file, situation
  Note over Own: created by requests from near her, so set up near her
  FD->>Shared: two or three round trips
  Note over FD,Shared: roughly 50 to 80 ms each, my estimate
  Note over Wei,Shared: adds a tenth to a quarter of a second to a reply whose AI steps take seconds
```

**Is being near crucial?** Not for messages. It matters for chains of reads, where each read waits for the one before. Three cures: fewer trips (walk 3); a reader placed near the busiest users (section 8); and small, often-read data kept as a file in each step's memory (section 15). The diagram's count was made while that file was in the design. Since Message 7 the file waits for measurement, so each question a step sends to business knowledge adds one more trip, unless a reader is placed near her.

**The London trap.** The first request decides where an object lives, permanently. If Bloom's owner first set up Tend while travelling in London, Bloom's shared stores would live in Europe for good. The fix is a **location hint**: the first request names a region, such as "apac" for Asia-Pacific. Only that first request's hint counts, and Cloudflare calls hints "a best effort and not a guarantee". So whatever creates a business must pass the business's own region when it creates the shared stores. D1 has the same trap and similar hints.

**Jurisdictions.** Cloudflare also offers objects that "only run and store data within a region to comply with local regulations". Today there are three: the European Union, the United States, and FedRAMP, a United States government standard. India is not one of them. D1 offers the same three.

---

## 10. Fresh for the asker

**The problem.** Meera writes "my parcel still hasn't come", and a second later "order 8830". The first message starts a situation. If the list of her open situations is a copy updated a moment later, the second message finds nothing and starts a second situation for the same problem.

**The idea.** A person can only refer to two kinds of things: things they caused, and things Tend told them. So two guarantees are enough:
1. **Your own writes.** Whatever a person's own message started or changed is in that person's file before the work on that message ends.
2. **What you were told.** Before Tend sends a person anything about a version, the **send check** asks that person's file whether it holds that version. If not, the registrar pushes it first, and the message goes only after it lands.

Everyone else catches up by notice, within about a second. Kabir, added to Meera's situation by someone else, sees it in his own file a moment later; the person who added him sees it at once. Computer science calls the general idea **causal consistency**.

**One more place a copy must not lag: new numbers.**

```mermaid
sequenceDiagram
  participant WA as Meera on WhatsApp
  participant EM as An unknown email address
  participant S1 as New situation from WhatsApp
  participant S2 as New situation from email
  participant BR as Business register
  WA->>S1: refund for order 8830, at 10:00:00
  EM->>S2: about order 8830, same second
  S1->>BR: write 8830, before this save counts as done
  S2->>BR: write 8830, before this save counts as done
  S2->>BR: before deciding, which situations carry 8830?
  BR-->>S2: S1 and S2
  Note over S1,BR: each worker sees the other before it acts
```

The registrar writes a new number into the business register in the same step as the save that first records it. That happens about once per situation, not once per message. It bends a rule decided on 4 November: "the save to the truth waits; everything derived does not." The situation and the register are two separate objects, so the two writes cannot share one transaction. So the number also travels as a notice, saved with the situation's version and retried until the register has it.

**Why not write the whole business index at once, too?** The index's work is heavy: word indexes and meaning vectors. Making every save wait for it would slow every save, and give the index two writers.

**Why configuration cannot be a late copy either.** In the Cursor chat, you said configuration is simple data: plain JSON, which could sit in a Durable Object's own key-value storage instead of SQLite. A **key-value store** keeps each value under a name, its key. The Cursor agent offered a second home, Cloudflare's KV, a key-value store copied to many locations, and itself listed its weakness: an old value can still be read for a while after a change. Cloudflare's KV page: "In other global network locations changes may take up to 60 seconds or more to be visible". So a permission removed at 10:00:00 could still read as granted at 10:00:45. The design forbids a copy that can be late from deciding anything. Configuration became its own Durable Object, close to your version. So the question is never "SQL or not". It is "how late may this answer be?"

---

## 11. Tend's data as classes, like an app on one laptop

**Your framing.** "If I were to run everything on my laptop, right, not on cloud, I would make a data class like this. I would not think about a database. I would rather save everything in SQLite, and I would make the data in classes and subclasses".

**On one computer**, a sketch on paper:

```python
class Business:                        # one per shop, like Bloom
    def __init__(self):
        self.situations = {}           # situation id -> Situation
        self.open_situations_of = {}   # person -> set of situation ids

    def start_situation(self, situation_id, person):
        self.situations[situation_id] = Situation()        # write 1: the truth
        self.open_situations_of.setdefault(person, set())
        self.open_situations_of[person].add(situation_id)  # write 2: a list for finding
```

Both writes happen in one program's memory. If it crashes between them, both are lost together, so nobody ever sees the two disagree.

**On Cloudflare**, each situation is its own object, possibly on another machine. Write 2 becomes a message across the network. Write 1 can succeed while write 2 fails or arrives late. So once the truth lives in many objects, a copy somewhere else cannot be avoided. Engineers call such a finding list a **projection**, or **read model**.

Two words make the rest exact:
- **Truth** is the one saved record that counts as correct.
- A **copy** is made from the truth, and can always be rebuilt from it. A copy can lag, be split by year, or be rebuilt. Truth can do none of these. So the design keeps truth small and in few places, and lets the big things be copies.

```mermaid
classDiagram
  class StoreWithReaders {
    numbered changes
    the reader path
    start-up file in R2
    table changes on waking
    fingerprint checks
  }
  class Situation {
    one per situation
    truth, versions and waits and unsent notices
    writer is the registrar
  }
  class AddressEntry {
    one per phone number or email
    truth, which person owns it
    writer is the registrar
  }
  class PersonFile {
    one per person
    truth, the person's record
    copies, each situation they are on with its current understanding
    writer is the registrar
  }
  class ConversationManager {
    one per person
    that person's line of arrivals
  }
  class BusinessRegister {
    one per business
    truth, links and everything ever created
    copy written at once, number to situations
    writer is the registrar
  }
  class BusinessIndex {
    one per business
    copies, typed facts, people, names, waits, codes
    named questions with the boundary inside
    writer is the indexer
  }
  class MessageText {
    one per business, per year once large
    copies, every message with a word index
  }
  class BusinessKnowledge {
    one per business
    events, words, procedures, skills, lessons, tools
    a file of its most-read part only if measured
  }
  class Configuration {
    one per business
    settings, permissions, members
    written only by its own fixed tools
  }
  StoreWithReaders <|-- BusinessIndex
  StoreWithReaders <|-- BusinessKnowledge
  StoreWithReaders <|-- Configuration
```

The **indexer** is the background part of memory and knowledge that keeps search tables up to date from the registrar's notices. The **configurator** is the person who sets Tend up for a business; only they can use configuration's tools. Configuration comes closest to not needing an object at all, because it changes rarely and its questions are simple. It is still built on the same parent class, so one set of tools serves every store.

**One parent class, not one running manager.** You proposed "one more component whose responsibility would be to manage data across all the Cloudflare technological services". It splits in two. Shared code: yes, the parent class above. One running object that manages all the data: no. A running object is one line. If one object handled every store, every question and every save in the business would wait in that single line. Cloudflare's rules page says the same: "Do not create a single 'global' Durable Object." Sharing code and sharing a line are different things.

**Why message text gets its own objects, one per year.**
1. The owner searches every message for the word "torn". That search may take a second.
2. It runs in this year's message text object, on that object's line.
3. At the same moment, Kabir's count runs in the business index, on the index's own line. It waits for nothing.

And the 10 GB limit: Level 1's working estimate is 2,000,000 situations. At my guess of 8 messages each, that is 16,000,000 messages; at about 300 bytes each, 4.8 GB of text, plus a word index of between a third and the same again (my estimate). Because message text is a copy, a new object can start each year as a background job, without moving any truth. A question about this year reads one object; "the glove two years ago" also reads that year's.

**Why Tend keeps its own list of every object.** Cloudflare lists the objects of one class only through its account management interface, which a program reaches with an **account key**, a secret that proves it acts for Tend's Cloudflare account. Cloudflare's list gives each object's internal ID, a 64-character code, never its name, with every business's objects mixed together. So the business register keeps every situation and person ever created, and every copy can be rebuilt from that list.

---

## 12. Graph data without a graph database

Your words, about Kabir's situations: "no rigid interactor that we can index on." An **interactor** is anyone who takes part in a situation.

Here a **graph** means things that point to each other: a situation points to its people and to other situations. A **graph database** is a separate kind of store built only for following such pointers. You said Tend's data is shaped like a graph but needs no graph database, and Level 2 records it in your words: "What we have is graph data and not a graph structure."

```
Who is on which situation: one row per person, per situation
situation   person   role
s-11        Meera    customer
s-11        Kabir    handler
s-11        Sunil    logistics contact
s-12        Arjun    customer
s-12        Kabir    handler
s-12        Farah    logistics contact

Which situation is linked to which: one row per link
situation   linked to   why
s-31        s-11        same order, 8830
```

The first table keeps two indexes: one sorted by person, one sorted by situation. Kabir's question:
1. In the index by person, find the rows for "Kabir, handler": 20 situations.
2. Find the rows for "Sunil, logistics contact": say 300 situations across Bloom.
3. Keep the situations on both lists: 8.
4. Check each one's status: all 8 are open.
5. Answer: 8.

Each step reads only the rows it needs: well under a millisecond in all, my estimate.

**No rigid interactor.** Each person on a situation is a row, not a column. So one lookup serves a customer, an employee, a logistics contact, or an outside AI agent Tend works with. A new kind of interactor is a new word in the role column; the table does not change. Computer science calls each row an **edge**, a different meaning from Cloudflare's edge of nearby data centres, and step 3 a **join**.

---

## 13. The current understanding of a situation

**What Level 2 had.** The conversation manager's understanding step saw a sender's open situations only "as summaries of typed fields". For each message, it writes an **understanding artifact**: a saved note with fixed sections, such as each ask quoted, the sender's claims, what is unknown, and where each ask fits. The situation worker's understanding step wrote what the new content adds, which asks and waits it answers, what is known or in conflict, and whether routing looks wrong. It wrote what changed, never a standing description of the whole situation. ("**Routing**" means deciding which situation a message belongs to.)

**What you decided.** Each situation keeps a **current understanding**: two to five sentences on what that one situation is, rewritten by the situation worker's understanding step. The conversation manager sees it, beside the typed fields. One meaning vector per situation is made from it, and replaced whenever it changes, by Vectorize's **upsert**: insert, or replace the vector with the same name.

In your words: "It won't be one single sentence, it would be the understanding, so it would be 2, 3, 4, 5 sentences, but it won't be a paragraph that blends several topics ... this understanding will be shared by the conversation manager as well".

```mermaid
flowchart TD
  A["A message starts a new situation"] --> B["Conversation manager's<br/>understanding artifact,<br/>section 9: two to five sentences"]
  B --> C["The situation's first<br/>current understanding"]
  C --> V["One meaning vector,<br/>upserted in Vectorize"]
  N["New content arrives<br/>on the situation"] --> U["Situation worker's<br/>understanding step"]
  U --> C2["Current understanding,<br/>rewritten"]
  C2 --> V
  C2 --> CM["Shown to the conversation manager<br/>with the typed fields,<br/>for routing the next message"]
  T["A typed result, such as<br/>the carrier's delivered"] --> F["Typed fields only,<br/>the sentences never<br/>state status or waits"]
```

**Gap 1: stale sentences.** Meera's sentences say "Tend asked the carrier for proof of delivery, with no reply yet." The carrier's system answers with a **typed result**, an answer in fixed fields: "delivered, 3 December". Code saves it as a **claim**, one fact saved with its source, and the understanding step is skipped for typed results. Now the sentences say "no reply yet" while the typed fields say the carrier answered. The fix is a rule: the current understanding says what the problem is and what has happened in substance, and never states status or waits. Status and waits come only from typed fields, which code updates in every version. So the sentences cannot contradict them, and the vector changes only when the substance changes.

**Gap 2: a new situation has no sentences yet.** The situation worker's step is skipped for a new situation, because the arrival's artifact counts as its first understanding, and that artifact has fixed sections, not sentences. The **link finder**, a background AI, needs the new situation's vector to compare it with recent situations of the same kind. The fix: a ninth section in the artifact, where, for each ask that fits a new situation, the conversation manager writes two to five sentences about it. That step runs anyway, so it costs no extra AI call.

**What stays as it was.** A situation worker sees only the typed facts of other situations, "never its free text". The current understanding is free text, so no worker sees another situation's understanding. A meaning search tells a worker which situations matched; it never shows their sentences. And the understanding is for Tend's steps to use, not to show: what a person is told still comes from the step that writes messages.

---

## 14. Finding things: words, meaning and fragments

**The cheapest path first.** Level 2 already sends each need down the cheapest path that fits:
- an exact identifier, such as an order number, goes to an exact lookup;
- a count or a list ("how many open refunds") goes to a structured query over typed facts, like Kabir's;
- a phrase that must appear goes to word search;
- only a description goes to both word search and meaning search.

Before any search, fixed code applies the asker's boundary and the exact filters. So your instinct, "most of the things can easily be solved by keyword search", already decides most needs.

**Word search.** A **word index** lists, for each word, the rows that contain it. SQLite's word index is called FTS5, and Cloudflare lists it as supported in objects.

**Meaning search.** A **meaning vector** is a list of numbers that stands for what a text means; texts with similar meanings get similar lists. **Vectorize** is Cloudflare's store for them: it finds the lists closest to a question's own list. Cloudflare: its "filter is applied first, and the topK results are taken from the filtered set" (topK is the number of results asked for). Its filters match single values, such as kind = refund.

**Why both run at the same time for a description.** Running word search first, and meaning search only "if needed", needs a rule for "word search found enough". But word search cannot know what it missed. It finds 3 situations that say "t-shirt", stops, and never finds the one where the customer wrote "tee". Running both costs one extra meaning search, about a thousandth of a cent by Cloudflare's price formula, plus one call to make the question's vector.

**One vector per situation, not per message.** At two million situations, one vector each, and my guess of 100,000 searches a month, Cloudflare's price formula gives about 22 US dollars a month. One vector per message, 16 million of them, would cost about 172. Many messages are "ok" or "order 8830": their vectors mean little, and the word index already finds their words. If measurement shows meaning search missing things that live only in messages, per-message vectors can be added later without changing any class, because the text is kept.

**Memory, in numbers.** At 1,024 numbers per vector and 4 bytes a number, one vector is about 4 KB. A search never loads every vector: Level 2 matches description "only inside what the exact values leave", so only the few dozen left after dates, kinds and numbers. Cloudflare gives each object 128 MB of working memory.

**Combining two ranked lists.** Each search returns results in order, best first. Their raw scores cannot be compared: word search scores how often and where words appear, meaning search scores how close two vectors are. Positions can be compared. Level 2: "the orderings are combined by position, never by comparing raw scores". A walk, scoring each place as 1 ÷ its position:

```
word search:     1st s-77    2nd s-12    3rd s-90
meaning search:  1st s-12    2nd s-41    3rd s-77

s-12:  1/2 + 1/1 = 1.50
s-77:  1/1 + 1/3 = 1.33
s-41:  1/2       = 0.50
s-90:  1/3       = 0.33
```

s-12 comes first because both searches placed it high. Real systems add a constant, often 60, to each position, so first place does not swamp the rest. The name for this is **reciprocal rank fusion**. Its settings stay to be chosen by evaluation, as Level 2 says.

```mermaid
flowchart LR
  Q["The owner: what happened<br/>with that t-shirt refund?"] --> B["Fixed code sets the boundary:<br/>the whole business"]
  B --> X["Exact filter first:<br/>kind is refund"]
  X --> W["Word search for t-shirt,<br/>in message text"]
  X --> M["Meaning search,<br/>over current understandings"]
  W --> F["Combine by position"]
  M --> F
  F --> D["Add status, customer,<br/>and links to newer situations"]
  D --> Z["Drop anything outside<br/>the boundary, hand over"]
```

**Fragments: two kinds of wildcard.**
- **"Starts with":** "jack" finds jacket and jackets. FTS5 does this itself.
- **"Contains":** "883" inside "BLM-8830-X". This needs an index of every three-letter slice of the text: "BLM", "LM-", "M-8", "-88", "883", and so on. SQLite calls this the **trigram** tokenizer; a **tokenizer** is the part that cuts text into the pieces an index lists. Fragments shorter than three letters match nothing.

Cloudflare's pages never name trigram. So I checked the build file of Cloudflare's open-source runtime. The **runtime** is the program that runs Tend's code on Cloudflare's machines, and its **build file** lists which features are switched on. It switches FTS5 on. It switches off nothing that FTS5 needs. Trigram has been part of FTS5 since SQLite added it in 2020. So it is very likely there. That is my inference, not Cloudflare's statement.

Three options for "contains":
- **(a)** Trigram, on a small table of codes and names only. Slicing every message instead would make an index several times the size of the text, past the 10 GB wall.
- **(b)** Our own table of each code's three-letter slices. It works whatever Cloudflare ships.
- **(c)** A plain scan of every code: fine for a small shop, a second or more of held line for millions of codes (my estimate).

You decided (a), with (b) as the fallback, "but we will not code or implement B". The first build that creates the trigram table shows at once whether Cloudflare's SQLite accepts it.

**Cloudflare's AI Search does not fit situation records.** It runs "vector and keyword search in parallel and merges the results", but one instance holds at most 500,000 files with word search on, filters on at most 5 custom fields, and indexes a data source connected to it, on its own schedule. You walked it back yourself in the Cursor chat: it is "a plug and play system for a particular data source ... our purpose is different." The agent then found the schedule, too slow for situation versions.

---

## 15. Business knowledge: one object first, and a file only if measured

**Business knowledge** is what a business knows that is no one person's record: its events and their dates, its words, procedures, skills, lessons and tools. Our table of questions (the story file, Part 5, row 5) says two things about it. It is read "every thinking step, several per message". And its answers may be "minutes late". It cannot be split by person, because it belongs to no person.

**How it works from the first day.** It starts like every other business-wide store: one object, with one writer, behind the reader path (section 8). Each lookup is one **named question**: a question written into the store's code, with its inputs spelled out, such as "what these words mean at Bloom". A walk:
1. At 10:00:00, Meera's message arrives.
2. The step that reasons about it needs, say, three things: what a word in her message means at Bloom, the dates of an event she mentions, and which procedure applies. It knows all three before it starts, so it may ask for them in one named question: one round trip, one turn in business knowledge's line.
3. The object reads its own database and answers. Nothing is copied anywhere.
4. A later step needs one more lookup, and asks again: one more trip.

**The arithmetic, and why it is a guess.** Lesson 1, taught on 4 November, guessed 10 lookups per message, each holding the line about 1 millisecond. One line then answers about 1,000 lookups a second: 100 messages a second for the whole business, and about 50 safely, because safe means half busy (section 2). Both numbers, 10 lookups and 1 millisecond, are guesses.

**The file that waits.** Reply 3 proposed this, and decision 43 first included it. After each change, the small, most-read part (word meanings, event names and dates, configured facts, the list of tools) is published as one file in R2, stamped with a version number. The code running each step keeps the file in its working memory. A walk:
1. At 10:00:00, Meera's message arrives. The code asks business knowledge one question: what is the current version? The answer is 41. Its memory already holds file 41, so all ten lookups read memory: no more trips, and no more time in the line.
2. At 10:05:00, the owner adds a word meaning. The version becomes 42, and file 42 is published.
3. At 10:05:01, the next message asks again and hears 42. Its memory holds 41, so it loads file 42 once, and uses it.

Each object that runs a message's steps checks once, so a message whose steps run in two or three objects makes two or three checks. Level 2 allows this: "A cache may make reads faster, but never guards a decision. Anything cached is checked against the newest version before it is presented." A **cache** is a copy kept close at hand to save trips. Step 1's question is that check.

**Why the file waits.** You asked whether option 3, built as option 2 on the first day, satisfies YAGNI, "build nothing that no rule asks for". Together with your rule "if it can be done today", that becomes two questions for every piece: will the product certainly need it? If not, which written plan will show whether the need is real? For the file:
- The reads are certain. The trouble they might cause is not.
- Whether they overload one line rests on two guesses: 10 lookups per message, and 1 millisecond each.
- Whether people far from the stores pay too many trips rests on a third: how many customers are far away (section 9).
- Readers cure both troubles. Each reader is one more line, and a reader can be placed near far-away people by location hint.
- For business knowledge, readers are especially easy. Its answers may be minutes late, and a reader runs only about one network trip behind its writer (my estimate), so readers can carry almost all of its questions. Section 8's rule still holds: a question that has already seen a newer change than a reader holds goes to the writer.
- The file brings work of its own: a publish step after every change, the version question on every message, and a second way to read the same data. Each must be built and tested before any number says it is needed.

**The case for the file, at its strongest.** Without it, someone far away pays one round trip per lookup. Ten lookups one after another, at 50 to 80 milliseconds each (my estimate), add half a second or more to a message. With it, only the version checks travel. That cost is real, so the file stays a candidate rather than being refused. Refusing it without numbers would be the same mistake as building it without numbers.

**What decides.** Plan 7's simulation counts business knowledge's reads per message and how long each holds its line, along with the round trips of people far from the stores. If the store passes about 500 questions a second, readers come, as for any store. The file comes only if measurement shows that readers fall short. You chose this in Message 7: "I will go with your recommendation that the business knowledge is file weight for measurement, option B." I read "is file weight" as "'s file waits".

```mermaid
flowchart LR
  S["A step's lookups<br/>one named question,<br/>or several at once"] --> P["The reader path"]
  P -->|"from the first day"| W["Business knowledge<br/>one writer"]
  P -.->|"when measurement shows<br/>over 500 questions a second"| R["Readers<br/>a trip behind is fine,<br/>minutes late is allowed"]
  M["Plan 7's simulation<br/>reads per message,<br/>time in the line,<br/>far-away trips"] -.->|"only if readers fall short"| F[("A version-stamped file in R2<br/>kept in each step's memory")]
```

Every part of business knowledge, lesson search included, lives in its object.

---

## 16. Rewind is not expiry

You asked whether D1 and objects "only keep 30 days of data". No. Beside each store, Cloudflare keeps a log of every change from the last 30 days, and can put the store back exactly as it was at any moment in that window. Data older than that stays where it is; only the ability to rewind further ends. D1's page: a database can be restored "to any minute within the last 7 days" on the free plan, or 30 days on the paid plan. Objects: "to any point in the past 30 days".

A walk:
1. On 1 December, a bug writes nonsense into Meera's records.
2. On 5 December, we notice.
3. We rewind her records to 23:59 on 30 November.
4. Cloudflare overwrites what is there with that moment's contents. D1's page calls a restore "a destructive operation".
5. The restore hands back a **bookmark** for the moment just before it, so the restore itself can be undone.

**The erasure angle.** An **erasure** removes everything Tend holds about one person once the business owner confirms it. Say Priya is erased on 1 December. Her data leaves every live store at once, but Cloudflare's rewind log still holds it for up to 30 days, and nobody can edit that log. If we ever rewind to a moment before her erasure, her data comes back, so every erasure confirmed after that moment must run again. To run one again, its record must say whose it was: my proposal is Tend's internal number for the person, never a name or phone number. That proposal is not yet agreed.

---

## 17. Where one object runs out: option 2's six limits

You accepted option 3, readers added by load, built as option 2, one object per store, on the first day. Then you asked to see option 2's limits, "so that we can better engineer option number 3". Every limit comes from three facts about one object: it has one line, it lives in one place, and it holds at most 10 GB. For each limit, here is what happens, what option 3 does about it, and what option 3 cannot do. Every number marked as my estimate is for the simulation to measure.

### Limit 1: one line for every question

- **Busy** means the share of each second the line spends working. At 90% busy, it works for 900 milliseconds of every 1,000.
- Say each question holds the line 1 millisecond (my estimate). Then the line clears at most about 1,000 questions a second, the same number as Cloudflare's soft limit for one object.
- Questions arrive at random moments, not evenly spaced. Sometimes three arrive within the same millisecond. The line clears one each millisecond, so the second waits one millisecond and the third waits two.
- At half busy, such bunches are rare and clear quickly: on average a question waits about half of one question's time.
- At 90% busy, a new bunch often arrives before the last has cleared, and the waits add up: about 4.5 questions' time on average. At 99%, about 50. These averages come from the standard calculation for waiting lines, which assumes random arrivals and work of equal length.
- So a store runs safely at about half busy: 500 questions a second.
- The one exception (section 2): while the object's code waits for something outside it, such as another service's reply, the next request may run. My read: work on the object's own database is not such a wait, because that database runs inside the object. So the store's own work holds the line.
- **Option 3's answer:** each reader is one more line for questions. A sale day of 2,000 questions a second (my estimate) needs 2,000 ÷ 500 = 4 readers.

### Limit 2: every change still goes through one line

- Readers add lines for questions, and none for changes. Every change passes through the writer's one line, and is then written again in every reader.
- Saving is slower than answering. The knowledge base's research estimates that one object makes about 200 to 500 saves a second.
- A walk. Bloom sends a campaign to 50,000 people. Each person gets a situation, so 50,000 first versions reach the business index as changes. Saved one at a time, they hold the writer's line for 50,000 ÷ 500 = 100 seconds at best, and 50,000 ÷ 200 = 250 seconds at worst.
- During those minutes, the business index runs behind, and any question sent to its writer waits behind the changes.
- Our table of questions allows the owner's screen to be "about a minute late", if the screen says when it was updated. A campaign this size breaks that.
- The cures for changes are not readers:
  - A **batch**: many changes saved in one go, so the cost of each save is shared among them.
  - A split by **key**: the key is the value that decides which object holds a piece of data, such as the year. Two objects take changes on two lines.
  - A **queue**: a holding list the writer works through at its own pace, so a flood becomes a steady stream.
- A queue is fine for the business index, which is a copy that may run behind. It is never fine for a person's own file, which must be current for that person's next message (section 10).

### Limit 3: one place

- An object is set up near the request that first creates it, and never moves (section 9).
- Wei writes from Singapore. Bloom's shared stores were created from Mumbai, so they live in India.
- Each of her messages makes two or three round trips to those stores. At 50 to 80 milliseconds a trip (my estimate), that adds a tenth to a quarter of a second, against AI steps that take seconds.
- That count was made while business knowledge's file was in the design. Under option B (section 15), each question a step sends to business knowledge adds one more trip, unless a reader is placed near her.
- **Option 3's answer:** a reader can be created with a location hint near Singapore, so her questions stay near her.
- **What option 3 cannot do:** her changes still travel to the writer in India.

### Limit 4: 10 GB per store, and readers do not raise it

- Each reader holds a full copy, so each reader meets the same 10 GB limit.
- The business index, at about 2 KB per situation with its indexes (my estimate), holds about 4 GB at Level 1's working estimate of two million situations. It fits.
- Message text comes closer: about 4.8 GB of text, plus a word index of a third to the same again, so 6.4 to 9.6 GB (section 11).
- That is why message text starts a new object each year once it grows large. The only cure for size is a split by key.

### Limit 5: one slow question holds the line for everyone

- A walk. The owner searches a year of messages for the word "torn", and the search takes one second.
- During that second, every other question to that object waits. At 500 questions a second, about 500 questions wait, each for up to a second.
- Option 2 already answers part of this: long searches over message text run in the message-text objects, not in the business index. So when Kabir counts his open situations, he never waits behind "torn".
- My idea, untested: option 3 could give slow kinds of question readers of their own, so a quick question never waits behind a slow one.

### Limit 6: a person file is one line too

- An employee on thousands of situations gets a write in their file for every version of each one.
- If one file nears its line's limit, it must be split, by role or by period.
- That is why "who counts as on a situation" is still open. The proposal so far: only the people Tend talks to about a situation, not everyone watching it. The narrower the rule, the fewer the writes.

```mermaid
flowchart LR
  Q["Questions"] --> P["The reader path"]
  P --> W["Writer"]
  P --> RA["Reader 1"]
  P --> RB["Reader 2"]
  C["Changes"] --> W
  W -->|"every change,<br/>written again"| RA
  W -->|"every change,<br/>written again"| RB
```

Questions spread across lines; changes all pass through one. That one picture holds limits 1 and 2.

### What the simulation must measure

So that readers are added from numbers, not guesses, each limit gets a measurement:
1. How long each question holds a store's line (limits 1 and 5).
2. How long each change holds the writer's line (limit 2).
3. The peak questions a second at each store, on a sale day and during a campaign (limits 1 and 2).
4. How busy each store is when its waits start to climb (limits 1, 2, 5 and 6).
5. How many questions one message sends to each store (limit 1).
6. Round trips per message for people far from the stores (limit 3).
7. How fast each store grows, in GB a month (limit 4).
8. Writes per day to the busiest employee's person file (limit 6).
9. Reads of business knowledge per message (section 15).

Item 9 is on plan 7's list, because option B waits on it, and plan 7 already held guesses for items 1 and 6. The other six go into plan 7's outline only if you agree.
