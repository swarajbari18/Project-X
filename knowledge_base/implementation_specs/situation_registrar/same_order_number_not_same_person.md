# Same order number is not the same person

Product law for agents and humans. It sits beside the Situation Registrar versions-and-notices Spec. It does not replace channel, identity, or visibility Specs.

## Three questions (keep separate)

1. **Who is speaking?** A channel address (WhatsApp number, email, …) points to a **person id**. A channel proves the channel, not legal identity. Typing a name or an order number does not rename that binding.
2. **What may this speaker be shown or told?** Memory and knowledge may read the whole business to understand. What it hands as candidates to act on, and what may be said out loud, is gated. For an arrival, situations to attach to are the **sender’s own** records. A foreign order number is noticed; it is not opened as that sender’s private situations.
3. **Which situations already carry this number, for Tend’s own coordination?** Workers may look up other situations that share an order or incident number (typed fields; link related work). That is not permission to tell the wrong human another person’s private file.

## What the Situation Registrar promises for a number

When a version **first** records an order or incident number for **this** situation, the registrar lists **this situation’s id** under that number in the business register **before that save counts as done**. If the number already lists other situations, this situation is **appended**. Two situations may correctly share one number.

The registrar does **not**:

- merge person ids because two arrivals named the same number;
- attach a foreign situation to the wrong speaker’s conversation package;
- decide what a son, partner, stranger, or customer may be told.

## Stories that stay separate

| Story | Person ids | Situations | What speakers may hear |
|---|---|---|---|
| Son (or other unverified person) asks about Meera’s order | Different | Often two | Default: no private customer data. Optional product-prewritten non-sensitive status bucket if the business turns it on. Never invent “family” as a trust class. |
| Same human, two channels, not yet merged | Two until verified merge | May be two until bind | Deny private detail from the unbound channel; offer verify on the already-bound channel; on confirm, bind the second address to one person id |
| Engaged logistics partner asks about a shipment | Partner ≠ customer | May share the number | Partner scope only (tracking / task fields), never the customer’s full private record |
| Customer feature question + later logistics confirm on the same number | Different purposes | Two situations; may link | Each thread stays scoped; logistics does not receive the feature chat |

## Contact merge (working product reading)

Merging a second channel onto an existing person id requires proving control of an **already-bound** channel (for example a yes on the WhatsApp already tied to that person). An order number alone never merges. OTP or magic link on the unbound channel alone is not enough as sole proof.

When denying access from an unbound address, do **not** name whose order it is. Prefer: cannot share details from this address; verify from the channel already on file.

## Visibility default

Narrow by default (DPDP / GDPR-shaped product floor). “Public” or non-sensitive fields are **product-prewritten scopes** the business may turn on inside a white-list — never model-labeled free text as shareable.

## Related law

- Registrar save path: `low_level_spec.md` in this folder (freshness, hearer map, write fields `causer_person_id` and `numbers_first_recorded`).
- Finding the right situation / order number ≠ speaker: `knowledge_base/architecture/how_tend_finds_the_right_situation.md`.
- Actor visibility Path 2: Level 2 channels and permissions — what each employee, customer, or partner may see.
- Using is not showing: Level 2 memory and knowledge — packages mark who may be told.
