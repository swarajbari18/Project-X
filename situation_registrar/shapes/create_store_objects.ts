import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "./refuse_and_fault_result";

/**
 * The four create doors of the four data-holding classes.
 *
 * A name that these doors did not make is refused `id_shape_wrong` with rule
 * R30. The object’s name is the whole address:
 *   situation     <shop>:<situation_id>
 *   person file   <shop>:person:<person_id>
 *   address entry <shop>:address:<address>
 *   register      <shop>:register
 */

export type StoreObjectKind =
  | "situation_store"
  | "person_file_store"
  | "address_entry_store"
  | "business_register_store";

export type CreatedStoreObjectName = {
  readonly made_by_the_named_create_door: true;
  readonly object_kind: StoreObjectKind;
  readonly object_name: string;
  readonly shop: string;
  readonly object_identity: string;
};

export type CreateStoreObjectOutcome =
  | { ok: true; value: CreatedStoreObjectName }
  | RefusedOrFaultWriteResult;

function one_bare_part(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !value.includes(":") &&
    value.trim() === value
  );
}

function create_store_object_name(input: {
  object_kind: StoreObjectKind;
  shop: unknown;
  object_identity: unknown;
  prefix_parts: string[];
}): CreateStoreObjectOutcome {
  if (!one_bare_part(input.shop)) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R30",
      `The shop part of a store object name must be one bare non-empty part with no colon; got ${String(input.shop)}.`,
    );
  }
  if (!one_bare_part(input.object_identity)) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R30",
      `The id part of a store object name must be one bare non-empty part with no colon; got ${String(input.object_identity)}.`,
    );
  }
  const object_name = [input.shop, ...input.prefix_parts, input.object_identity].join(":");
  return {
    ok: true,
    value: {
      made_by_the_named_create_door: true,
      object_kind: input.object_kind,
      object_name,
      shop: input.shop,
      object_identity: input.object_identity,
    },
  };
}

/** Makes `<shop>:<situation_id>` for the Situation store class. */
export function create_situation_store_object(input: {
  shop: unknown;
  situation_id: unknown;
}): CreateStoreObjectOutcome {
  return create_store_object_name({
    object_kind: "situation_store",
    shop: input.shop,
    object_identity: input.situation_id,
    prefix_parts: [],
  });
}

/** Makes `<shop>:person:<person_id>` for the Person file store class. */
export function create_person_file_store_object(input: {
  shop: unknown;
  person_id: unknown;
}): CreateStoreObjectOutcome {
  return create_store_object_name({
    object_kind: "person_file_store",
    shop: input.shop,
    object_identity: input.person_id,
    prefix_parts: ["person"],
  });
}

/** Makes `<shop>:address:<address>` for the Address entry store class. */
export function create_address_entry_store_object(input: {
  shop: unknown;
  address: unknown;
}): CreateStoreObjectOutcome {
  return create_store_object_name({
    object_kind: "address_entry_store",
    shop: input.shop,
    object_identity: input.address,
    prefix_parts: ["address"],
  });
}

/** Makes `<shop>:register` for the Business register store class. */
export function create_business_register_store_object(input: {
  shop: unknown;
}): CreateStoreObjectOutcome {
  return create_store_object_name({
    object_kind: "business_register_store",
    shop: input.shop,
    object_identity: "register",
    prefix_parts: [],
  });
}

/**
 * True only for a value one of the four create doors made, with the kind the
 * caller needs. A raw string or a hand-built object is not accepted.
 */
export function is_a_created_store_object_name(
  value: unknown,
  expected_kind: StoreObjectKind,
): value is CreatedStoreObjectName {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<CreatedStoreObjectName>;
  if (
    candidate.made_by_the_named_create_door !== true ||
    candidate.object_kind !== expected_kind ||
    typeof candidate.object_name !== "string" ||
    typeof candidate.shop !== "string" ||
    typeof candidate.object_identity !== "string"
  ) {
    return false;
  }
  const parts = candidate.object_name.split(":");
  if (parts.length < 2 || parts.some((part) => part.length === 0)) {
    return false;
  }
  return parts[0] === candidate.shop;
}

/**
 * Split an object’s own name at its first colon into shop and the rest.
 * An empty part is `id_shape_wrong` (R35).
 */
export function split_a_store_object_name(
  object_name: string,
): { ok: true; shop: string; rest: string } | RefusedOrFaultWriteResult {
  const first_colon = object_name.indexOf(":");
  if (first_colon <= 0 || first_colon === object_name.length - 1) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R35",
      `Object name ${object_name} must be <shop>:<id> with both parts non-empty.`,
    );
  }
  const shop = object_name.slice(0, first_colon);
  const rest = object_name.slice(first_colon + 1);
  if (shop.length === 0 || rest.length === 0) {
    return create_refused_write_result_with_rule_id(
      "id_shape_wrong",
      "R35",
      `Object name ${object_name} must be <shop>:<id> with both parts non-empty.`,
    );
  }
  return { ok: true, shop, rest };
}
