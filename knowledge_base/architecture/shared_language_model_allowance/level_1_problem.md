# Level 1 — Problem: one language-model allowance shared by the whole product

## Terms

- **Tend.** The product. It does ongoing work for many businesses at once.
- **Situation.** One ongoing piece of work Tend does for one business.
- **Language model.** A program that takes text in and returns text.
- **Language-model provider.** The outside company whose service answers Tend's language-model requests.
- **Language-model request.** One call from Tend to the provider's service, and the answer that comes back.
- **Token.** A small piece of text that a provider may count. This problem does not count tokens.
- **Allowance.** The number of language-model requests the provider accepts in any 60 seconds, for one account and one model. The configured number is 40. It is one configured number.
- **Caller.** A part of Tend that needs a language-model answer. The main caller is the situation worker. A situation worker is a Durable Object (a single named Cloudflare program, defined in Level 3) that handles one situation. It is not a Cloudflare Worker.
- **Send time.** The moment at which one language-model request may be sent without going over the allowance.
- **Delay.** The number of milliseconds a caller waits, from receiving it, before sending its language-model request.
- **The shared parts.** Two parts that every caller uses: the **send-time counter**, which books send times, and the **gateway worker**, which carries callers' questions to the send-time counter. Level 2 describes both.

## The problem

Tend runs many callers at once, across many businesses. Hundreds of callers can need a language-model answer at the same moment. A burst of 10,000 language-model requests can arrive within one second.

All of these requests share one allowance. If every caller sends whenever it wants, the provider refuses the requests above the allowance. A refused caller that tries again at a lucky moment gets through. A refused caller that tries again at an unlucky moment can be refused again and again, and its work never finishes.

## What must be true

1. Tend never sends more language-model requests in any 60 seconds than the allowance.
2. The count covers any 60 seconds looking back from now. This also keeps Tend inside a provider that counts by clock minute.
3. The caller's own logic never deals with the allowance.
4. The caller's own logic never handles a refusal for being over the allowance.
5. The caller's own logic never runs a retry loop or a growing-wait loop.
6. Every language-model request receives a send time, and is sent at that send time.
7. No request is stuck, and no request fails, because of unlucky timing.
8. Send times are handed out roughly in the order the requests arrive. Strict first-come order is not required.
9. When few requests are waiting, a request is sent at once.
10. The length of a wait is set by the allowance alone.
11. A shorter wait is bought by paying the provider for a higher allowance, and then changing the one configured number.
12. The shared parts store no request content, no request identifier and no business identity. They hold only send times.
13. A wait may last hours. No connection is held open for the length of a wait.

## Who takes part

- **The caller** needs an answer. It receives a delay and waits it out. It then calls the provider and receives the answer itself.
- **The provider** answers or refuses.
- **The shared parts** hand out delays. They never call the provider and never see an answer.
- **The person who pays** sets the allowance number and buys a higher allowance when waits are too long.

## Failures this problem expects

- A burst arrives faster than the send-time counter can answer.
- The send-time counter restarts in the middle of a burst.
- A caller stops after receiving its delay and never sends.
- The provider refuses a request even though Tend stayed inside its own count. This happens when another program uses the same account, or when the provider counts differently.
- New code is deployed while requests are waiting.

## Out of scope

- Token limits.
- Fairness between businesses. All businesses share one order of arrival.
- How the provider runs its own service.
- Whether a caller should ask the language model at all.
