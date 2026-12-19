# Engineering learning record

This is Swaraj's record of what he has been taught, where, and how it has been used since. He asked for it to be "so precisely towards my weaknesses and my strengths that it would be useless to everyone else in the world".

**Its shape is a Proposal.** It may change.

**The five rungs of understanding (Proposal).** Explain it; decide with it in a plan; read it in the code; find it where it is missing; teach it. An entry only moves up when Swaraj shows it. Being taught does not count.

---

## Concepts

| Concept | Taught in | Rung shown | Used in a plan | Met in code |
|---|---|---|---|---|
| Table, row, column, primary key | Lesson 1, section 2 | Not yet | — | — |
| Index, and a scan | Lesson 1, section 2 | Not yet | — | — |
| Transaction | Lesson 1, section 3 | Not yet | — | — |
| Thread, and queueing | Lesson 1, sections 1 and 4 | Not yet | — | — |
| Postgres connections and pooling | Lesson 1, section 4 | Not yet | — | — |
| One query at a time (D1 and Durable Objects) | Lesson 1, section 4 | Not yet | — | — |
| Worker as front door, Durable Object as line | Lesson 1, section 5 | **Explain:** he reasoned this himself on 4 November | — | — |
| Class and object | Lesson 1, section 6 | Not yet | — | — |
| Throughput from query time; why waits explode near full | Lesson 1, section 7 | Not yet | — | — |
| A save built on the version it read | Lesson 1, section 8 | Not yet | — | — |
| Truth, lookup, trace, analytics | Lesson 1, section 10 | Not yet | — | — |
| A tracking ID carried through everything | Lesson 1, section 11 | Not yet | — | — |
| Pages: a database reads whole blocks, not rows | Lesson 2, section 2 | Not yet | — | — |
| Primary key versus index | Lesson 2, section 4 | **Explain:** he predicted a primary-key lookup jumps, because the key has its own index | — | — |
| The B-tree, and why it stays shallow | Lesson 2, section 5 | Not yet | — | — |
| Column order in an index | Lesson 2, section 6 | Partly: he got person-first right, and missed that a second column cannot be jumped to alone | — | — |
| Partial index | Lesson 2, section 6 | Not yet | — | — |
| What an index costs | Lesson 2, section 7 | Not yet | — | — |
| `EXPLAIN QUERY PLAN`: SEARCH or SCAN | Lesson 2, sections 3 and 8 | Not yet | — | — |
| B-tree versus LSM tree; SQL versus NoSQL | Lesson 2, section 9 | Not yet | — | — |
| Given, when, then | Lesson 3, section 1 | Not yet | — | — |
| A green test can be worthless; the flip check | Lesson 3, section 3 | Not yet | — | — |
| A family of tests for one rule | Lesson 3, section 4 | Not yet | — | — |
| What makes a test trustworthy | Lesson 3, section 5 | Not yet | — | — |
| Testing something that uses an AI: frame, what must be true, quality | Lesson 3, section 6 | **Explain:** he raised this himself, with the capital of India | — | — |
| Unit, integration, end to end | Lesson 3, section 7 | Not yet | — | — |
| Who may choose expected values | Lesson 3, section 8 | Not yet | — | — |
| Types: a promise about shape, checked before running | Lesson 4, section 2 | Not yet | — | — |
| Types disappear at run time; shape checks | Lesson 4, section 3 | Not yet | — | — |
| `as` and `any` | Lesson 4, section 3 | Not yet | — | — |
| Async: a TypeScript call starts at once; a forgotten await is silent | Lesson 4, section 4 | Not yet | — | — |
| Reading code for its purpose | Lesson 4, section 5 | **Read:** he named the function's purpose, found the missing await, and questioned `unknown` against `as` | — | — |
| Building and running are two moments | Lesson 4, section 6 | Not yet | — | — |
| `unknown` versus `any` | Lesson 4, section 6 | Not yet | — | — |
| A language, its checker and a validation library are three things | Lesson 5, section 2 | Not yet | — | — |
| How CPython and V8 run code; the JIT; the GIL; the event loop | Lesson 5, section 3 | Not yet | — | — |
| Choosing a language by where it must run | Lesson 5, sections 7 and 8 | Not yet | — | — |
| A Worker is the whole package; front door code and classes are inside it | Lesson 6, section 1 | Not yet | — | — |
| `exports` says what the code contains; a binding says what it may reach | Lesson 6, section 2 | Not yet | — | — |
| Cloudflare goes by what `main` exports, not by file names | Lesson 6, section 3 | Not yet | — | — |
| One upload; how the call arrives decides which part runs; the bundler | Lesson 6, section 4 | Not yet | — | — |
| `getByName` fetches nothing, and a wrong name makes a new empty object | Lesson 6, section 5 | Not yet | — | — |
| What local can and cannot prove | Lesson 6, section 8 | Not yet | — | — |
| Reading a TypeScript class from Python: `extends`, `this`, a method's `()` and `{ }` | Lesson 6, section 11 | Not yet | — | — |
| Asking again and again, a one-way stream, a two-way socket | Lesson 7, section 2 | Not yet | — | — |
| An object can sleep while a page stays connected | Lesson 7, section 4 | Not yet | — | — |
| The runtime holds a WebSocket, and the object is only JavaScript memory | Lesson 7, section 5 | Not yet | — | — |
| A connection is a hint: a nudge, then the page catches up | Lesson 7, section 6 | Not yet | — | — |
| Checking who may open a live connection | Lesson 7, section 7 | Not yet | — | — |
| TCP has no rule about who speaks; HTTP adds one | Lesson 8, sections 2 and 3 | Not yet | — | — |
| The handshake: an HTTP request that asks to stop being HTTP | Lesson 8, section 4 | Not yet | — | — |
| Frames: kind, length and masking | Lesson 8, section 5 | Not yet | — | — |
| Why connections drop, and the two jobs of a ping | Lesson 8, section 6 | Not yet | — | — |
| What one-way and two-way mean on the wire | Lesson 8, section 7 | Not yet | — | — |
| Cloudflare `fetch(request, env, ctx)` as the Worker HTTP front door; routing inside one handler | Lesson 9, sections 1–3 | Not yet | Workbench plan 1 PR9, wrap spec | — |
| One `AsyncLocalStorage` instance; per-request `run()`; not a global map by recording key | Lesson 9, sections 4–5 | Not yet | Workbench plan 1 DL17, read context spec | — |
| Isolate placement not chosen by product code; concurrent requests may share one isolate | Lesson 9, section 3 | Not yet | — | — |
| Story id versus recording key versus ephemeral watch key; one run-store object per recording key | Lesson 10, sections 1–2 | Not yet | Workbench plan 1 RS1, WR3 | — |
| Time-ordered unique ids (ULID or UUID v7) for minted keys | Lesson 10, section 3 | Not yet | Workbench plan 1 WR3, DL34 | — |
| Tier 2 buffers keyed by ephemeral watch key; no merge by arrival time | Lesson 10, section 4 | Not yet | Workbench plan 1 DL20, DL33, DL34 | — |
| A picture stored as dots (raster) versus as drawing steps (vector, SVG); the byte arithmetic | Lesson 11, sections 1–4 | Not yet | — | — |
| SVG written into the page, so CSS can move one named part; `<img>` cannot be reached | Lesson 11, section 5 | Not yet | — | — |
| Layout, paint, composite: why `transform` and `opacity` animate cheaply | Lesson 11, section 6 | Not yet | — | — |
| A D1 database is a Durable Object running Cloudflare's query code; the choice is whose code sits next to the data | Lesson 12, section 1 | **Explain:** he said it himself in the Learn chat, 5 December: "d1 is build on do and has the pain of one query at a time", and later used it to challenge D1 for every business-wide store | Architecture decision 43 | — |
| One line per object, and the one exception: code waiting on something outside lets the next request in | Lesson 12, section 2 | Not yet | — | — |
| The boundary inside the store; read, decide, write with nothing in between; several steps in one trip | Lesson 12, section 3 | Not yet | Architecture decision 43 | — |
| One name, one object: why two objects can never share a store | Lesson 12, section 4 | Not yet | — | — |
| Readers added by load: numbered changes, in-order apply, "at least change N", start-up file, fingerprint | Lesson 12, section 5 | **Partly:** he proposed read copies chosen by load, not by region, on 5 December; the mechanism was built from that goal | Architecture decision 44 | — |
| Fresh for the asker: your own changes, what you were told, and the send check | Lesson 12, section 6 | Not yet | Architecture decision 45 | — |
| Where an object lives: its first request, a location hint, never moving | Lesson 12, section 7 | Not yet | — | — |
| Data as classes; on many machines, a copy (projection) cannot be avoided; truth against copy | Lesson 12, section 8 | **Explain, partly:** he framed Tend's data as classes and subclasses, "an app for a laptop, which just happens to run in a cloud" | Architecture decision 43 | — |
| A join over who is on which situation, instead of a graph database | Lesson 12, section 9 | **Explain, partly:** he said Tend has graph data but needs no graph database, and that no interactor may be rigid | — | — |
| Word index, trigram, meaning vector, combining two ranked lists by position | Lesson 12, section 10 | **Decide:** he chose trigram with an unbuilt fallback, and one meaning vector per situation from its current understanding | Architecture decisions 46 and 47 | — |
| A 30-day rewind is not a 30-day lifetime; a rewind can undo an erasure | Lesson 12, section 11 | Not yet | — | — |
| Where one object runs out: one line for questions, one line for changes, one place, 10 GB, one slow question, a person file's line; the cures: readers, batches, a split by key, a queue for copies | Lesson 12, section 12 | Not yet | Architecture decision 44; plan 7's outline | — |
| YAGNI and "if it can be done today" as two questions for each piece: build what is certain today; wait on a named measurement when the need is uncertain | Lesson 12, section 12 | **Decide:** on 5 December he chose option B: business knowledge's file waits for measurement | Architecture decision 43 | — |

---

## Strengths seen

- **He starts from the product's unit.** Given "one Durable Object per situation", he said at once that a tracker was needed, before being told one existed.
- **He remembers why a design choice was made.** He explained why the front door is a Worker and the situation worker is a Durable Object, and the record agrees.
- **He notices what is missing.** He insisted the person-to-situation link "has to be there". It was missing from the views, and he was right.
- **He drops his own idea when the facts say so.** He worked through a large cross-business idea, then saw for himself that each business's own channel already answers it, and scrapped it.
- **He refuses to follow fashion.** He asked whether TypeScript's popularity had a real reason, and asked for evidence even on a decision already made.
- **Tests a claim against production experience.** Running WebSockets on Kubernetes made the claim that an object sleeps sound wrong. That doubt was right on every fact, and testing it exposed a real bug in the lesson's page.
- **Says exactly where the confusion starts.** "You lost me at bindings" came with seven precise questions, and answering them exposed mistakes in the lesson.
- **He catches contradictions.** He saw that lesson 3 banned AI from tests, while naming a simulated story with real AI as a test.
- **He finds where parts meet (5 December 2026).** He saw that the registrar's own needs were met while its meeting with memory and knowledge was not: "The requirements of the interaction between registrar and memory and knowledge were not met."
- **He reduces a product to its parts (5 December 2026).** From "D1 is built on durable objects" he asked what D1 adds, and kept asking until the answer reversed the storage decision.
- **He brings stories that test a design.** The owner's t-shirt refund and Kabir's count, brought on 5 December, broke a summary-only index and shaped the final classes.

---

## Misconceptions found and corrected

Each of these came up in his own words on 4 November 2026.

| What he thought | What is true | Where it was corrected |
|---|---|---|
| In Postgres, things do not queue up | They queue at the pool, at a row, and at the CPU | Lesson 1, section 4 |
| Debugging needs analytical data | Debugging one conversation is a lookup by one ID | Lesson 1, sections 10 and 11 |
| A database can be given more compute | D1 and Durable Objects have no such dial; you add more of them | Lesson 1, section 4 |
| A database per business removes the bottleneck | It protects businesses from each other, not a busy business from itself | Lesson 1, section 7 |
| The status-check service gives the book of waits its time | Time comes from the alarm the situation worker sets | First verdicts, 4 November |
| Corrupted data is a networking problem | The real causes are bugs, old code during a deploy, and AI output | First verdicts, 4 November |
| One Worker per contact | One front-door Worker per business, in the record | Lesson 1, section 5 |
| An index on a column lets you query by that column, whatever the column order. He said "every waiting situation" could read the index, when the index is sorted by person first | An index helps from its leftmost column onward; that query reads the whole index | Lesson 2, section 6; revisit |
| `CREATE INDEX` is rare because indexes are not needed much | Primary keys bring one automatically, and a scan on a small table is invisible | Lesson 2, section 4 |

| `as` is a typecast, as in Python | It converts nothing; it only tells the checker a story | Lesson 4, section 6 |
| Type checking might be switched on or off for an AI's output | No checker exists while running; only a shape check protects there | Lesson 4, section 6 |
| Reading the version number after saving proves the save worked | Another part could have raised it, and without await the save may not have finished. The save's own answer is the proof | Lesson 4 conversation, 4 November |
| A carrier's answer is handled inside the book of waits | The tool returns evidence, and the worker saves the claim through the registrar. The book is only a list | Lesson 4 conversation, 4 November |

| Pydantic makes Python enforce types at run time | It checks one moment, when a model is created. Python enforces no hints | Lesson 5, section 2 |
| Node simulates the browser | Same engine, different powers | Lesson 5, section 3 |
| Python is going down, and experienced developers are leaving | It is growing; the second claim has no evidence I could find | Lesson 5, section 5 |
| Cloudflare treats Python second because Python is weak at web | Its design runs only JavaScript and WebAssembly | Lesson 5, section 7 |
| A binding is a simple secret | `env` is key-value, but a binding's value is a live object with methods, and it holds nothing you could print | Lesson 6, section 11 |
| `getByName` could be called on the class | It belongs to the door. The class is the blueprint for one object | Lesson 6, section 11 |
| `newestVersion() { }` is a call | It is a method being defined. A class body has no `def` | Lesson 6, section 11 |

These came up on 5 December 2026, in the storage conversation.

| What he thought | What is true | Where it was corrected |
|---|---|---|
| Cloudflare is always running, so Durable Objects keep their data like a running program | An object sleeps and its working memory is wiped; only what it saved survives | Lesson 12, section 2 |
| One Durable Object per business removes D1's limit | It is the same single line as one D1 | Lesson 12, sections 1 and 2 |
| One Durable Object can hold several SQLite files | One object holds one SQLite database | Lesson 12, section 4 |
| Two objects can share one store ID, or one SQLite file can be copied into many objects | Each object's name is unique and its storage private; readers are built by Tend's own code | Lesson 12, sections 4 and 5 |
| A Worker could open an object's SQLite through a store ID | Storage is reachable only inside its object | Lesson 12, section 4 |
| Any SQLite extension can be installed | Objects support a subset, which includes word search | Lesson 12, section 4 |
| A Durable Object holds 10 GB and D1 only 500 MB | That compares two plans; on the paid plan both hold 10 GB | Lesson 12, section 1 |
| Memory and knowledge does not care about the person | It must, whenever it searches records about people | The storage conversation, reply 2 |
| An object for a user in Singapore runs in Singapore | It is set up near its first request and never moves | Lesson 12, section 7 |
| D1 and Durable Objects keep only 30 days of data | 30 days is how far back a restore reaches | Lesson 12, section 11 |

**Watch for:** the word "worker" means three things, and this causes confusion (lesson 1, section 1).

---

## Mistakes the teacher made

Recorded so they are not repeated.

- **An overstated conclusion.** The teacher said Meera's reply "waits in line" for about 8 minutes during a campaign. The arithmetic was right, but she would not wait that long. Corrected in lesson 1, section 7.
- **Technical names.** "state" meant nothing to him. He asked for product-minded names, even long ones, as long as they follow technical convention. From lesson 2 on, the examples use them.
- **Comparisons instead of bytes.** Even after being told, the teacher still described sockets with radios and phone calls. Swaraj: "Explain me how, why, exactly. This is not how you teach me stuff." Lesson 8 was written from the real bytes.
- **Wrote memory where Swaraj could not reach it.** Told on 4 November to keep memory in the project, the teacher kept writing to the hidden folder as well, and treated that as following the rule. Swaraj had to say it twice. Memory now lives only in `agent_memory/`.
- **Results and metaphors instead of the mechanism.** Lesson 7 first called a WebSocket "a phone call", and reported that an object sleeps, without saying who holds the connection or how that was measured. Swaraj: "Do not just tell me the results. Tell me what you did, how you did it." Section 5 was written with a by-hand test.
- **A page with no heartbeat.** The first version of lesson 7's page sent none, although Cloudflare closes quiet connections. Swaraj's mention of ping and pong led to finding this.
- **Labelled files by role.** The teacher called one file "the Worker" and another "the Durable Object", named an object after a person, and said a Worker could reach nothing outside its bindings. Swaraj: "You lost me at bindings." Those questions exposed all of it. Lesson 6 was rewritten, with each claim tested by breaking the project on purpose.
- **Simplified too far.** A shortened snippet cut a method's body and hid the `import`, which raised two new questions. Swaraj's instinct about the missing import was right.
- **Staying current.** The older test plugin and the older `migrations` list had both been replaced. Checking Cloudflare's docs first avoided teaching them.
- **Agreed too fast.** The teacher proposed a whole new part for people across businesses, and told Swaraj one chat per business was the wrong product. The facts were already in front of it: each business has its own channel. He saw it first. He had asked to be challenged, and he was not.
- **Overstated a rule.** It said a trustworthy test uses no AI, and also named a simulated story with real AI as a test. He caught it.
- **A careless example.** Lesson 1's query used "not equal", which an index cannot jump to. Corrected in lesson 2.
- **A jargon-heavy first explanation.** "One thread" and "transaction" were used before they were taught. Swaraj said so, and asked for a lesson from the ground up.
- **Wrote the lessons in the wrong folder (4 November, corrected 11 November 2026).** The teacher put every lesson and this record in `knowledge_base/product design and engineering learning/`, and the factory file said that was their home. That folder is for product-design study and for building product engineering, which designs every component of Tend. Swaraj: "The teachings and memory does not go in there. It goes into the agent memory." They now live in `agent_memory/teachings/`.
- **Tools before foundations (10 November 2026).** The teacher explained Vite, esbuild and modules while Swaraj could not yet read the language they serve. Swaraj: "I don't even understand how to read TypeScript. I don't even understand TypeScript itself." So the rung shown for every TypeScript concept above stays at "Not yet", whatever lesson 4 taught. He must be able to read TypeScript before he reviews plan 1's code.
- **Compared products by their labels (5 December 2026).** The teacher defended D1 for the business-wide stores with two reasons: "A Durable Object answers only the methods we write for it", and "Nothing here needs code next to the data." Swaraj: "The reasons you are making are not making sense," and "you are strictly rigid on the idea of a D1 database." Reduced to its parts, D1 is a Durable Object running Cloudflare's code; the first reason was the point, and the second was false. The rule now: reduce each product to its parts before comparing.
- **Got a fact backwards (5 December 2026).** The teacher said a business-wide meaning search might lose a person's matches once cut down to them. Vectorize filters first, then ranks.
- **Proposed against a decision without saying so (5 December 2026).** The teacher put business knowledge in a Durable Object, silently contradicting the 4 November decision, then withdrew it. A proposal that contradicts a decision must say so.
- **Gave a wrong reason (5 December 2026).** The teacher said a person's conversation manager would make the registrar's writes wait behind its AI calls. While an object waits on a call across the network, other requests may run; the real reason was one writer per object.
