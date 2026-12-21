# Level 3 — Mechanism: how the parts run on Cloudflare

Platform: Cloudflare, written in TypeScript. Terms from Levels 1 and 2 keep their meaning here.

## Cloudflare terms

- **Cloudflare Worker.** A Cloudflare program that runs as many copies as needed. The copies share no memory.
- **Durable Object.** A Cloudflare program of which exactly one copy runs at a time for each name. It handles one event at a time. It has its own small SQLite store (a database file) next to it.
- **Binding.** A setting that lets one Cloudflare program call another directly by name, without going over the public internet. A Durable Object binding reaches a Durable Object. A service binding reaches a Cloudflare Worker.
- **Module.** One TypeScript source file that other code imports.
- **Durable Object alarm.** Cloudflare's form of the Level 2 alarm: a wake-up time stored with a Durable Object.
- **Output gate.** A Durable Object rule: an answer the object sends is held back until the object's last write to its store is confirmed.
- **Soft limit.** A rate above which Cloudflare starts refusing calls to one Durable Object with an "overloaded" error.
- **Overloaded error and retryable error.** Two kinds of error Cloudflare gives when a call to a Durable Object fails. Overloaded means too many calls arrived. Retryable means a passing fault, such as a restart.
- **HTTP 429.** The web's standard answer meaning "too many requests".

## Part to mechanism

| Level 2 part | Cloudflare mechanism |
|---|---|
| Send-time counter | One Durable Object class. One instance per allowance, which is one account and one model. |
| Gateway worker | One Cloudflare Worker. It reaches the send-time counter through a Durable Object binding. |
| Ask-the-model function | One shared module used inside every caller Durable Object, such as the situation worker. It reaches the gateway worker through a service binding. |
| Saved steps and alarm | Rows in the caller Durable Object's own SQLite store, and that Durable Object's alarm. |

## Send-time counter

**Stored state.**
- N numbers: the send times of the last N bookings, in milliseconds since 1 January 1970.
- N is the configured allowance.
- The safety margin is a configured number of milliseconds.

**One question, in order, inside one event:**

1. Read now.
2. Take the oldest recorded send time.
3. Send time = the larger of now, and that oldest send time + 60,000 ms + the safety margin.
4. Replace the oldest recorded send time with this send time.
5. Save the N numbers.
6. Answer with delay = send time − now.

**Why two questions never book the same place.** The Durable Object handles one event at a time. So two questions never read the same oldest send time.

**Why no answer leaves for an unsaved booking.** The output gate holds the answer until the save is confirmed. Cloudflare states that "any new outgoing network messages will be held back until the write has completed."

**Restart.** The instance reloads the N numbers from its store. Bookings already handed out stay counted.

**Load.** Each question is one comparison and one small write. Cloudflare states: "An individual Object has a soft limit of 1,000 requests per second." So a burst of 10,000 questions takes about 10 seconds to answer.

## Gateway worker

1. Receives "when may I send?" from the ask-the-model function. The question names only the allowance.
2. Calls the send-time counter instance for that allowance.
3. Returns the delay.

**When the send-time counter cannot answer.**
- **Overloaded error.** Cloudflare states: "If a Durable Object is overloaded, then retrying will worsen the overload". So the gateway worker waits a short pause, with a random spread so that many copies do not ask again at the same instant, and then asks again.
- **Retryable error.** The gateway worker asks again. Asking again is safe, because a lost answer only leaves one booking unused.
- **After either error,** the gateway worker gets a fresh reference to the send-time counter. Cloudflare states that many exceptions leave the old reference "in a 'broken' state".

## Ask-the-model function, inside the caller Durable Object

1. Asks the gateway worker for a delay.
2. Delay 0: calls the provider at once.
3. Delay greater than 0: writes a row "resume step S at time T" in the caller's own SQLite store. It then sets the caller's Durable Object alarm to the earliest saved resume time.
4. The caller becomes idle. Cloudflare may remove it from memory. Its store and its alarm remain.
5. The alarm fires. For each saved step whose time has come:
   - If now is inside its booking window (from its send time to its send time plus the safety margin), the function writes "sending" on the row, then calls the provider. The output gate holds the call until the write is confirmed. When the answer arrives, the function writes it on the row and marks the row "answered". The step takes the answer, and the function removes the row.
   - If its window has closed, the booking is spent, and the function asks for a new delay.
   - A row marked "sending" that is not in the caller's in-memory list of calls in flight was left by a crash. Its booking is spent, and the function asks for a new delay.
   - A row marked "answered" hands its answer to the step, with no new call.
   Then the function sets the alarm to the earliest time any row still needs work.
6. The provider's answer returns to the caller.
7. When the provider answers HTTP 429, the function asks for a new delay and repeats from step 2.

**Rules that come from Cloudflare's alarm facts.**
- "Each Durable Object is able to schedule a single alarm at a time." So the alarm always points at the earliest saved resume time.
- Alarms are retried "up to 6 times" on error. So the alarm handler catches its own errors and sets the next alarm before it returns.
- An alarm that fires after the booking window has closed never leads to a send on that booking. A send later than its window could put more than N sends inside 60 seconds. The function asks for a new delay instead.

**Wait 2 always uses the alarm.** Every delay greater than 0 is saved and woken by the alarm. No delay is waited out with an in-memory timer. Cloudflare removes an idle Durable Object from memory "after 70-140 seconds of inactivity".

**Saved steps stay apart from incoming work.** A saved step and a piece of incoming work are separate rows. An alarm resumes saved steps only.

## Deploys

- The send-time counter holds only N numbers in its store. A restart for new code loses nothing.
- Callers waiting out a delay hold their wait in their own store and alarm, not in memory.
- Cloudflare's deferred code update setting lets an active Durable Object finish and go idle "before it adopts new code". The send-time counter and the callers are idle most of the time, so they take on new code between events.

## Rejected Cloudflare mechanisms

| Mechanism | Why it is rejected |
|---|---|
| Workers KV (a key-value store copied to many cities) as the shared count | Copies in different cities agree only after a delay. Two copies can both see room, and both send. |
| Cloudflare Queues (a message line) holding waiting requests | It stores request content. A message is deleted, or moved to a side queue for failed messages, after its retries run out. A message can be delivered twice. It cannot answer with a delay. |
| Workers Rate Limiting binding | It counts per location and approximately. The allowance must be exact. |
| AI Gateway rate limiting | It refuses with HTTP 429 above the limit instead of giving a send time. |
| Cloudflare Waiting Room product | It is built for website visitors coming in, and its admission is approximate. |
| Cloudflare Workflows for the wait | New workflow runs are limited to "100 per second per workflow". That adds a second limit in front of the allowance. |

## Measurements for the simulation stage

- Round-trip time from the ask-the-model function to the send-time counter and back.
- How long the send-time counter takes to answer a burst of 10,000 questions.
- How late alarms fire.
- How often the provider refuses although the count was kept. This sets the safety margin.
