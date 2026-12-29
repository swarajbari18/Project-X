import {
  copy_a_value_for_a_line,
  mark_these_values_sent,
  take_the_unsent_values_of_this_program,
} from "../../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import { cut_a_value_text_into_pieces_that_fit } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { run_with_secret_hiding_for_one_recording } from "../../dev_log_machinery/dev_log_runtime/hide_secrets_while_copying";
import { split_a_dev_log_batch_into_deliveries_that_each_fit } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import {
  BUNDLED_FULL_SIMULATION_PROFILE_CONFIG,
  BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG,
} from "../../config/profile_configs_bundled_beside_jsonc_for_worker";

export const THE_PROGRAM_SECRET_IN_THE_ENV = "a-secret-only-this-program-knows";

export function run_a_copy_in_a_secret_scope<T>(work: () => T, over: { hide_field_names?: boolean } = {}): T {
  return run_with_secret_hiding_for_one_recording(
    { SOME_BINDING: THE_PROGRAM_SECRET_IN_THE_ENV },
    {
      known_secret_field_names_for_redaction: over.hide_field_names === false ? [] : ["payment_key"],
      names_that_are_not_secrets: [],
    },
    work,
  );
}

export function assert_the_three_ways_of_hiding(seen: {
  by_field_name: string;
  by_key_shape_in_a_sentence: string;
  by_the_programs_own_value_in_a_link: string;
}): void {
  // A copied text is JSON-quoted, so the hidden words sit inside quotes.
  if (!seen.by_field_name.includes("[hidden: payment_key]")) {
    throw new Error(`A payment_key field must be hidden by its name; got ${seen.by_field_name}.`);
  }
  if (!seen.by_key_shape_in_a_sentence.includes("[hidden")) {
    throw new Error(`A key shape inside a sentence must be hidden; got ${seen.by_key_shape_in_a_sentence}.`);
  }
  if (!seen.by_the_programs_own_value_in_a_link.includes("[hidden")) {
    throw new Error(`The program's own secret in a link must be hidden; got ${seen.by_the_programs_own_value_in_a_link}.`);
  }
}

export function a_three_megabyte_text(): string {
  const piece = "rose-é-🌹-";
  return piece.repeat(Math.ceil((3 * 1024 * 1024) / piece.length));
}

/** The long value as pieces, packed into deliveries: no delivery over 2 MiB, every piece arrives. */
export function split_a_long_value_into_deliveries(
  pieces: readonly string[],
  text: string,
): {
  sizes: number[];
  joined: string;
  text: string;
} {
  const values = pieces.map((piece, index) => ({
    program: "value-program-",
    value_number: 1,
    piece: index,
    pieces: pieces.length,
    text: piece,
  }));
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-value-delivery",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "value-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [
      {
        program: "value-program-",
        number: 1,
        moment: "function_went_in",
        place: 0,
        call: "1",
        called_by: "0",
        position: "0",
        time: 1,
        data: { given: '{"$stored_value":1}' },
      },
    ],
    values,
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope);
  return {
    sizes: deliveries.map((delivery) => new TextEncoder().encode(JSON.stringify(delivery)).length),
    joined: deliveries
      .flatMap((delivery) => delivery.values)
      .sort((left, right) => left.piece - right.piece)
      .map((piece) => piece.text)
      .join(""),
    text,
  };
}

/**
 * One line whose own inline data text is over 2 MiB, split with the law's cut on (default) or
 * off (the broken version). Returns each delivery's size and the text read back from the pieces.
 */
export function split_a_batch_with_one_huge_line(options: { whether_to_cut?: boolean } = {}): {
  sizes: number[];
  field_text: string;
  joined: string;
  text: string;
} {
  const text = a_three_megabyte_text();
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-huge-line",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "huge-line-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [
      {
        program: "huge-line-program-",
        number: 1,
        moment: "function_went_in",
        place: 0,
        call: "1",
        called_by: "0",
        position: "0",
        time: 1,
        data: { given: text },
      },
    ],
    values: [],
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope, {
    whether_a_line_that_does_not_fit_is_cut: options.whether_to_cut !== false,
  });
  const encoder = new TextEncoder();
  return {
    sizes: deliveries.map((delivery) => encoder.encode(JSON.stringify(delivery)).length),
    field_text: String(deliveries[0]!.lines[0]!.data.given),
    joined: deliveries
      .flatMap((delivery) => delivery.values)
      .sort((left, right) => left.piece - right.piece)
      .map((piece) => piece.text)
      .join(""),
    text,
  };
}

/**
 * One line whose non-text data is huge: a list of 500,000 numbers. Split with the law's cut on
 * (default) or off (the broken version). Returns each delivery's size and the lines as they
 * arrive, so the list can be read back.
 */
export function split_a_batch_with_a_huge_number_list(options: { whether_to_cut?: boolean } = {}): {
  sizes: number[];
  lines: Array<{ number: number; data: Record<string, unknown> }>;
  text: number[];
} {
  const list = Array.from({ length: 500_000 }, (_, index) => index);
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-huge-list",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "huge-list-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [
      {
        program: "huge-list-program-",
        number: 1,
        moment: "function_went_in",
        place: 0,
        call: "1",
        called_by: "0",
        position: "0",
        time: 1,
        data: { given: list },
      },
    ],
    values: [],
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope, {
    whether_a_line_that_does_not_fit_is_cut: options.whether_to_cut !== false,
  });
  const encoder = new TextEncoder();
  return {
    sizes: deliveries.map((delivery) => encoder.encode(JSON.stringify(delivery)).length),
    lines: deliveries.flatMap((delivery) =>
      delivery.lines.map((line) => ({ number: line.number, data: line.data })),
    ),
    text: list,
  };
}

/**
 * One line of 1.2 MiB (four 300 KB fields, so it stays under the room a line has alone) and a
 * value of 1.1 MB (three pieces: 512 KiB, 512 KiB, the rest): the first piece fits beside the
 * line, the second has no room. Split with the law on (default) or with the size check switched
 * off (the broken version), which pushes the second piece beside the first anyway.
 */
export function split_a_batch_with_one_piece_too_large_beside_a_line(options: { whether_to_size_with_the_piece?: boolean } = {}): {
  sizes: number[];
  deliveries: Array<{ lines: number[]; values: number[] }>;
  text: string;
} {
  const text = "y".repeat(1_100_000);
  const fields_of_the_line: Record<string, string> = {};
  for (let field = 1; field <= 4; field += 1) {
    fields_of_the_line[`field_${field}`] = "z".repeat(300_000);
  }
  const pieces = cut_a_value_text_into_pieces_that_fit(text);
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-huge-piece",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "huge-piece-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [
      { program: "huge-piece-program-", number: 1, moment: "function_went_in", place: 0, call: "1", called_by: "0", position: "0", time: 1, data: fields_of_the_line },
    ],
    values: pieces.map((piece_text, index) => ({
      program: "huge-piece-program-",
      value_number: 1,
      piece: index,
      pieces: pieces.length,
      text: piece_text,
    })),
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope, {
    whether_a_piece_that_has_no_room_is_pushed_anyway: options.whether_to_size_with_the_piece === false,
  });
  const encoder = new TextEncoder();
  return {
    sizes: deliveries.map((delivery) => encoder.encode(JSON.stringify(delivery)).length),
    deliveries: deliveries.map((delivery) => ({
      lines: delivery.lines.map((line) => line.number),
      values: delivery.values.map((value) => value.piece),
    })),
    text,
  };
}

/**
 * One value made of control characters (NUL): 512 KiB of text is one piece, but about 3 MB as
 * JSON, so the piece must be cut smaller to fit a delivery. With `whether_to_cut_by_text_bytes_only`
 * the old cut runs (the broken version): one full 512 KiB piece per delivery.
 */
export function split_a_batch_with_a_control_character_text(options: { whether_to_cut_by_text_bytes_only?: boolean } = {}): {
  sizes: number[];
  pieces: string[];
  pieces_joined: string;
  text: string;
} {
  const text = "\u0000".repeat(512 * 1024);
  const pieces = cut_a_value_text_into_pieces_that_fit(text, {
    whether_to_cut_inside_a_character: false,
    whether_to_cut_by_text_bytes_only: options.whether_to_cut_by_text_bytes_only,
  });
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-control-characters",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "control-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [],
    values: pieces.map((piece_text, index) => ({
      program: "control-program-",
      value_number: 1,
      piece: index,
      pieces: pieces.length,
      text: piece_text,
    })),
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope);
  const encoder = new TextEncoder();
  return {
    sizes: deliveries.map((delivery) => encoder.encode(JSON.stringify(delivery)).length),
    pieces,
    pieces_joined: pieces.join(""),
    text,
  };
}

/**
 * Five value pieces of 419,256 bytes fill one delivery to 2,097,148 bytes - a few bytes under the
 * budget - and the envelope carries `dropped_before` and `last`, which the final delivery holds
 * too. With the tail reserved (default) the pieces are packed lower; without it (the broken
 * version) the tail is added on top of a full delivery.
 */
export function split_a_batch_filled_to_the_budget(options: { whether_to_reserve_room_for_the_tail?: boolean } = {}): {
  sizes_with_the_tail: number[];
} {
  const text = "x".repeat(419_256);
  const values = [1, 2, 3, 4, 5].map((piece) => ({ program: "size-program-", value_number: 1, piece, pieces: 5, text }));
  const envelope = {
    wire_version: 2 as const,
    recording: {
      which_watched_recording_tier: "tier_2" as const,
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-run",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: "Gate",
    program: "size-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [],
    values,
    dropped_before: { how_many_lines: 4, why: "The dev log service did not accept this delivery after its one retry, so these lines were dropped (DL39)." },
    last: { lines_made: 123456 },
  };
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(envelope, {
    whether_to_reserve_room_for_the_tail: options.whether_to_reserve_room_for_the_tail,
  });
  const encoder = new TextEncoder();
  return { sizes_with_the_tail: deliveries.map((delivery) => encoder.encode(JSON.stringify(delivery)).length) };
}

export function copy_a_long_text_and_read_its_pieces(): {
  mark: string;
  pieces: string[];
  joined: string;
  text: string;
} {
  run_a_copy_in_a_secret_scope(() => {
    // Nothing secret here: the copy keeps the long text as a stored value.
  });
  const text = a_three_megabyte_text();
  const mark = copy_a_value_for_a_line(text, "answer");
  const values = take_the_unsent_values_of_this_program();
  const mine = values.find((value) => value.text === text);
  if (!mine) {
    throw new Error("The long text was not kept as a stored value.");
  }
  const pieces = cut_a_value_text_into_pieces_that_fit(mine.text);
  mark_these_values_sent([mine.value_number]);
  return { mark, pieces, joined: pieces.join(""), text };
}

export function copy_a_request_without_reading_its_body(): {
  words: string;
  request: Request;
} {
  const request = new Request("https://example.test/things/7", { method: "POST", body: "the body" });
  const words = copy_a_value_for_a_line(request, "request");
  return { words, request };
}

export function assert_the_request_body_was_not_read(words: string): void {
  if (!words.includes("POST /things/7") || !words.includes("body not read")) {
    throw new Error(`A request copy must show its method and address and say the body was not read; got ${words}.`);
  }
}

export function both_profile_key_lists(): { quiet: string[]; full: string[] } {
  return {
    quiet: BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG.known_secret_field_names_for_redaction as string[],
    full: BUNDLED_FULL_SIMULATION_PROFILE_CONFIG.known_secret_field_names_for_redaction as string[],
  };
}

export function assert_both_profiles_hold_the_same_secret_name_list(): void {
  const { quiet, full } = both_profile_key_lists();
  if (quiet.join(",") !== full.join(",")) {
    throw new Error("The two profiles must hold the same secret field name list (DL30).");
  }
}

export function copy_three_names_in_a_scope(settings: { names_that_are_not_secrets?: string[] } = {}): {
  x_api_key: string;
  refresh_token: string;
  token_holder: string;
  token: string;
  other_token: string;
} {
  return run_with_secret_hiding_for_one_recording(
    {},
    {
      known_secret_field_names_for_redaction: ["x_api_key", "refresh_token", "token"],
      names_that_are_not_secrets: settings.names_that_are_not_secrets ?? ["token"],
    },
    () => {
      return {
        x_api_key: copy_a_value_for_a_line("key-one", "x-api-key"),
        refresh_token: copy_a_value_for_a_line("token-two", "refresh_token"),
        token_holder: copy_a_value_for_a_line("holder", "token_holder"),
        token: copy_a_value_for_a_line("row\u0000key", "token"),
        other_token: copy_a_value_for_a_line("other", "other_token"),
      };
    },
  );
}
