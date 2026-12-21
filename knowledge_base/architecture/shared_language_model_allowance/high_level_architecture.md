# High-level architecture — the shared language-model allowance

This file is the high-level architecture of one part of Tend: how every caller shares one provider allowance. It builds on three earlier files in this folder:
- `level_1_problem.md`: the problem and what must be true.
- `level_2_organisation.md`: the parts and their rules.
- `level_3_mechanism.md`: the Cloudflare pieces.

Those files keep the reasons. This file says what is built, part by part, how the parts move together, and how to know each part is right. The low-level spec (`low_level_spec.md`) is written from this file, and from it alone. Items marked **Open** are not decided. They must be decided before the low-level spec is written.

---

## 1. The problem in one sentence

Many parts of Tend, working for many businesses, need answers from one outside language-model service that accepts at most N requests in any 60 seconds. Each request must get a time at which it may be sent. No request may be held anywhere except where it already lives.

## 2. Words

- **Tend.** The product. It does ongoing work for many businesses at once.
- **Situation.** One ongoing piece of work Tend does for one business.
- **Provider.** The outside company whose language-model service Tend calls.
- **Prompt.** The text Tend sends to the model.
- **Allowance.** The number of requests the provider accepts in any 60 seconds, for one account and one model. It is one configured number, N. N is 40 today.
- **Cloudflare.** The company whose servers run Tend's code.
- **Event.** One piece of work a Cloudflare program handles from start to finish, such as one incoming question or one alarm firing.
- **Durable Object.** A Cloudflare program of which exactly one copy runs at a time for each name. It handles one event at a time. It has its own small SQLite database file next to it. A **row** is one line in one of its tables.
- **Cloudflare Worker.** A Cloudflare program that runs as many copies as needed. The copies share no memory.
- **Binding.** A setting that lets one Cloudflare program call another directly by name, without going over the public internet. A **service binding** reaches a Cloudflare Worker. A **Durable Object binding** reaches one named Durable Object.
- **Caller.** A Durable Object that needs a model answer. The situation worker is the main caller. Section 14 lists the others.
- **Situation worker.** The Durable Object that handles one situation. It is not a Cloudflare Worker.
- **Gateway worker.** One Cloudflare Worker. It carries "when may I send?" from callers to the send-time counter.
- **Send-time counter.** One Durable Object per allowance. It stores only the send times of its last N bookings.
- **Ask-the-model module.** One shared TypeScript module inside every caller. It is the only code that calls the provider.
- **Booking.** One answer of the send-time counter. It books one send time and replies with the delay.
- **Send time.** An absolute moment, in milliseconds since 1 January 1970, at which one request may be sent.
- **Delay.** A relative number of milliseconds: "call the provider this long after you receive this answer".
- **Safety margin.** A configured number of milliseconds, added to every booking. Its value is **Open** (item h).
- **Booking window.** The stretch from a booking's send time until that send time plus the safety margin. A booking may be used only inside its window.
- **Saved step.** A row in the caller's own database: "resume step S, whose booking has send time T". It has a state: waiting, sending or answered.
- **Alarm.** A wake-up time stored with a Durable Object. It wakes the object even after Cloudflare removed it from memory. Each Durable Object has one alarm.
- **Alarm handler.** The function Cloudflare calls in a Durable Object when its alarm fires.
- **Removed from memory.** Cloudflare stops an idle Durable Object to free memory. Its database file and its alarm stay.
- **Output gate.** A Durable Object rule. What the object sends out is held back until its last database write is confirmed.
- **In flight.** A provider call that has left and has not yet come back.
- **Wait 1.** From asking "when may I send?" until the delay arrives. It is short.
- **Wait 2.** From receiving the delay until calling the provider. It may last hours. It lives only in the saved step and the alarm.
- **HTTP 429.** The provider's standard answer meaning "too many requests".
- **Overloaded error, retryable error.** The two errors Cloudflare gives when a call to a Durable Object fails. Overloaded means too many calls arrived. Retryable means a passing fault, such as a restart.

## 3. The parts

| Part | Cloudflare form | What it does, in one line |
|---|---|---|
| Caller | A Durable Object, for example the situation worker | Has a step that needs a model answer; holds that step's wait in its own store and alarm |
| Ask-the-model module | A TypeScript module inside every caller | The only way to call the model: gets a delay, waits it out, calls the provider, books again when needed |
| Gateway worker | One Cloudflare Worker | Carries "when may I send?" to the send-time counter, and asks again when the counter cannot answer |
| Send-time counter | One Durable Object per allowance | Holds the last N send times; books one send time per question |
| Provider | Outside service | Answers, or refuses with HTTP 429 |

```mermaid
flowchart LR
    caller["Caller: a Durable Object<br/>(situation worker, conversation manager, others)<br/>contains the ask-the-model module"]
    gateway["Gateway worker<br/>(Cloudflare Worker, many copies)"]
    counter["Send-time counter<br/>(one Durable Object per allowance)"]
    provider["Provider<br/>(outside language-model service)"]

    caller -- "when may I send? (allowance name only)" --> gateway
    gateway -- "same question" --> counter
    counter -- "delay in ms" --> gateway
    gateway -- "delay in ms" --> caller
    caller -- "prompt, inside the booking window" --> provider
    provider -- "answer, or HTTP 429" --> caller
```

The drawing says four things:
- The caller talks only to the gateway worker and to the provider.
- The gateway worker talks only to the send-time counter.
- The send-time counter never talks to the provider.
- The prompt travels on one arrow only: from the caller to the provider.

## 4. The path every request takes

1. A caller's step needs a model answer. The caller calls the ask-the-model module.
2. The module sends "when may I send?" to the gateway worker over a service binding. The question names only the allowance.
3. The gateway worker asks the send-time counter for that allowance over a Durable Object binding.
4. The send-time counter books one send time inside one event, saves it, and answers with the delay. The output gate holds the answer until the save is confirmed.
5. The gateway worker returns the delay to the module. Wait 1 ends.
6. **Delay 0:** the module calls the provider at once.
7. **Delay greater than 0:** the module writes a saved step in the waiting state and sets the caller's alarm to the earliest time any row needs work. Wait 2 begins. The caller may be removed from memory.
8. The alarm fires at the send time. The alarm handler runs, and the module takes the saved steps that are due.
9. For each due saved step inside its booking window, the module writes "sending" on the row, then calls the provider.
10. The answer comes back to the caller directly. The module writes it on the row and marks the row "answered".
11. The step takes the answer. The module removes the row and sets the alarm to the next time any row needs work.
12. A booking that cannot be used inside its window, a 429, or a crash during a call each sends the request back to step 2. The step's own logic never sees it.

## 5. Rules that must always hold

| # | Rule | How a break would show |
|---|---|---|
| A1 | Tend never sends more than N requests to the provider in any 60 seconds, counted over any 60 seconds looking back from any moment. | The provider's own log shows N + 1 requests inside 60 seconds. |
| A2 | Every booking is used at most once. | Two provider calls are made on one booking. |
| A3 | A booking is used only inside its booking window: never before its send time, never after its send time plus the safety margin. | A provider call leaves outside the window of the booking it uses. |
| A4 | Before a provider call for a saved step, the row is marked "sending", and the call leaves only after that write is confirmed. | A provider call leaves while its row still says "waiting". |
| A5 | The send-time counter, the gateway worker and the question between them carry no prompt, no request identifier and no business identity. They hold only send times and the allowance name. | Any of these appears in the counter's store, the gateway worker's logs, or the question. |
| A6 | Wait 2 is held only in a saved step and an alarm, never in a timer held in memory. | A provider call is made by a timer that does not survive removal from memory. |
| A7 | A caller's own step logic never handles the allowance, never handles a 429, and never retries or backs off. The ask-the-model module does that work. | Step code contains a retry, a back-off, or a check of the allowance. |
| A8 | Send times are handed out roughly in order of arrival. Strict first-come order is not required. | (Not a test target; a description of behaviour.) |
| A9 | When the last N send times are all older than 60 seconds plus the safety margin, a request gets delay 0. A quiet burst of N goes out at once. | A request waits although the counter is quiet. |
| A10 | The length of a wait is set by the allowance alone. A shorter wait is bought by paying the provider for a higher allowance, then changing N. | Waits shorten by any means other than a higher N. |
| A11 | The alarm always points at the earliest time any saved step needs work, including rows left behind by a crash. | A row needs work and no alarm is set at or before that time. |
| A12 | The gateway worker accepts only allowance names from a fixed list. | A question with an unknown name reaches a send-time counter. |

**Why A1 follows from A2 and A3, step by step.**
1. The send-time counter gives each booking a send time at least 60 seconds plus the safety margin after the send time N bookings before it.
2. Send times never go down from one booking to the next.
3. Take any N + 1 sends. The first-booked and the last-booked of them are at least N bookings apart.
4. So the last one's send time is at least 60 seconds plus the safety margin after the first one's.
5. The first one went out at most one safety margin late (A3). The last one never goes out early (A3).
6. So those two sends are at least 60 seconds apart. All N + 1 cannot fit inside 60 seconds.

**Why a late send without A3 breaks A1.** With N = 40 and a 1-second margin:
- Bookings 41–80 have send time 12:01:01. Bookings 81–120 have send time 12:02:02.
- If booking 41 goes out 20 seconds late, at 12:01:21, the 60 seconds from 12:01:21 to 12:02:21 hold 41 sends.

The safety margin therefore covers two things: Tend's own lateness, and differences in how the provider counts.

---

## 6. Part: the send-time counter

### What it is for
It hands out send times so that no 60 seconds ever hold more than N of them.

### Why it is a separate part
Every caller across every business shares one allowance. Something must see every booking in one order. A Durable Object runs one copy per name and handles one event at a time, so one instance per allowance gives that single order.

### What it does
- Answers each question "when may I send?" with one booking.
- Keeps the send times of its last N bookings.
- Reloads those send times when it restarts.

### What it never does
- Calls the provider.
- Sees a prompt, a request identifier, a business, or a caller's name.
- Holds a request, or holds a question open while a wait runs.
- Gives two questions the same place.

### What it owns and writes
- N send times, as absolute milliseconds since 1 January 1970, in its own SQLite store.
- Configured values it reads: N and the safety margin.

### What starts it, what it reads, what it hands on
- **Starts it:** a question from the gateway worker, over a Durable Object binding, naming the allowance.
- **Reads:** its stored send times, the clock, N and the safety margin.
- **Hands on:** the delay in milliseconds, back to the gateway worker.

### How it works inside, in one event
1. Read now.
2. Take the oldest of its N recorded send times.
3. Send time = the later of now, and that oldest time + 60,000 ms + the safety margin.
4. Replace the oldest recorded time with this send time.
5. Save the N numbers.
6. Answer with delay = send time − now.

Two questions never book the same place, because the object handles one event at a time. No answer leaves for an unsaved booking, because the output gate holds the answer until the save is confirmed.

### Load
Each question is one comparison and one small write. Cloudflare states a soft limit of about 1,000 requests per second for one Durable Object (**to verify**). A burst of 10,000 questions therefore takes about 10 seconds to answer.

### When things go wrong
| What happens | What the send-time counter does |
|---|---|
| It restarts in the middle of a burst | It reloads its N send times. Bookings already handed out stay counted. |
| New code is deployed | Same as a restart. It holds nothing but N numbers. |
| Its save fails | No answer leaves. The gateway worker sees an error and asks again. |
| More questions arrive than it can take | Cloudflare refuses the extra calls with an overloaded error. The gateway worker handles it. |
| N is changed while bookings are outstanding | **Open** (item g). |

### Rules that hold here
A1 (through its arithmetic), A5, A8, A9, A10.

### How we know it is built correctly
- With all N times older than 60 s + margin, a question gets delay 0.
- The (N + 1)-th question in a burst gets a send time exactly 60 s + margin after the first.
- After a restart, the next booking continues from the saved times, not from empty.
- Its store holds exactly N numbers and nothing else.

### What is still open
Item g (changing N), item h (the margin value).

---

## 7. Part: the gateway worker

### What it is for
It carries "when may I send?" from callers to the send-time counter, and absorbs the counter's passing failures so that callers never see them.

### Why it is a separate part
Callers live in many places and must not each handle the counter's overload and restarts. One stateless Cloudflare Worker is the single place that does it. It holds nothing between calls.

### What it does
1. Receives "when may I send?" from an ask-the-model module, over a service binding. The question names only the allowance.
2. Checks the allowance name against its fixed list (A12).
3. Calls the send-time counter instance for that allowance.
4. Returns the delay.

### What it never does
- Calls the provider, or sees a prompt or an answer.
- Holds a wait, or keeps anything between calls.
- Creates a counter for a name that is not on its list.

### When the send-time counter cannot answer
- **Overloaded error.** It pauses for a short time with a random spread, so that many copies do not ask again at the same instant. Then it asks again. Cloudflare's own page warns that "retrying will worsen the overload". The pause rule, and the proof that it cannot become a storm of re-asks during a burst of 10,000, are **Open** (item c).
- **Retryable error.** It asks again. Asking again is safe, because a lost answer leaves at most one booking unused.
- **After either error,** it gets a fresh reference to the send-time counter, because Cloudflare states that many errors leave the old reference broken.
- **A lasting error,** such as a wrong configuration or the counter down for minutes: what the caller sees, and when the gateway worker stops asking, is **Open** (item f).

### Rules that hold here
A5, A7 (the gateway worker, not the caller, absorbs the counter's failures), A12.

### How we know it is built correctly
- A question with a name on the list returns the counter's delay unchanged.
- A question with a name not on the list reaches no counter.
- An overloaded error from the counter is never seen by the caller.
- Nothing about a request is kept after the call returns.

### What is still open
Item c (the pause rule), item f (lasting errors), item k (lost answers).

---

## 8. Part: the ask-the-model module

### What it is for
It is the only way any caller calls the language model. It turns "I need an answer" into a booked, safely timed provider call, and hands the answer back to the step.

### Why it is a separate part
Every caller needs the same timing rules, the same crash handling, and the same handling of 429. Written once, the rules cannot drift between callers. It lives inside each caller because the wait must live where the request already lives: in the caller's own store and alarm.

### What it does
- Asks the gateway worker for a delay.
- Delay 0: calls the provider at once.
- Delay greater than 0: writes a saved step, and keeps the alarm pointed at the earliest time any row needs work.
- When the alarm fires: takes due saved steps, checks each booking window, marks "sending", calls the provider, keeps the answer on the row, hands it to the step, and removes the row.
- Books again on a 429, a closed window, or a crash during a call.

### What it never does
- Waits out a delay with a timer held in memory.
- Uses a booking twice, or outside its window.
- Lets the step's own logic see a 429, a closed window, or a crash during a call.
- Calls the provider for a saved step whose row is not yet confirmed as "sending".

### What it owns and writes
Saved-step rows in the caller's own SQLite store. Each row holds:
- which step to resume;
- the booking's send time, as the caller's own clock time: the caller's now when the delay arrived, plus the delay;
- its state: waiting, sending or answered;
- the answer, once it has arrived.

What else a row holds (for example, whether the prompt is stored or built again at wake-up) is **Open** (item j, and section 14).

It also keeps, in the caller's memory, one list of calls in flight for the whole object, not one per event. Other events can run in the same object while a call waits, so the list must be shared.

### How it works inside: at wake-up and whenever it runs
For each saved step:
- **Waiting, and now is inside its window:** write "sending", then call the provider. The output gate holds the call until the write is confirmed (**to verify**: see section 13). On the answer, write it on the row, mark "answered", hand it to the step, remove the row.
- **Waiting, and its window has closed:** the booking is spent. Book again.
- **Sending, and not on the in-flight list:** a crash wiped the call. The booking is spent. Book again.
- **Answered:** hand the stored answer to the step. Make no new call. Remove the row.

After handling the rows, set the alarm to the earliest time any row still needs work (A11). The alarm handler catches its own errors and sets the next alarm before it returns, because Cloudflare retries a failing alarm handler.

Booking again means asking the gateway worker for a new delay. The new booking replaces the old one on the same row: delay 0 means "sending" at once, and a delay greater than 0 means "waiting" with the new send time.

### Delay 0 needs no row
A delay-0 call writes no saved step. If the caller crashes during it, the booking existed only in memory and is lost with it. The allowance still holds, because any retried step books again. Who retries that step is **Open** (item e).

### When things go wrong
| What happens | What the module does |
|---|---|
| The provider answers HTTP 429 | The booking is spent. Book again. The step never sees it. |
| The alarm fires after the window has closed | Book again. During a burst this costs the request a place at the back of the line. |
| A crash before the call leaves | On restart, the row says "sending" and nothing is in flight. Book again. One booking is wasted. |
| A crash after the call left, before the answer | Same as above. The provider may have done and charged the work once already. |
| A crash after the answer, before the step took it | The row says "answered". Hand the stored answer to the step. No new call. |
| Several saved steps come due together | Each is checked against its own window before its call. Whether they are called one after another or together is a choice for the low-level spec. |
| New code is deployed during Wait 2 | The new code reads the old rows. The row's shape must stay readable across deploys. |
| The provider keeps answering 429 (another program on the same account) | Each 429 sends the request to the back of the line. A limit on this is **Open** (items d and e). |
| The provider is down, slow, or answers with an error other than 429 | **Open** (item d). |
| The provider call made at wake-up fails | **Open** (item e). |
| The gateway worker gives a lasting error | **Open** (item f). |

### Rules that hold here
A2, A3, A4, A6, A7, A11.

### How we know it is built correctly
- A delay-0 answer leads to one provider call, with no saved step written.
- A delay greater than 0 leads to one saved step in "waiting" and an alarm at or before its send time.
- No provider call for a saved step leaves before the row says "sending".
- A row found in "sending" with nothing in flight leads to a new booking, never to a second call on the old booking.
- A row found in "answered" leads to no provider call.
- A saved step due after its window has closed leads to a new booking, never to a call.
- A 429 leads to a new booking. The step's code receives only the final answer.

### What is still open
Items d, e, f, j, and the question of whether the prompt is stored in the row or built again at wake-up.

---

## 9. How the parts move: sequence diagrams

Each diagram has one vertical line per part, with time running downward. Each arrow is one message, in the order it happens.

### 9.1 Light load: delay 0

Given: all N send times are older than 60 s + margin.

```mermaid
sequenceDiagram
    participant Step as Caller's step
    participant Module as Ask-the-model module (inside the caller)
    participant Gateway as Gateway worker
    participant Counter as Send-time counter
    participant Provider as Provider

    Step->>Module: I need a model answer (prompt)
    Module->>Gateway: when may I send? (allowance name only)
    Gateway->>Counter: when may I send?
    Note over Counter: one event: oldest + 60 s + margin is earlier than now, so send time = now. Replace oldest, save.
    Note over Counter: output gate holds the answer until the save is confirmed
    Counter-->>Gateway: delay 0
    Gateway-->>Module: delay 0
    Note over Module: Wait 1 ends. No saved step is written.
    Module->>Provider: prompt
    Provider-->>Module: answer
    Module-->>Step: answer
```

### 9.2 Request 9,000 of a burst of 10,000, through the alarm

Given: N = 40, margin 1 s (example only). 10,000 callers ask at 12:00:00.

```mermaid
sequenceDiagram
    participant Step as Caller's step
    participant Module as Ask-the-model module (inside the caller)
    participant Store as Caller's own store and alarm
    participant Gateway as Gateway worker
    participant Counter as Send-time counter
    participant Provider as Provider

    Step->>Module: I need a model answer (prompt)
    Module->>Gateway: when may I send? (allowance name only)
    loop while the counter refuses with an overloaded error
        Gateway->>Counter: when may I send?
        Counter-->>Gateway: overloaded error
        Note over Gateway: pause with random spread (rule Open, item c)
    end
    Gateway->>Counter: when may I send? (about 12:00:09)
    Note over Counter: booking 9,000 is in group 225. Send time = 12:00:00 + 224 x 61 s = 15:47:44. Save.
    Counter-->>Gateway: delay 13,655,000 ms
    Gateway-->>Module: delay 13,655,000 ms
    Note over Module: Wait 1 ends (about 9 s)
    Module->>Store: write saved step, state waiting, send time 15:47:44
    Module->>Store: set alarm to the earliest time any row needs work (15:47:44)
    Note over Store: Wait 2. The caller is idle and is removed from memory. Row and alarm stay.
    Store->>Module: alarm fires at 15:47:44 (the caller starts again, alarm handler runs)
    Note over Module: row is waiting and now is inside 15:47:44 to 15:47:45
    Module->>Store: write state sending
    Note over Module: output gate holds the call until the write is confirmed
    Module->>Provider: prompt
    Provider-->>Module: answer
    Module->>Store: write the answer, state answered
    Module-->>Step: answer
    Module->>Store: remove the row, set the alarm to the next time any row needs work
```

### 9.3 The provider answers HTTP 429

```mermaid
sequenceDiagram
    participant Step as Caller's step
    participant Module as Ask-the-model module
    participant Store as Caller's own store and alarm
    participant Gateway as Gateway worker
    participant Counter as Send-time counter
    participant Provider as Provider

    Note over Module: a saved step is due and inside its window
    Module->>Store: write state sending
    Module->>Provider: prompt
    Provider-->>Module: HTTP 429
    Note over Module: the booking is spent. The step is not told.
    Module->>Gateway: when may I send?
    Gateway->>Counter: when may I send?
    Counter-->>Gateway: new delay
    Gateway-->>Module: new delay
    alt new delay is 0
        Module->>Store: keep state sending, new send time
        Module->>Provider: prompt
        Provider-->>Module: answer
        Module-->>Step: answer
    else new delay is greater than 0
        Module->>Store: state waiting, new send time, alarm to the earliest time any row needs work
        Note over Module: continues as in 9.2 from the alarm
    end
```

### 9.4 The alarm fires after the booking window has closed

```mermaid
sequenceDiagram
    participant Module as Ask-the-model module
    participant Store as Caller's own store and alarm
    participant Gateway as Gateway worker
    participant Counter as Send-time counter

    Store->>Module: alarm fires late (send time 12:01:01, now 12:01:21, margin 1 s)
    Note over Module: row is waiting, but the window closed at 12:01:02. Calling now could put N + 1 sends inside 60 s.
    Module->>Gateway: when may I send?
    Gateway->>Counter: when may I send?
    Counter-->>Gateway: new delay
    Gateway-->>Module: new delay
    Module->>Store: row keeps state waiting with the new send time, alarm to the earliest time any row needs work
```

### 9.5 A crash during the call, and recovery

```mermaid
sequenceDiagram
    participant Step as Caller's step
    participant Module as Ask-the-model module
    participant Store as Caller's own store and alarm
    participant Gateway as Gateway worker
    participant Counter as Send-time counter
    participant Provider as Provider

    Store->>Module: alarm fires at the send time
    Module->>Store: write state sending
    Module->>Provider: prompt (leaves only after the write is confirmed)
    Note over Module,Provider: the caller crashes. Memory, and the in-flight list, are wiped.
    Note over Store: row still says sending. The alarm points at this row (A11).
    Store->>Module: caller starts again, module runs
    Note over Module: row is sending and not on the in-flight list, so the booking is spent
    Module->>Gateway: when may I send?
    Gateway->>Counter: when may I send?
    Counter-->>Gateway: new delay
    Gateway-->>Module: new delay
    Module->>Store: new send time, state waiting (or sending if delay 0)
    Note over Module: continues as in 9.2 from the alarm. The step never sees the crash.
```

If the crash comes after the answer was written, the row says "answered". The module hands the stored answer to the step and makes no new call.

### 9.6 The send-time counter is overloaded

```mermaid
sequenceDiagram
    participant Module as Ask-the-model module
    participant Gateway as Gateway worker (one copy)
    participant Counter as Send-time counter

    Module->>Gateway: when may I send?
    Gateway->>Counter: when may I send?
    Counter-->>Gateway: overloaded error
    Note over Gateway: get a fresh reference to the counter
    Note over Gateway: pause with random spread. Length and limit are Open (item c).
    Gateway->>Counter: when may I send?
    Counter-->>Gateway: delay
    Gateway-->>Module: delay
    Note over Module: the module saw only one question and one answer
```

## 10. One saved step: state diagram

```mermaid
stateDiagram-v2
    [*] --> Waiting: booking with delay greater than 0, row written
    [*] --> NoRow: booking with delay 0
    NoRow --> [*]: provider call made at once, answer to the step
    Waiting --> Sending: due and inside its window, sending written and confirmed before the call
    Waiting --> BookingAgain: due but its window has closed
    Sending --> Answered: answer written on the row
    Sending --> BookingAgain: provider answers 429
    Sending --> BookingAgain: found with no call in flight (crash)
    Sending --> OpenOutcome: provider error other than 429, or timeout
    Answered --> [*]: step takes the answer, row removed
    BookingAgain --> Waiting: new delay greater than 0
    BookingAgain --> Sending: new delay 0
    OpenOutcome --> [*]: Open, items d and e
```

"Booking again" is not a stored state. The row keeps its last state while the module asks for a new delay. If the caller crashes in the middle of it, the next run finds the same row and books again.

## 11. Each kind of event, part by part

| Kind of event | Caller and ask-the-model module | Gateway worker | Send-time counter |
|---|---|---|---|
| Light load | Gets delay 0, calls the provider at once | Carries one question | Books now, answers 0 |
| Burst | Gets a delay greater than 0, writes a saved step, sets the alarm | Carries many questions; re-asks after overloaded errors | Books in groups of N, 60 s + margin apart |
| Provider answers 429 | Books again; the step never sees it | Carries the new question | Books as usual |
| Alarm fires after the window | Books again | Carries the new question | Books as usual |
| Crash during a call | On restart, books again for "sending" rows; hands over "answered" rows | Not involved until the new question | Books as usual |
| Counter overloaded | Waits for one answer | Pauses and re-asks (rule Open, item c) | Refuses extra calls |
| Counter down for minutes | **Open** (item f) | **Open** (item f) | Restarts, reloads its N times |
| A delay answer is lost on the way back | Waits for one answer | Asks again; the first booking goes unused (item k) | Books twice; one is never used |
| New code goes live | Saved steps and alarms survive; new code reads old rows | Stateless; nothing to keep | Reloads its N times |
| N changes | Not involved | Not involved | **Open** (item g) |
| Provider down or slow | **Open** (item d) | Not involved | Not involved |

## 12. Who writes what

| Record | Where it lives | Its only writer |
|---|---|---|
| The last N send times | The send-time counter's own store | The send-time counter |
| Saved-step rows | Each caller's own store | That caller's ask-the-model module |
| The caller's alarm | With the caller | The caller. How saved steps share it with the caller's other timed work is **Open** (item b). |
| The list of allowed allowance names, N, and the safety margin | Configuration | The configuration path; never a caller |
| The in-flight list | The caller's memory, never stored | That caller's ask-the-model module |

## 13. Facts to verify before the low-level spec is locked

Each of these is quoted from Cloudflare's pages, or is an unchecked claim about the provider.
- The output gate holds a call to an outside service, not only an answer. The Level 3 file says both "an answer the object sends is held back" and, quoting Cloudflare, "any new outgoing network messages will be held back until the write has completed". If outside calls are not held, the module waits for the "sending" write to be confirmed before it calls.
- The soft limit of about 1,000 requests per second for one Durable Object.
- Alarm handlers are retried "up to 6 times" on error, and how retries back off.
- An idle Durable Object is removed from memory "after 70-140 seconds of inactivity".
- Workflows are limited to "100 per second per workflow".
- How the provider, once chosen, spreads its per-minute limit. If it enforces the limit over shorter stretches than a minute, a quiet burst of N can be refused, which conflicts with A9.
- How late Cloudflare's alarms fire in practice. This sets the safety margin (item h).

## 14. Where this part meets the rest of Tend

- **Callers.** Tend's boundary model names four parts that use the model:
  - the conversation manager, which writes the reading of each arrival and makes a routing choice when fixed code cannot;
  - the situation worker;
  - the communication layer, which writes messages;
  - memory and knowledge, whose AI part runs before each step.

  The situation worker and the conversation manager are Durable Objects. Whether the other two are, and how saved steps fit each caller, is **Open** (item j). Callers outside Cloudflare, such as local or evaluation runs, are also item j.
- **Time signals.** Tend's boundary model says a timer starts the situation worker only. The saved-step alarm is a different kind of wake-up: it resumes a model call, not a situation's wait. How this fits a caller that is not the situation worker, and how saved steps share the one alarm, are items b and j.
- **The situation changes during Wait 2.** Tend's rule is that a decision is checked against the newest version of the situation before it acts. A step that resumes after hours follows that rule. Whether the prompt is stored in the saved step or built again at wake-up is **Open**.
- **The tool layer.** Tend's tool layer retries passing failures of tool calls, and the AI never retries. A model call is not a tool call. The module's booking again after a 429 is this part's own rule, and does not conflict with the tool layer's.
- **Observation.** How growing waits are seen, and when to buy a higher allowance, is **Open** (item i).

## 15. Security

| Question | Answer |
|---|---|
| Which security branches does this part touch? | Secrets (the provider's key), isolation between businesses, overload and abuse, hardening the running system, and the AI providers Tend depends on. |
| Whose data moves? | Only the caller's prompt and answer, between the caller and the provider. The shared parts see an allowance name and send times only (A5). |
| Cross-business failure | None through the shared parts: they hold no business data. A runaway step in one business can fill the line for every business; a limit on that is not yet decided (see section 16). |
| The AI as attacker | The model's answer goes back to the step that asked for it, and is data, never instructions. Nothing in this part acts on the answer's content. |
| Kill switch | **Open**: what stops all model calls fast. Setting the allowed list of allowance names to empty stops new bookings. |
| Anything new Tend can reach | The provider's address. Every caller holds the provider's secret key, because callers call the provider directly. Where that key lives is a choice for the low-level spec. |

## 16. What is still open

- **b.** The caller's one alarm: how saved steps share it with the caller's other timed work.
- **c.** The gateway worker's pause rule after an overloaded error, shown not to become a storm of re-asks during a burst of 10,000.
- **d.** What the module does when the provider is down or slow (errors other than 429, timeouts).
- **e.** What happens to a saved step and its booking when the provider call made at wake-up fails; who retries a step whose delay-0 call was lost in a crash.
- **f.** What the caller sees when the gateway worker meets a lasting error.
- **g.** Changing N while bookings are outstanding.
- **h.** The safety margin's starting value, set from how late alarms fire and how the provider counts.
- **i.** Observability: how growing waits are seen, and when to buy a higher allowance.
- **j.** Which Tend parts call the model, how saved steps fit each, and callers outside Cloudflare.
- **k.** Lost bookings: measuring them, and whether they need anything.
- **l.** Real measurements: worked scenes on paper now, measurements from the real code in the simulation stage.
- **Not yet lettered.** Whether the prompt is stored in the saved step or built again at wake-up. A limit on repeated 429s for one request. A limit on one runaway step filling the line. The kill switch.

## 17. Rejected

| Rejected | Why |
|---|---|
| Each caller retries on its own, with growing waits | A later caller can slip ahead; an unlucky caller can fail; the caller's logic handles the allowance. |
| A shared part that calls the provider and passes the answer back | It would carry every answer, stay busy, and lose calls in flight when it restarts. |
| A shared part that holds each request open until its turn | Waits of hours cannot ride on an open connection. |
| A shared part that stores waiting requests | It stores request data from many businesses, and needs storage, identifiers and duplicate removal. |
| Fixed spacing between sends | A quiet burst of N would wait up to 60 seconds instead of going at once. |
| Waiting out the delay in memory | An idle caller is removed from memory, and the wait is lost. |
| Call the provider first, then remove the saved step | A crash between the two causes a second call on one booking: one send above the allowance during a burst. |
| Book again before every call | At wake-up, a fresh booking lands behind everything booked meanwhile; under steady load the request never sends. |
| Rely on the provider to drop a repeated call | Not under Tend's control; unknown whether the provider offers it or counts the repeat. It may sit on top of the "sending" mark, never replace it. |
| Never resend after a crash; fail the step | The step's own logic would handle a crash, against A7. |
| Using a booking whenever the alarm happens to fire | A send later than its window can put N + 1 sends inside 60 seconds. |
| Workers KV, Cloudflare Queues, the Workers Rate Limiting binding, AI Gateway rate limiting, Cloudflare Waiting Room, Cloudflare Workflows | See `level_3_mechanism.md`: approximate counts, stored request content, refusal instead of a send time, or a second limit in front of the allowance. |

## 18. Build order

1. The send-time counter: it depends on nothing.
2. The gateway worker: it depends on the counter.
3. The ask-the-model module: it depends on the gateway worker and on a caller's store and alarm.
4. **First thin slice:** one situation worker asks at light load, gets delay 0, calls the provider, and receives the answer.
5. Next slices, one kind of event each: a burst with saved steps and the alarm; 429; the alarm after the window; a crash during the call; the counter overloaded.
