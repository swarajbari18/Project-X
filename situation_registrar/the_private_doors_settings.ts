import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "./shapes/refuse_and_fault_result";
import type { WrittenByPart } from "./shapes/situation_write_request";

/**
 * The private door’s settings: which business and which Tend part is calling.
 *
 * They come from the calling program, never from the message body. A Tend
 * part that calls over a service binding supplies them as the binding’s props;
 * a running Worker supplies them as its vars. Exactly one source is read: when
 * props are supplied, vars are never consulted for a missing name, and the
 * other way round.
 *
 * The entry always writes the one header `x-tend-private-door-settings`
 * itself, overwriting any incoming header of that name. The object reads the
 * settings only from that header.
 */

export const TEND_SHOP_SETTING_NAME = "TEND_SHOP";
export const TEND_AUTHOR_SETTING_NAME = "TEND_AUTHOR";
export const THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME =
  "x-tend-private-door-settings";

export type ThePrivateDoorSettings = {
  shop: string;
  author: WrittenByPart;
};

export type ThePrivateDoorSettingsOutcome =
  | { ok: true; settings: ThePrivateDoorSettings }
  | RefusedOrFaultWriteResult;

const TEND_PARTS_THAT_MAY_AUTHOR_A_SITUATION_WRITE: ReadonlySet<string> =
  new Set([
    "conversation_manager",
    "situation_worker",
    "memory_link_keeper",
    "memory_cleaner",
  ]);

function settings_missing(detail: string): RefusedOrFaultWriteResult {
  return create_refused_write_result_with_rule_id(
    "private_door_settings_missing",
    "R103",
    detail,
  );
}

function read_both_names_from_one_source(
  source: Record<string, unknown>,
  source_name: string,
): ThePrivateDoorSettingsOutcome {
  const shop = source[TEND_SHOP_SETTING_NAME];
  const author = source[TEND_AUTHOR_SETTING_NAME];
  if (typeof shop !== "string" || shop.length === 0) {
    return settings_missing(
      `The private door settings from ${source_name} do not name a business in ${TEND_SHOP_SETTING_NAME}; there is no default shop.`,
    );
  }
  if (
    typeof author !== "string" ||
    !TEND_PARTS_THAT_MAY_AUTHOR_A_SITUATION_WRITE.has(author)
  ) {
    return settings_missing(
      `The private door settings from ${source_name} do not name a Tend part in ${TEND_AUTHOR_SETTING_NAME}.`,
    );
  }
  return {
    ok: true,
    settings: { shop, author: author as WrittenByPart },
  };
}

/**
 * Read the settings from exactly one source: props when the binding supplied
 * them, else vars. Never mixed.
 */
export function read_the_private_door_settings(source: {
  props?: unknown;
  vars?: unknown;
}): ThePrivateDoorSettingsOutcome {
  if (source.props !== null && typeof source.props === "object") {
    return read_both_names_from_one_source(
      source.props as Record<string, unknown>,
      "the binding’s props",
    );
  }
  if (source.vars !== null && typeof source.vars === "object") {
    return read_both_names_from_one_source(
      source.vars as Record<string, unknown>,
      "the Worker’s vars",
    );
  }
  return settings_missing(
    "The calling program supplied no private door settings in props or vars.",
  );
}

/** The header value the entry writes: the two names and their values. */
export function write_the_private_door_settings_header_value(
  settings: ThePrivateDoorSettings,
): string {
  return JSON.stringify({
    [TEND_SHOP_SETTING_NAME]: settings.shop,
    [TEND_AUTHOR_SETTING_NAME]: settings.author,
  });
}

/**
 * Always write the header itself; `set` overwrites any incoming header of
 * the same name, so a caller’s header never reaches the object.
 */
export function set_the_private_door_settings_header_on(
  headers: Headers,
  settings: ThePrivateDoorSettings,
): void {
  headers.set(
    THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
    write_the_private_door_settings_header_value(settings),
  );
}

/** The object reads the settings only from this header, never from the body. */
export function read_the_private_door_settings_from_the_request_header(
  request: Request,
): ThePrivateDoorSettingsOutcome {
  const raw = request.headers.get(THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME);
  if (raw === null) {
    return settings_missing(
      `The request carries no ${THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME} header; the object reads the settings only from that header.`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return settings_missing(
      `The ${THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME} header is not readable settings.`,
    );
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return settings_missing(
      `The ${THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME} header is not a settings object.`,
    );
  }
  return read_both_names_from_one_source(
    parsed as Record<string, unknown>,
    "the request header",
  );
}
