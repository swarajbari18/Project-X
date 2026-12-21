# Level 2 — Organisation: a send-time counter, a gateway worker, and the ask-the-model function

The parts are responsibilities. Level 3 names the Cloudflare pieces that carry them. Terms from Level 1 keep their meaning here.

## The idea

The shared parts never hold a request. They answer every caller at once with a delay. Each caller waits out its own delay where it already lives. Each caller then calls the provider itself, and the answer comes straight back to it.

## Terms used here

- **Step.** One point in a caller's work that needs a language-model answer before the work can continue.
- **Saved step.** A record, in the caller's own store, that says "resume this step at this time". It has a state: waiting, sending or answered.
- **Booking window.** The stretch from a booking's send time until that send time plus the safety margin. A booking may be used only inside its window.
- **Alarm.** A wake-up time stored with a caller. It wakes the caller at that time even if the caller was removed from memory in between.
- **Removed from memory.** The platform stops an idle caller to free memory. The caller's own store remains, and the caller starts again from it when woken.
- **Incoming work.** New work that arrives for a caller, such as a new update to its situation. It waits in the caller's own line of incoming work.
- **Safety margin.** A configured number of milliseconds added to every send time. It covers small differences between when Tend sends and when the provider counts.

## Parts

### 1. Send-time counter (one per allowance)

- Holds the send times of the last N bookings, where N is the allowance. With an allowance of 40, it holds 40 numbers.
- Holds nothing else.
- Answers each question "when may I send?" with one booking:
  1. Send time = the later of now, or the oldest recorded send time + 60 seconds + the safety margin.
  2. The new send time replaces the oldest recorded send time.
  3. Delay = send time − now, in milliseconds.
- A send time is never earlier than 60 seconds after the send time N bookings before it. So no 60-second stretch holds more than N sends.
- When the recorded send times are all older than 60 seconds plus the safety margin, the delay is 0.

### 2. Gateway worker

- The entrance between callers and the send-time counter.
- Receives "when may I send?" from a caller, asks the send-time counter, and returns the delay.
- When the send-time counter is overloaded during a burst, or is restarting, the gateway worker asks again after a short pause. The caller never sees this.
- Holds nothing between calls and holds no wait.

### 3. Ask-the-model function (shared code inside every caller)

- The only way any caller calls the language model. The caller's own logic calls this function and receives the answer.
- Asks the gateway worker "when may I send?" and receives the delay.
- Delay 0: calls the provider at once.
- Delay greater than 0: writes a saved step with its resume time, then sets the caller's alarm.
- When the alarm fires: takes each saved step that is due. If now is inside its booking window, it marks the saved step "sending", then calls the provider. It keeps the answer on the saved step until the step has taken it.
- A booking is used at most once, and only inside its booking window. A booking whose window has closed is spent, and the function asks for a new delay.
- After a crash, a saved step marked "sending" with no call in flight has spent its booking. The function asks for a new delay. A saved step that already holds its answer hands it to the step, with no new call.
- When the provider refuses for being over its limit, the function asks for a new delay and repeats from the start. The caller's own logic never sees the refusal.

### 4. Saved steps kept apart from incoming work

- Saved steps and incoming work are kept in separate records.
- When an alarm fires, it resumes saved steps only.
- Incoming work never restarts a saved step.

## The two waits

- **Wait 1 — waiting for the delay.** From the caller asking "when may I send?" until the delay arrives. It is short: one trip to the send-time counter and back, plus any pauses the gateway worker takes during a burst.
- **Wait 2 — waiting out the delay.** From receiving the delay until calling the provider. It may last hours. It lives only in the caller's saved step and alarm. Nothing is held open in the gateway worker or the send-time counter.

## One request, end to end

1. A caller's step needs a language-model answer, and the caller calls the ask-the-model function.
2. The function sends "when may I send?" to the gateway worker. The question carries only which allowance it is for.
3. The gateway worker asks the send-time counter for that allowance.
4. The send-time counter books a send time and answers with the delay.
5. The gateway worker returns the delay. Wait 1 ends.
6. Delay 0: the function calls the provider at once.
7. Delay greater than 0: the function writes the saved step and sets the alarm. Wait 2 begins.
8. The caller is idle and may be removed from memory.
9. The alarm fires at the resume time. Wait 2 ends.
10. The function calls the provider. The answer returns to the caller.
11. The caller's step continues with the answer.

## A burst of 10,000 requests in one second

- The gateway worker passes 10,000 questions to the send-time counter.
- The send-time counter answers each question with one comparison and one small write.
- Questions it cannot take at once are asked again by the gateway worker after a short pause.
- When the recorded send times are old, the first N requests receive delay 0.
- Each later request receives a send time at least 60 seconds plus the safety margin after the send time N bookings before it.
- With N = 40, the last of 10,000 requests receives a delay of about 4 hours 10 minutes, plus the safety margins.
- Each caller holds its own wait. Nothing in the shared parts stores any request.

## Failures and what happens

| Failure | What happens |
|---|---|
| The send-time counter restarts | It reloads its recorded send times. No send time is booked twice. |
| A delay answer is lost on its way back | The gateway worker asks again. The first booking goes unused. |
| A caller stops after receiving its delay | Its booking goes unused. |
| The provider refuses although the count was kept | That booking was spent. The ask-the-model function books a new one. The caller's logic never sees the refusal. |
| An alarm fires after the booking window has closed | The booking is spent. The ask-the-model function asks for a new delay. A send later than its window could put more than N sends inside 60 seconds, so it is never made. |
| A caller crashes during a provider call | The saved step is marked "sending" before the call, so the booking is spent. The function asks for a new delay. A saved step that already holds its answer hands it to the step. |
| New code is deployed | The send-time counter reloads its recorded send times. Waiting callers hold their own saved steps and alarms. |

No failure causes a send above the allowance.

## Rejected organisations

| Organisation | Why it is rejected |
|---|---|
| Each caller retries on its own with growing waits | A later caller can slip ahead. An unlucky caller can fail. The caller's logic handles the allowance. |
| A shared part that calls the provider and passes the answer back | The answer returns to whoever made the call. The shared part would carry every answer, stay busy, and lose calls in flight when it restarts. |
| A shared part that holds each request open until its turn | Waits of hours cannot ride on an open connection. |
| A shared part that stores waiting requests (a line of requests, intake desks, request identifiers) | It stores request data from many businesses. It needs storage, identifiers and duplicate removal that the delay design does not need. |
| A shared count with fixed spacing between sends | A quiet burst of N requests would wait up to 60 seconds instead of going at once. |
| Waiting out the delay in memory instead of a saved step and alarm | An idle caller can be removed from memory, and the wait is lost. |
