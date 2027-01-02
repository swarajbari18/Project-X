# Environments, simulation and the whiteboard

This file says where Tend runs on its way to customers, how it is tested before it gets there, and how Swaraj sees what it is doing. Swaraj asked for it on 4 November 2026, because these ideas were "scattered around".

**Status.** Each point carries one word:
- **Decided:** Swaraj said it. His words are quoted, with obvious dictation slips fixed in square brackets.
- **Proposal:** the assistant's addition. It waits for his yes.

The factory file carries a short version of this. This file holds the detail.

**Words used here.**
- **Tend** is the product. **The factory** is how Tend gets built: learn, plan, translate, review, record, for one component at a time.
- A **component** or **part** is one piece of Tend. The first one being built is the Situation Registrar, which saves each business problem's history. Older files call it the situation record.
- **Meera** and **Priya** are made-up customers used in Tend's stories. A **story** is one worked example Tend must handle correctly.
- **Level A** is Tend's permanent record of what it did. **Level B** is a temporary, detailed record of what the code did, kept only for review.
- A **Durable Object** is a small Cloudflare program with its own private SQLite database. **SQLite** is a small database kept in one file. **D1** is Cloudflare's SQL database.

---

## Why this exists

Swaraj's reason (**Decided**): "Stories and simulations are the only thing that will save us from creating slop of a product that no one will use."

He also cannot follow this work in a terminal: "If I do this in the terminal, it would be extremely impossible for me to track how the states are changing." And: "scrolling endlessly at the terminal itself has some character limits. It is just useless."

So testing and seeing are one job. A test Swaraj cannot watch does not teach him anything, and the factory exists to make him an engineer.

---

## The road to customers (Decided)

```text
 1. LOCAL ──────▶ 2. SIMULATION ──────▶ 3. BETA ──────▶ 4. PRODUCTION
 Cloudflare's      Real Cloudflare,      Real Cloudflare,   Real customers
 tools on this     simulated people      a few real people
 machine           and businesses
```

| Stage | Swaraj's words | Who is in it | Moves on when |
|---|---|---|---|
| Local | "we will use all the Cloudflare local development technologies, whether it be Cloudflare Tunnel, Cloudflare Workers, whatever it is, we'll try to run it locally" | Scripted actors | The component's tests pass |
| Simulation | "it is just the beta environment with our simulation agents and our simulation environment on top of it, with our simulation observability and traceability stack on top of it" | Agents playing everyone | "first evaluate, to measure, to gain evidence, and then to show that this is how I know this will perform good" |
| Beta | "we check everything of how the consumer will see it … What the consumer will see, what the consumer will experience" | A few real people | Swaraj is satisfied with what they experience |
| Production | "after those points will we push that to production" | Customers | — |

**Each stage is separate (Decided).** "the environments themselves will be different. So databases etc. will be different. So in production the businesses that we have, those businesses will not exist in beta, and those will not exist in simulation."

**Branches (Decided).** "main branch should carry the simulation. On top of that, we'll have to have some beta and a production branch or whatever, but this is something to be done later."

**Everything stays in beta until launch (Decided, 5 November 2026).** "Every component we build, we will locally build it, test it, then we will send it to simulation. Then after sending it to simulation, we'll, if it passes, we'll send it to beta, and then everything will be in beta for the longest of times. Until the product is complete, before launch, nothing will be in production. Just when I think everything is ready to launch, I'll send it to production, I'll test everything there, and then I will launch". And: "beta is until the point we launch the product, is our production branch, or the let's say the production development branch".

---

## How much gets built (Decided)

"We are not building some sort of a demo or something. We have to build everything, right? So it might not be complete in like one plan, but one component might have different multiple plans that build on top of it."

So a component is finished when all of it works, however many plans that takes. The first thin slice is still the first end-to-end check. It is no longer a limit on how much of a component gets built.

---

## The simulation (Decided)

**Everyone is played by an agent.** "Simulation will have an agent as Priya, an agent as Meera, an agent as 50,000 different agents, let's say, right? And we have an agent for the owner, we have agent for the employees, etc., everything."

**Different kinds of everyone.** "We'll test for 2-3 different types of businesses. In that, we'll test for different types of customers, different types of employees. Some employee might be grumpy, some might be nice and good, some might cause their owners a lot of troubles. We'll test with multiple personalities of owners."

**Built piece by piece.** "Every component will build its own part of the simulation layer."

**What it is free to do.** It is "not bound by any compliance", because "It is our environment, it is my environment, where everything is done is being done by our agents."

**What it gives back.** "high quality of traces of agent runs, from which we can use to tune our LLM's reasoning for product learning, right? Not business learning." It shows "how the memory and knowledge layer is learning, how each component is interacting with each other, how the LLMs are performing, how our prompts are performing."

**What happens when you click start (Decided).**
- "Simulation is just for me where every single thing is simulated, all the businesses are simulated, all the data is seeded."
- A business starts as any real one does: "with empty data, which will we first go through our configurations cycle, the onboarding thing, how we log in, how we log out".
- "Once we start the simulation, I just click on start. Our agent comes up. It asks for the onboarding. I do not type anything. We have an owner who is a simulated agent. We gave it a personality. He goes and types everything in, and we just observe what is happening."
- "Every single thing will be an agent. Wherever a human input is required, that would be agent. Employee would be agent. Owner would be agent."
- Only product builders can see it and step in: "Only I, as the product builder, or the other engineers who are working on it, or you are also a product builder in that sense, will be able to see this and will be able to interact. Where interaction of product builder is necessary, the product builder will not be simulated."

**How "seeded" and "empty" fit (Decided, Swaraj confirmed).** The business starts empty. The world around it is seeded: the customers who will write in, their orders in the simulated order system, the simulated carrier and payment provider.

**Sign-in and onboarding come later (Decided).** "I don't think they have to worry about sign in and onboarding at this point. It will happen after everything is built, when we start to interact with this." So early simulations start with a business already set up. The click-to-start above is where this ends up.

**Simulation uses real AI models (Decided).** "simulation, I want AI models. I don't want an excuse that since test cannot have randomness and we put simulation in end to end." So a story never replaces Tend's AI with something fake to make the result repeat. It is checked on what must always be true, not on exact words. Lesson 3 explains how.

**Stories only check.** Stories "do not inspire build. They confirm whether our build is correct or not." They live in `story_registry.md`.

---

## The whiteboard (Decided)

This is the name used here for what Swaraj described. He has not named it.

**What he wants to see.**
- "I want to see my components on a whiteboard. I want to see them light up. I want to click on it. I want to see the states, how they went through, what was the data coming in, what did it process, what was the data going out, all the states."
- "when Meera says I want to track my refund, I see how the message is going. I see the conversation manager block lighting up, right? I see what is happening there. I see the situation record block lighting up. I see the memory knowledge layer block lighting up, what they are contributing to the context."
- "I should see a context window, whatever is happening. How is the processing going on? What is the reasoning that the agent is taking?"

**Walking through a finished run.** "Even if after the test has been completely run, I should be able to walk through it like part by part, like how in VS Code, if you want to run a program and you just click on a red dot, you can walk through it, right? Like by pressing the next button, you can walk through each of the states."

**Everywhere, not only in tests.** "even in the testing and even in the production environments, we need a observation UI UX, so that I can see the changes in the states." **Changed on 5 November 2026:** the whiteboard is for local and simulation, and beta and production get a separate dashboard. See "The dashboard for beta and production".

**While developing locally (Decided).** "while I'm running something local, right, in that development process, instead of reading the logs from my terminal, I would rather have it on some sort of a local UI, right? So that might not be logged, it just might be stored in the SQLite file or a JSON file or whatever, and it can be just shown to me."

**Where the data sits.** Decided: state changes are not shown in the terminal. The SQLite file is his suggestion: "it might be storing into the second type of logs which are there to see the state changes, might be a SQLite file then, right? We do not show them on the terminal. Those logs are a SQLite file that we can just track and show on a proper UI/UX." The "second type of logs" means Level B.

---

## What the plan still needs (Proposals)

Swaraj asked for gaps to be found. These came from reading the plan against the design. The first has since been decided by Swaraj. The others are not decided.

**1. Same code, separate resources (now Decided).** "Simulation is just beta" cannot mean they share databases.
- If beta's real people and simulated agents shared storage, "not bound by any compliance" would be false for the real people's data.
- The security research records this exact failure: a test copy of the code was connected to the real customer database, so engineers ended up chatting with real customers.
- The architecture already has the rule: the simulation environment "runs on seeded test data only, never on real business data. The builder sees everything there, because none of it is real."
- So simulation runs the same code as beta, with its own databases, its own keys, and only made-up data.

**2. Simulated outside systems.** Swaraj's list covers people. Many stories turn on a system instead, so these need simulating too:
- a carrier that goes quiet (kind 2);
- a payment provider that never answers (kind 1);
- two sources that disagree (kind 9);
- WhatsApp changing its rules (kind 12);
- an MCP server that changes its tools.

Each keeps its own ledger, so a test can compare what Tend claimed with what really happened. This matters. In the research, an agent closed 140 refund tickets, and 41 of those refunds never reached the payment system.

**3. A clock the simulation controls.** Priya's follow-up is due Thursday at 10:00. A refund can take days to become final. A three-day wait cannot take three days to test. So no code reads the time directly. It asks one clock, and the simulation moves that clock forward.

**Open, not yet checked:** a Durable Object has an alarm that wakes it at a set time. Can that alarm be made to fire early in a deployed environment? The first plan must answer this.

**4. Breaking things on purpose.** The Situation Registrar's rules matter most when something fails. So the simulation must be able to do these on request:
- kill a part right after a save;
- drop a notice (the short internal message that a new version was saved);
- deliver a notice twice;
- slow a database down;
- deploy new code mid-run.

Without this, those rules are never tested, because a normal run never hits a failure.

**5. Two kinds of actors.**
- **Scripted actors** follow a fixed list of steps, with no AI. They are free, repeatable and fast. Use them for volume, and for this first component.
- **AI personas** are AIs playing the grumpy employee and the difficult owner. Use them for behaviour, in the tens.

Why not 50,000 AI personas? Tokens are the pieces of text an AI reads and writes, and each one costs money. Assume each person takes 5 turns, at about 2,000 tokens a turn. That is 50,000 × 5 × 2,000 = 500 million tokens for one run, before Tend's own AI calls. So, for a pure volume measurement, scripted actors can stand in for the people. Stories that check behaviour always run with real AI. The Situation Registrar has no AI in it, so its own load test needs none anyway. How to measure the whole system at 50,000 people is still open.

**6. Two ways of stepping.**
- **Walking a finished run** is always possible, because every event is saved in order. Each "next" shows the following event. This comes first.
- **Stepping a live run** means pausing real parts mid-flight. This only works if a scheduler in the simulation releases one event at a time. It is harder, and comes later.

To replay a run exactly, the store must also keep each AI answer, so a replay does not ask the model again.

**7. Production's whiteboard shows less.** (Replaced on 5 November 2026 by the separate dashboard. The limits below still bind that dashboard.) Swaraj wants it in production too. The architecture limits what the builder, meaning Swaraj and the product team, may see there:
- "The builder sees only the masked and renamed views of what it built." So a real person appears as "Customer 1".
- "To see a live business's internals, the builder needs the business owner's permission."

So there is one whiteboard with two data sources. The simulation shows everything. Production shows only Level A, with names hidden, unless the owner has given permission.

**8. What simulation cannot prove.** The factory's study of Tend's AI says: "only a confirmed customer outcome says an ask was answered". A simulated Meera saying "thanks" is not that. So simulation traces are strong evidence about how the machinery behaved, and weak evidence about whether real customers are served. Tuning prompts only against simulated people risks a Tend that is very good at pleasing simulated people. Beta exists to catch this.

**9. Local cannot measure load.** Cloudflare's test tools run "fully-locally using Miniflare". That is right for logic, and wrong for throughput, because the real network and the real single thread under load are not there. So load is measured in the simulation environment only.

**10. Signing in, for an agent (later).** When sign-in is built, the simulation will need a test sign-in provider for its agents, which real people's accounts never touch. Swaraj moved this until after everything else is built.

---

## The dev log (9 November 2026)

This replaces the collector as the way lines reach the whiteboard. The 5 November section below stays as the record of what was tried.

**What Swaraj decided, in his words.**
- **Two purposes, two channels.** "The tail collector from Cloudflare, the purpose of that is observability and traceability of production code or whatever code is being deployed. This log is for development." The collector stays a candidate for the beta and production dashboard.
- **Our own function.** "We'll have a function called log dev". It "does not print anything in the terminal but instead sends it to our service that we have running". It is called `devLog` here.
- **Anything can be sent.** "we do not even need a string type limit". And: "the devlog function that we have, will take care of all the linkages".
- **Depth changes with the stage.** In development: "each and every single function I want to see". In simulation: "some 10-20 upper class components that we want to visualize how they are interacting with each other, basically the agents and the environment". In beta and production, the code "does not even basically run or even waste a single millisecond on this devlog function".
- **A switch.** "there has to be some sort of an environment variable that enables the level of logging with this function".

He said this is the answer he expected from the start. The factory records the same want from 13 September: detailed review logs that "can be switched off in a config file". It was designed as a review logger that does nothing at all when off.

**How it works (the assistant's refinements, from the tests below; accepted on 9 November 2026, when he said "go with your recommendation").**
1. **One dev log service, on both stages.** The service is a small Cloudflare program, separate from Tend, with its own Durable Object. It runs under `wrangler dev` on the laptop, and on Cloudflare in the simulation. A plain program on the laptop also received every line, but code running on Cloudflare cannot reach the laptop.
2. **Tend never waits for it, and its errors never reach Tend.**
3. **Lines go in batches,** not one call per line.
4. **The front door hands each send to the runtime to finish** (`ctx.waitUntil`). Cloudflare's docs say unfinished work may be cancelled once a response is sent. The laptop did not cancel it.
5. **"Off" is fixed when the code is built, and the build deletes the code** (the `minify` setting). A machine check can confirm that a beta build contains no dev log code. This also means no development data can reach beta, because nothing exists to send it.
6. **Each call is written as a check first, then the line,** so a level switched off costs one check, and the line's data is never built.
7. **What may be sent.** The payload may be any data. `devLog` adds the fixed fields: run, call, called by, position, part, where, and moment. Functions and open connections cannot be sent. Cloudflare's docs limit one stored row to 2 MB.
8. **Two levels:** `component`, for crossings between parts and agents, and `detail`, for functions and saved changes. Development and simulation record both. Beta and production keep none.

**Measured on the laptop, 9 November 2026** (wrangler 4.157.0; the code was deleted):

| Test | Result |
|---|---|
| Tend's request, without and with one dev log line | About 21 ms and 27 ms. Waiting for the send cost the same, and the cause is not known |
| Lines stored | 300 of 300, no duplicates, about 6 ms after sending |
| Dev log service broken on purpose | Tend answered 200, and the next line was stored |
| Dev log service not running at all | Tend answered 200 to 20 of 20 |
| 100 and 1,200 lines from one call, one send each | The call took 683 ms and 7,536 ms. All lines were stored |
| Sends from the front door without `ctx.waitUntil` | 50 of 50 stored on the laptop |
| A plain program on the laptop as the service | Received 50 of 50 |
| 300 switched-off calls with an expensive line, switch read while running | 36 to 39 ms |
| The same, switch fixed when building | 0 ms |
| What the built file contains, switch off and `minify` on | 121 bytes, with no dev log code in it |

Cloudflare's docs limit the calls one invocation may make to "internal services" to 1,000 on the free plan, and 10,000 by default on the paid plan. That is a second reason to send in batches.

**Simulation records everything, and shows depth on request (Decided, 9 November 2026).** This evolves the assistant's recommendation, which was full detail switched off by default and switched on while running.

His words: "In simulation, we will have the option to see the full each and every detail if I turn on the thing, or even in the particular component, if I click inside the component and I open that, then that specific component also I can see in full detail". And: "all the logging will still be there, right, and will be recorded. I might not necessarily want to see the live logs in simulation for each and every detail, but when I open the component, I should be able to see how each and every data changed. That is a must". And: "we can choose to expand all the components in detail, in depth, and see how things happened in each of them."

So, in a simulation:
- `detail` lines are always recorded.
- The live view shows `component` lines.
- Opening a component shows every change inside it, line by line, live or after the run.
- He can expand every component at once.

Recording and showing are separate decisions.

He said: "with this I think the whiteboard design is to be complete in terms of the product design." The screens themselves are still to be tried as HTML and CSS experiments before the plan is handed over.

**What this costs (the assistant's caution).** Recording everything in a simulation adds dev log traffic to every run. The Registrar's full replay (its plan 7, plan 8 before 9 November) measures load, so it must either separate dev log traffic from Tend's own, or run once with `detail` recording off, or its numbers will include the logging. One run store per run may also become too slow at simulation volume, as noted under "Conditions to test later".

## How the whiteboard works (5 November 2026)

**What Swaraj decided.**
- **One whiteboard.** "A whiteboard will be shared with the simulation". And: "why would we make two different things, right?"
- **It is a developer tool.** "that live connection, is not part of the product, right? It is part of the developer tool."
- **Cloudflare's collector carries the lines.** "for the working of the whiteboard, I agree we should just use the Cloudflare's tail collector. It will give us a great boost. We're already using something that is maintained by Cloudflare's product team". **Replaced on 9 November 2026** by the dev log, above.
- **Full data comes from SQLite.** "we can always read the database, the SQLite file, to get the exact context there". And: "after the run is over ... I can just open each component and see what happened there."
- **What the simulation adds.** He expects "all the agents, that the personalized agents that would act as the owners, the employees, and every other interactor" to be the extra things on the whiteboard. The assistant says this list is incomplete; see requirement 19.

**Swaraj approved everything below that was marked a proposal, on 5 November 2026.** "I agree with all of your proposals. Consider them approved." And: "I think the whiteboard is part of plan 1."

**How the pieces fit (Decided).**

```text
Tend's code          prints one small line per event, and knows nothing else
     │               Cloudflare's runtime hands the lines over
     ▼
the collector        a small program, separate from Tend
     ▼
the run store        one Durable Object per run, with its own SQLite file
     ▲
     │               "what comes after number 41?", about twice a second
the whiteboard page  plain HTML, CSS and TypeScript

"see full data" on the page ──▶ reads the component's own SQLite, through its Durable Object
```

The same files run under `wrangler dev` on the laptop, and on real Cloudflare for the simulation. Who plays the people (scripts or AI) and where it runs are two separate questions. A run is the unit here, just as a situation is in Tend, and nothing about a run enters a business's storage.

**Rejected, with reasons.**
- **A WebSocket:** it lets a Durable Object sleep and talks both ways. A viewer with one person watching needs neither.
- **Reading the terminal, or a file from it:** Cloudflare's machines have no terminal. A laptop program cannot serve a long simulation, or other engineers.
- **Tend calling the run store directly:** a broken store failed Tend's request, and waiting on that call could let other requests slip in, so Tend could behave differently when watched.

**Measured on the laptop, 5 November 2026** (wrangler 4.157.0; the code was deleted; nothing has run on real Cloudflare):

| Test | Collector | Streaming collector | Direct call |
|---|---|---|---|
| Lines stored | 150 of 150, in order | 150 of 150, in order | 150 of 150, in order |
| Store or collector broken on purpose | Tend carried on | Not tested | Tend's request failed |
| Line printed before a 3-second wait | 3 seconds late | On time | On time |
| 300 KB in one line | Lost | Lost | Saved |
| Time added per request (base about 22 ms) | About 9 ms | About 4 ms more | About 6 ms |
| Documented by Cloudflare | Yes, paid plans | Nothing found | Yes |

Also measured:
- **Different paths:** the same code with three different inputs gave three different call trees, rebuilt only from the printed lines.
- **Arrival order is not the order things happened.** A Durable Object's lines are handed over when its call ends, so inner calls arrive before the calls that started them. So the timeline must come from the tree, never from arrival.
- **Linking calls under load:** with 60 messages at once to one object, the runtime's `AsyncLocalStorage` linked 240 of 240 calls correctly. One plain variable linked 183 of 240.
- **Cutting:** lines are limited per call. About 890 small lines fitted in one call, and the rest were dropped. The runtime sets `truncated` when this happens.
- **Reading full data later:** after 15 idle seconds, the whiteboard's program read rows of up to 2.5 MB from another program's object. Cloudflare's docs limit a row to 2 MB, so the laptop does not enforce that limit.
- **Crashes and alarms:** a line printed just before a crash was stored, and so was a line printed inside an alarm with no request.

## What each line says (Decided)

Swaraj: "before a component, I want a log of the data going in, then I want how the data changed within the, and I want the log of data coming after, so that I can see the state change."

| Field | What it holds |
|---|---|
| `run` | Which run this belongs to |
| `call` | This function call's own number |
| `called_by` | The call that started this one |
| `position` | Which of that call's children this was |
| `part` | The component, in product words |
| `where` | The class and function |
| `moment` | `went in`, `changed`, or `came out` |
| `outcome` | `ok`, or `refused` with the plan's rule |
| `changed` | Each field, from what to what |
| `full_data` | Where to read the whole thing. It must point at something that never changes, such as a version |

**What gets a line.**
1. Every call that crosses from one component to another.
2. Every public function the plan lists: going in, and coming out.
3. Every saved change, naming the field.
4. Every refusal, naming the rule.

Private helper functions get no line. For those, Cloudflare's docs say breakpoints work on the laptop in DevTools and VS Code, which is the "red dot" Swaraj asked for.

A went-in line with no came-out line means the call is still running, or it crashed.

**Level B default (changed, Decided).** On 13 September 2026 he decided B1 in development. The whiteboard needs function going-in and coming-out lines, which is B2, so development is now B2.

## Whiteboard requirements

**Decided, in his words above or on 4 November:**
1. One whiteboard, with the same code, on the laptop and in the simulation.
2. Components light up as they run.
3. Clicking one shows what came in, how it changed, and what went out.
4. A finished run can be walked with next and previous.
5. Nothing needs the terminal.
6. It shows which function called which, in this run, because the path differs from run to run.
7. Those links can be seen as the run happens. On a slow step the collector was 3 seconds late, and inner calls arrive first. So calls appear as soon as their order is known, about a second behind, and a late step is marked. Streaming may fix the delay, and needs a real Cloudflare test.
8. The full data of any step can be read after the run.
9. In a simulation, agents appear as parts too.

**Proposed by the assistant, approved by him on 5 November 2026:**
10. Tend's code does not know the whiteboard exists, and a broken whiteboard cannot stop Tend.
11. It says what it does not know: a line missing, a call cut short, a step still running.
12. The blocks stay in the same place in every run, and only the lit path changes. Parts not built yet appear as quiet outlines marked "not built", and cannot be clicked.
13. Pressing next changes the screen within a tenth of a second.
14. The screen shows every name and value exactly as the code recorded it. Product words live in the code's own names, so a name on the screen can be searched for in the code.
15. Each step can be marked pass or fail, as the factory's golden walkthrough requires.
16. The expected story can sit beside what really happened, for review by prediction.
17. Two runs can be compared side by side on the same map.
18. A word always carries the state, and colour only supports it. Red is used only for what failed.
19. In the simulation only: a start button, stepping in as a builder, a lock on the address, and views by business and situation when thousands of agents are running.

**First version (Decided, from the design learnings):** Plan 1 includes all decided whiteboard requirements 1–19 that apply on laptop and simulation; first story used to prove walking may be one run, but the built whiteboard is not limited to one feature

**Trying the screens before the plan is handed over (Decided, 5 November 2026).** "While we are designing the UI UX, we will use Mobin's MCP, and we will first, before handing out the plan, try out some HTML, CSS designs and try to see through those. Like you do experiments, we'll try to see some experiments where I can see and have a feel for the UI UX as well." The assistant reads "Mobin" as Mobbin, a library of real app screens. He has not confirmed that reading, and no such connection was present in this session on 5 November.

**Each component adds its own piece:**

| A component adds | Example, for this first component |
|---|---|
| Its block on the whiteboard, and what clicking shows | A situation's versions in order, its state, its waits, and each notice with where it went |
| Its scripted actors | Scripted writers that make the saves each story makes, with no AI |
| Its simulated failures | A crash after a save, a lost notice, a duplicate notice, a stale save |
| Its checks | A version reads the same forever; the book rebuilt from the versions matches the live one |

This component has no AI in it. So it can be built and watched completely before any other part exists.

## Conditions to test later, and when

Swaraj: "Keep this stored somewhere in the whiteboard so that we know when to test this."

**Changed on 9 November 2026.** The whiteboard now gets its lines from the dev log, not the collector. So these no longer apply to the whiteboard: the 256 KB limit, the `truncated` flag, and lines arriving after a call ends. The rest stands.

**When the first AI step is built:**
- A line carries a summary and a pointer, never the full context. The limit applies per call, so several steps inside one call share it. Lines of about 300 to 400 bytes allow roughly 500 per call (the assistant's arithmetic).
- That AI step saves the exact input and output it used, where the whiteboard can read them. Today's design keeps memory and knowledge's packages only "as references", so the exact context would not otherwise exist. Replay needs these saved too.
- Every part with an AI step has a home the whiteboard can read. The design says Durable Object for the conversation manager and the situation worker. No home for the communication layer's writing stage, or memory and knowledge's AI part, was found in those parts' files.
- A context over 2 MB is split across rows. The laptop will not catch this, so test it on real Cloudflare.
- The page shows a warning when the runtime reports `truncated`.
- A slow step's lines appear on time. If the streaming collector is not usable, the block lights up late, and the page says so.

**On the first deploy to real Cloudflare:**
- The collector receives every line, and how late.
- Streaming works, and whether Cloudflare supports it.
- Lines cut, and lines lost.
- How the clock behaves: deployed clocks only advance after input or output.

**In the Registrar's full replay (its plan 7, plan 8 before 9 November):**
- One run store at simulation volume. The research gives about 200 to 500 saves a second for one Durable Object. If that is too few, split the store.

## The dashboard for beta and production

**Decided, 5 November 2026.** "there we need some other kind of a dashboard, which is a requirement of future when we deploy it, right? But you have to record it somewhere, because we'll eventually also have to make the dashboard in as a part of this component only, because we will deploy it to production." He describes it as "more of a dashboard like a Datadog", and says Cloudflare's own tools "are all over the place, so we have to make something ourselves so that we can manage our production and beta applications properly, where all the GDPR compliance and other guidelines apply."

It is not designed yet. Its place is `knowledge_base/implementation_specs/workbench/spec_02_beta_and_production_dashboard/`.

**Changed, Decided, 9 November 2026.** The dashboard is part of the workbench, not the Situation Registrar: "the final dashboards will also be a part of the workbench". The workbench is the component every other component uses, and the whiteboard is in it too. The dashboard is built after the Situation Registrar is complete.

**What already binds it.** The builder sees only masked and renamed views, and needs the owner's permission to see more.

**The assistant's cautions (approved by him, 5 November 2026):**
- The collector can feed a dashboard, but it promises no delivery that was found in its docs. A dashboard may miss a line, and Tend's permanent record may not. So the permanent record cannot rest on it.
- The collector also receives request headers and approximate location. In beta, it must save only what it needs, and printed lines must hold no personal data.

**Each component adds its own piece:**

| A component adds | Example, for this first component |
|---|---|
| Its block on the whiteboard, and what clicking shows | A situation's versions in order, its state, its waits, and each notice with where it went |
| Its scripted actors | Scripted writers that make the saves each story makes, with no AI |
| Its simulated failures | A crash after a save, a lost notice, a duplicate notice, a stale save |
| Its checks | A version reads the same forever; the book rebuilt from the versions matches the live one |

This component has no AI in it. So it can be built and watched completely before any other part exists.
