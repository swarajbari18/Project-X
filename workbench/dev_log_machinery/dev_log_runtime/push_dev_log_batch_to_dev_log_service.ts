import type {
  BatchAcceptanceBody,
  DevLogBatchEnvelope,
  DevLogLineRow,
  DevLogValuePiece,
} from "./types_for_dev_log_line_and_envelope";
import { keep_a_text_as_a_stored_value } from "./copy_a_value_for_a_line";

export type DevLogServiceBindingEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

/** The most UTF-8 bytes in the body of one delivery to the dev log service (2 MiB, DL15). */
export const MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY = 2_097_152;

/** The most UTF-8 bytes in one piece of one stored value's text (512 KiB, DL15). */
export const MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE = 524_288;

const encoder = new TextEncoder();
// `ignoreBOM: true` keeps a byte order mark that starts a piece as a character of the text.
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function utf8_bytes_of(text: string): number {
  return encoder.encode(text).length;
}

/**
 * Cuts one value's text into pieces that each fit one delivery (DL15), never inside a character.
 * A piece is at most 512 KiB of text, and also small enough that its JSON text fits a delivery:
 * control characters and quotes grow when written as JSON, so a text of them is cut smaller. The
 * law says "at most 512 KiB", so a smaller piece is allowed, and nothing is lost.
 * `whether_to_cut_inside_a_character` is the fault a gate row switches on: the old fixed-byte cut.
 */
export function cut_a_value_text_into_pieces_that_fit(
  text: string,
  options: {
    whether_to_cut_inside_a_character?: boolean;
    whether_to_cut_by_text_bytes_only?: boolean;
  } = {},
): string[] {
  const bytes = encoder.encode(text);
  const most_bytes_of_one_piece_as_json = MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY - 64 * 1024;
  if (
    bytes.length <= MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE &&
    (options.whether_to_cut_by_text_bytes_only === true || utf8_bytes_of(JSON.stringify(text)) <= most_bytes_of_one_piece_as_json)
  ) {
    return [text];
  }
  // Room for one piece's JSON text beside a delivery's own fixed fields.
  const whether_to_cut_by_text_bytes_only = options.whether_to_cut_by_text_bytes_only === true;
  const pieces: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE, bytes.length);
    if (end < bytes.length && options.whether_to_cut_inside_a_character !== true) {
      while (end > start && (bytes[end]! & 0xc0) === 0x80) {
        end -= 1;
      }
    }
    let piece_text = decoder.decode(bytes.subarray(start, end));
    while (
      !whether_to_cut_by_text_bytes_only &&
      options.whether_to_cut_inside_a_character !== true &&
      utf8_bytes_of(JSON.stringify(piece_text)) > most_bytes_of_one_piece_as_json
    ) {
      // A text of characters that grow as JSON (a NUL is six bytes): the piece shrinks, always
      // ending on a character boundary, until its JSON text fits a delivery.
      end -= Math.max(1, Math.floor((end - start) / 8));
      while (end > start && (bytes[end]! & 0xc0) === 0x80) {
        end -= 1;
      }
      piece_text = decoder.decode(bytes.subarray(start, end));
    }
    pieces.push(piece_text);
    start = end;
  }
  return pieces;
}

function size_of_one_delivery(delivery: DevLogBatchEnvelope): number {
  return utf8_bytes_of(JSON.stringify(delivery));
}

function whether_the_text_is_already_a_stored_value_mark(text: string): boolean {
  return /^\{"\$stored_value":\d+\}$/.test(text);
}

export type OneLineCutToFit = { line: DevLogLineRow; pieces: DevLogValuePiece[] };

/**
 * The most bytes of one line's JSON alone in a delivery: the budget, less the delivery's own
 * fixed fields and one value piece, so the line can always travel with the piece it names and
 * places still fit beside it.
 */
const ROOM_FOR_ONE_LINE_ALONE =
  MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY - MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE - 64 * 1024;

/**
 * Cuts one line until it fits one delivery with room for one value piece (DL15), whatever its
 * data holds. Every field of `data` that can be moved out is moved out: a text becomes a stored
 * value mark, and a list, object or number too large to stay inline becomes one too. Nothing is
 * lost: the same value travels as pieces and the line holds its mark.
 */
export function cut_one_line_until_it_fits_alone(line: DevLogLineRow, program: string): OneLineCutToFit {
  let current = line;
  const pieces: DevLogValuePiece[] = [];
  const value_numbers_already_cut: number[] = [];
  const keep_the_text_as_pieces = (field_name: string, text: string, mark: string): void => {
    const kept = keep_a_text_as_a_stored_value(text);
    if (!value_numbers_already_cut.includes(kept.value_number)) {
      value_numbers_already_cut.push(kept.value_number);
      const text_pieces = cut_a_value_text_into_pieces_that_fit(text);
      text_pieces.forEach((piece_text, index) => {
        pieces.push({ program, value_number: kept.value_number, piece: index, pieces: text_pieces.length, text: piece_text });
      });
    }
    current = { ...current, data: { ...current.data, [field_name]: mark } };
  };
  while (utf8_bytes_of(JSON.stringify(current)) > ROOM_FOR_ONE_LINE_ALONE) {
    const fields_that_can_move_out = Object.entries(current.data).filter(
      (entry): entry is [string, unknown] =>
        entry[1] !== undefined && !whether_the_text_is_already_a_stored_value_mark(String(entry[1])),
    );
    if (fields_that_can_move_out.length === 0) {
      break;
    }
    // The largest field first: one cut of it usually brings the line under the room.
    fields_that_can_move_out.sort(
      (left, right) => utf8_bytes_of(JSON.stringify(right[1])) - utf8_bytes_of(JSON.stringify(left[1])),
    );
    const [field_name, field_value] = fields_that_can_move_out[0]!;
    if (typeof field_value === "string") {
      keep_the_text_as_pieces(field_name, field_value, keep_a_text_as_a_stored_value(field_value).mark);
    } else {
      // A list, object or number that cannot stay inline: its JSON text travels as pieces and
      // the line holds the mark. The page reads it by the same value number as a text.
      keep_the_text_as_pieces(field_name, JSON.stringify(field_value), keep_a_text_as_a_stored_value(JSON.stringify(field_value)).mark);
    }
  }
  return { line: current, pieces };
}

/**
 * The value marks one line's data holds, as `${program}\u0000${value_number}`: the program is
 * the line's own, because a value number counts within one program (DL36).
 */
function stored_value_marks_of_one_line(line: DevLogLineRow): string[] {
  const marks: string[] = [];
  const look = (value: unknown): void => {
    if (typeof value === "string") {
      for (const match of value.matchAll(/\{"\$stored_value":(\d+)\}/g)) {
        marks.push(`${line.program}\u0000${Number(match[1])}`);
      }
      return;
    }
    if (!value || typeof value !== "object") {
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        look(item);
      }
      return;
    }
    const record = value as Record<string, unknown>;
    const names = Object.keys(record);
    if (names.length === 1 && names[0] === "$stored_value" && typeof record.$stored_value === "number") {
      marks.push(`${line.program}\u0000${record.$stored_value}`);
      return;
    }
    for (const item of Object.values(record)) {
      look(item);
    }
  };
  look(line.data);
  return marks;
}

/**
 * Splits a batch into deliveries, in order, so that the body of each delivery (the JSON text of
 * its envelope, counted in UTF-8 bytes) is at most 2 MiB, values included (DL15).
 *
 * The texts go before the lines that hold their marks (DL36): every value of the push is packed
 * first, and a line is placed only in a delivery after the last piece of every mark it holds, so
 * no line ever arrives before its text, across deliveries and across overlapping pushes.
 *
 * Lines are taken in the order they are held and never reordered. A line that alone would make a
 * delivery too large is first cut as the law cuts values, so no delivery is over the budget even
 * for the first item. A piece that does not fit opens the next delivery and goes there. A piece
 * is at most 512 KiB, so it always fits alone. Nothing is refused or lost for its size.
 * `dropped_before` rides on the first delivery and `last` on the final one.
 */
export function split_a_dev_log_batch_into_deliveries_that_each_fit(
  envelope: DevLogBatchEnvelope,
  options: {
    whether_a_line_that_does_not_fit_is_cut?: boolean;
    whether_a_piece_that_has_no_room_is_pushed_anyway?: boolean;
    whether_to_reserve_room_for_the_tail?: boolean;
  } = {},
): DevLogBatchEnvelope[] {
  const whether_to_cut_a_line = options.whether_a_line_that_does_not_fit_is_cut !== false;
  // `dropped_before` rides on the first delivery and `last` on the final one, added after packing;
  // their bytes are reserved while packing so a full delivery never tips over the budget.
  const bytes_of_the_tail =
    options.whether_to_reserve_room_for_the_tail === false
      ? 0
      : utf8_bytes_of(JSON.stringify({ dropped_before: envelope.dropped_before ?? null, last: envelope.last ?? null })) -
        utf8_bytes_of(JSON.stringify({ dropped_before: null, last: null }));
  const budget_with_the_tail = MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY - bytes_of_the_tail;
  const deliveries: DevLogBatchEnvelope[] = [];
  let current: DevLogBatchEnvelope = {
    ...envelope,
    lines: [],
    values: [],
    dropped_before: undefined,
    last: undefined,
  };
  const finish_the_delivery = (): void => {
    deliveries.push(current);
    current = {
      ...envelope,
      lines: [],
      values: [],
      delivery_number: current.delivery_number + 1,
      dropped_before: undefined,
      last: undefined,
    };
  };

  /** The delivery that carries a value's last piece: a line holding its mark goes after it (DL36). */
  const delivery_of_the_last_piece_of_a_value = new Map<string, number>();
  const key_of_one_value = (piece: DevLogValuePiece): string => `${piece.program}\u0000${piece.value_number}`;

  const add_one_piece = (piece: DevLogValuePiece): void => {
    if (
      options.whether_a_piece_that_has_no_room_is_pushed_anyway !== true &&
      size_of_one_delivery({ ...current, values: [...current.values, piece] }) > budget_with_the_tail
    ) {
      // The piece has no room beside what this delivery holds: it goes into a delivery of its
      // own, sized with its pieces, and no line is added on top of it. A piece is at most
      // 512 KiB (DL15), so it always fits alone.
      finish_the_delivery();
    }
    current.values.push(piece);
    delivery_of_the_last_piece_of_a_value.set(key_of_one_value(piece), deliveries.length);
  };

  const pieces_of_each_value = new Map<string, DevLogValuePiece[]>();
  for (const piece of envelope.values ?? []) {
    const key = key_of_one_value(piece);
    pieces_of_each_value.set(
      key,
      [...(pieces_of_each_value.get(key) ?? []), piece].sort((left, right) => left.piece - right.piece),
    );
  }
  const values_whose_text_is_added = new Set<string>();
  /** Adds every piece of one value, once, before the first line that holds its mark. */
  const add_the_text_of = (key: string): void => {
    if (values_whose_text_is_added.has(key)) {
      return;
    }
    values_whose_text_is_added.add(key);
    for (const piece of pieces_of_each_value.get(key) ?? []) {
      add_one_piece(piece);
    }
  };
  // The texts of the marks the lines hold go before those lines (DL36), so each line can be
  // placed after the last piece of every mark it holds.
  for (const line of envelope.lines) {
    for (const mark of stored_value_marks_of_one_line(line)) {
      add_the_text_of(mark);
    }
  }

  for (const line of envelope.lines) {
    const cut = whether_to_cut_a_line
      ? cut_one_line_until_it_fits_alone(line, envelope.program)
      : { line, pieces: [] as DevLogValuePiece[] };
    /* A line that holds a mark is sent only after every delivery that carries its text is
       settled (DL36): it goes into a delivery after the last piece of each mark it holds. */
    let delivery_of_the_last_piece = -1;
    for (const mark of stored_value_marks_of_one_line(cut.line)) {
      delivery_of_the_last_piece = Math.max(
        delivery_of_the_last_piece,
        delivery_of_the_last_piece_of_a_value.get(mark) ?? -1,
      );
    }
    while (deliveries.length <= delivery_of_the_last_piece) {
      finish_the_delivery();
    }
    const candidate = { ...current, lines: [...current.lines, cut.line] };
    if (
      (current.lines.length > 0 || current.values.length > 0) &&
      size_of_one_delivery(candidate) > budget_with_the_tail
    ) {
      finish_the_delivery();
    }
    current.lines.push(cut.line);
    /* The pieces of a line cut here travel after it: the line is small once cut, and a piece that
       has no room beside it opens a delivery of its own (the law's 2 MiB budget, T11). */
    for (const piece of cut.pieces) {
      add_one_piece(piece);
    }
  }

  // The values no line holds a mark for go after the lines, as they did before.
  for (const piece of envelope.values ?? []) {
    if (!values_whose_text_is_added.has(key_of_one_value(piece))) {
      add_one_piece(piece);
    }
  }

  deliveries.push(current);
  const placesByNumber = new Map(envelope.places.map((place) => [place.place_number, place]));
  return deliveries.map((delivery, index) => ({
    ...delivery,
    // Each delivery carries the places its own lines use, not the whole build's table.
    places: [
      ...new Map(
        delivery.lines
          .map((line) => [line.place, placesByNumber.get(line.place)] as const)
          .filter((entry): entry is readonly [number, NonNullable<typeof entry[1]>] => entry[1] !== undefined),
      ).values(),
    ],
    delivery_number: envelope.delivery_number + index,
    dropped_before: index === 0 ? envelope.dropped_before : undefined,
    last: index === deliveries.length - 1 ? envelope.last : undefined,
  }));
}

function whether_response_is_logging_accept(response: Response): boolean {
  if (response.status < 200 || response.status >= 300) {
    return false;
  }
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json");
}

/**
 * One delivery through the private door: the service binding is the named entrypoint
 * `ReceiveDevLogLines` (DL35), so the request carries the delivery and nothing decides by its
 * path. The open address of the service never accepts a delivery (T14).
 */
async function post_once(env: DevLogServiceBindingEnv, envelope: DevLogBatchEnvelope): Promise<boolean> {
  const request = new Request("https://dev-log-service.internal/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const response = await env.DEV_LOG_SERVICE.fetch(request);
  if (!whether_response_is_logging_accept(response)) {
    return false;
  }
  try {
    const body = (await response.json()) as BatchAcceptanceBody;
    return typeof body.accepted_line_count === "number";
  } catch {
    return false;
  }
}

/** Sends one delivery; when that fails for any reason sends it once more; false after the second failure. */
async function push_one_delivery_with_one_retry(
  env: DevLogServiceBindingEnv,
  delivery: DevLogBatchEnvelope,
  most_tries: number,
): Promise<boolean> {
  for (let attempt = 1; attempt <= most_tries; attempt += 1) {
    try {
      if (await post_once(env, delivery)) {
        return true;
      }
    } catch {
      // Tried again below, then given up on.
    }
  }
  return false;
}

export type WhatAPushDelivered = {
  accepted_every_delivery: boolean;
  /** The lines of the deliveries that were accepted, in the order they were sent. */
  lines_that_were_accepted: DevLogLineRow[];
  /** The lines of the deliveries that were given up (DL39): dropped, while the next delivery is still sent. */
  lines_that_were_given_up: DevLogLineRow[];
  /** The value numbers whose every piece was in an accepted delivery: only they count as sent. */
  value_numbers_whose_text_was_accepted: number[];
  /** How many deliveries were tried, a delivery that failed on both of its tries included. */
  deliveries_tried: number;
};

/**
 * Sends the batch as deliveries, one after another in order. A delivery that fails for any
 * reason is sent once more. After its second failure it is given up: its lines are dropped and
 * reported, and the deliveries after it are still sent (DL39) - a later delivery never arrives
 * before an earlier one, and one failure never stops the rest. It never throws: a logging
 * problem never reaches the product (DL4, DL39).
 */
export async function push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
  options: { most_tries_per_delivery?: number } = {},
): Promise<WhatAPushDelivered> {
  if (!envelope.lines.length && !(envelope.values ?? []).length) {
    return {
      accepted_every_delivery: true,
      lines_that_were_accepted: [],
      lines_that_were_given_up: [],
      value_numbers_whose_text_was_accepted: [],
      deliveries_tried: 0,
    };
  }
  const most_tries = Math.max(1, options.most_tries_per_delivery ?? 2);
  const lines_that_were_accepted: DevLogLineRow[] = [];
  const lines_that_were_given_up: DevLogLineRow[] = [];
  const value_numbers_seen = new Set<number>();
  const value_numbers_of_given_up_deliveries = new Set<number>();
  const see_the_values_of = (delivery: DevLogBatchEnvelope): void => {
    for (const piece of delivery.values ?? []) {
      value_numbers_seen.add(piece.value_number);
    }
  };
  let deliveries_tried = 0;
  let accepted_every_delivery = true;
  try {
    for (const delivery of split_a_dev_log_batch_into_deliveries_that_each_fit(envelope)) {
      deliveries_tried += 1;
      see_the_values_of(delivery);
      if (await push_one_delivery_with_one_retry(env, delivery, most_tries)) {
        lines_that_were_accepted.push(...delivery.lines);
      } else {
        accepted_every_delivery = false;
        lines_that_were_given_up.push(...delivery.lines);
        for (const piece of delivery.values ?? []) {
          value_numbers_of_given_up_deliveries.add(piece.value_number);
        }
      }
    }
  } catch {
    // A delivery cut short leaves its values unaccepted: they count as not sent, and are sent again.
  }
  return {
    accepted_every_delivery,
    lines_that_were_accepted,
    lines_that_were_given_up,
    value_numbers_whose_text_was_accepted: [...value_numbers_seen].filter(
      (value_number) => !value_numbers_of_given_up_deliveries.has(value_number),
    ),
    deliveries_tried,
  };
}

/** Whether every delivery of the batch was accepted. */
export async function push_dev_log_batch_to_dev_log_service(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<boolean> {
  return (await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope))
    .accepted_every_delivery;
}
