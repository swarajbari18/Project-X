/**
 * The situations a worker may look at (R13).
 *
 * A situation’s worker sees its own situation in full. It sees another
 * situation’s typed fields only when one of three conditions holds:
 *   - the two share a person;
 *   - a number in this situation is tied to this situation’s person by a
 *     business system’s record or that person’s confirmed answer, and the
 *     other situation holds the same number;
 *   - one situation was opened for the other.
 *
 * The answer is typed fields only, and it carries no free text, payload or
 * current understanding.
 */

export type NumberHeld = { number_kind: "order" | "incident"; number: string };

export type LookAsking = {
  situation_id: string;
  belongs_to_person_id: string;
  /** Numbers tied to this situation’s person by a system record or confirmed answer. */
  numbers_tied_to_this_person: NumberHeld[];
  /** Situations this one was opened for, or that were opened for it. */
  opened_for_situation_ids: string[];
};

export type LookedAt = {
  situation_id: string;
  belongs_to_person_id: string;
  numbers: NumberHeld[];
  status: string;
  change_kind: string;
  waits: string[];
  current_understanding: string;
};

export type LookOutcome =
  | {
      ok: true;
      typed_fields: {
        situation_id: string;
        status: string;
        change_kind: string;
        numbers: NumberHeld[];
        waits: string[];
      };
    }
  | {
      ok: false;
      outcome: "refused";
      reason_kind: "look_not_allowed";
      rule_id: "R13";
      detail: string;
    };

function holds_a_number(situation: { numbers: NumberHeld[] }, number: NumberHeld): boolean {
  return situation.numbers.some(
    (held) => held.number_kind === number.number_kind && held.number === number.number,
  );
}

export type LookConditions = {
  shares_a_person: boolean;
  shares_a_tied_number: boolean;
  opened_for_each_other: boolean;
};

/** The three conditions R13 allows a look under, from the two situations. */
export function look_conditions_for(input: {
  asking: LookAsking;
  other: LookedAt;
}): LookConditions {
  const { asking, other } = input;
  return {
    // Two unassigned situations (both empty) do not share a person.
    shares_a_person:
      asking.belongs_to_person_id.length > 0 &&
      asking.belongs_to_person_id === other.belongs_to_person_id,
    shares_a_tied_number: asking.numbers_tied_to_this_person.some((number) =>
      holds_a_number(other, number),
    ),
    opened_for_each_other: asking.opened_for_situation_ids.includes(
      other.situation_id,
    ),
  };
}

/**
 * The conditions table as the law states it. A fault run passes the table the
 * old rule had (a shared person only), so the real look runs under it.
 */
export function look_is_allowed_by_the_table(conditions: LookConditions): boolean {
  return (
    conditions.shares_a_person ||
    conditions.shares_a_tied_number ||
    conditions.opened_for_each_other
  );
}

export function look_at_another_situation(
  input: {
    asking: LookAsking;
    other: LookedAt;
  },
  is_allowed: (conditions: LookConditions) => boolean = look_is_allowed_by_the_table,
): LookOutcome {
  const { asking, other } = input;
  if (!is_allowed(look_conditions_for(input))) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "look_not_allowed",
      rule_id: "R13",
      detail: `The worker on ${asking.situation_id} may not look at ${other.situation_id}: they share no person, no tied number and no opened-for link.`,
    };
  }
  return {
    ok: true,
    typed_fields: {
      situation_id: other.situation_id,
      status: other.status,
      change_kind: other.change_kind,
      numbers: other.numbers.map((number) => ({ ...number })),
      waits: [...other.waits],
    },
  };
}


/** The opened-for situation id: `of:<asking situation>:<request id>` (R19). */
export function make_the_opened_for_situation_id(
  input: {
    asking_situation_id: string;
    request_id: string;
  },
  compose: (input: { asking_situation_id: string; request_id: string }) => string =
    (named) => `of:${named.asking_situation_id}:${named.request_id}`,
):
  | { ok: true; value: string }
  | {
      ok: false;
      outcome: "refused";
      reason_kind: "id_shape_wrong";
      rule_id: "R19";
      detail: string;
    } {
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(input.request_id)) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "id_shape_wrong",
      rule_id: "R19",
      detail: `The request id ${input.request_id} does not match its locked shape.`,
    };
  }
  return { ok: true, value: compose(input) };
}

