import type {
  DevLogBatchEnvelope,
  DevLogCodeRecordPart,
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
  WatchedRecordingContextSnapshot,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";
import { a_line } from "./harness_for_run_store_rows";

/**
 * T19 and T20 (low_level_spec.md:1416-1417), the two memory rows of piece 10.7.
 *
 * The law these rows read:
 * - DL40 (:280): "If one program holds more than 32 MiB of unsent lines, it records only call
 *   endings until a delivery is accepted, and writes `moment_cap_reached`."
 * - WR11 (:471): "The log service keeps at most 64 MiB of temporary lines. A temporary run stays
 *   until its tab is closed or the service stops. When memory is full, new lines are refused and
 *   the page says so."
 * - The settings table (:167-168): `maximum_unsent_bytes_held_by_one_program` is 32 MiB;
 *   `maximum_temporary_line_bytes_kept_by_the_log_service` is 64 MiB.
 * - T19 (:1416): "Make 40 MiB of lines with no wait | Read the product answer and the stored rows
 *   | The product answers the same; a limit line is stored | Yes | The program runs out of
 *   memory".
 * - T20 (:1417): "Fill temporary memory, then send a curl | Read old buckets and the page words |
 *   Old runs stay; the page says memory is full | Yes | An old run disappears".
 * - Screen §3.41 item 41 (:1622): "When temporary memory is full, new lines are refused and the
 *   page says memory is full (WR11, T20)."
 *
 * This helper holds the pure parts (the lines to make, the checks over what was read, the joints
 * and the broken versions), so `rows_that_have_a_broken_version.ts` can read them in plain Node.
 * The spec runs them in the Workers pool.
 */

/** The law's two memory settings (:167-168), in bytes. */
export const MOST_UNSENT_BYTES_HELD_BY_ONE_PROGRAM = 32 * 1024 * 1024;
export const MOST_TEMPORARY_LINE_BYTES_KEPT = 64 * 1024 * 1024;

const utf8_encoder = new TextEncoder();

/**
 * The bytes of a text as UTF-8: the unit the sender counts (DL15: a value is cut by UTF-8 bytes)
 * and the unit the log service's cap must count too (WR11), so a non-ASCII line is never
 * under-counted. `JSON.stringify(...).length` is not this: it counts UTF-16 code units, one per
 * `é` and two per emoji.
 */
export function utf8_bytes_of_text(text: string): number {
  return utf8_encoder.encode(text).length;
}

/** The UTF-8 bytes of one thing as its JSON text: how a line, a value piece or a record part travels. */
export function utf8_bytes_of_json(value: unknown): number {
  return utf8_bytes_of_text(JSON.stringify(value));
}

/** The law's 40 MiB of unsent lines (T19), and the bytes the run must hold. */
export const LEAST_UNSENT_BYTES_OF_THE_RUN = 40 * 1024 * 1024;

/** How many watched calls the 40 MiB run makes: 40 calls, each holding about one MiB. */
export const LINES_OF_THE_UNSENT_RUN = 40;

/** Every call of the run: the 40 calls holding lines, and the one call that made them. */
export const CALLS_OF_THE_UNSENT_RUN = LINES_OF_THE_UNSENT_RUN + 1;

/** One 200-character text: short enough that the copy keeps it inline in its line, not as a value. */
const A_TEXT_KEPT_INLINE = "z".repeat(200);

/**
 * The inputs of one watched call, as `given`: `chunks` texts of 200 characters each, which the
 * copy keeps inline (a text over 200 characters would become a stored value instead).
 */
export function given_of_about_mebibytes(
  chunks: number,
  call: number,
): Array<[string, unknown]> {
  return Array.from(
    { length: chunks },
    (_, index) => [`p${index}_of_call_${call}`, A_TEXT_KEPT_INLINE] as [string, unknown],
  );
}

/** The temporary run every delivery of these rows belongs to, before a key is put in. */
const A_TEMPORARY_RUN: WatchedRecordingContextSnapshot = {
  which_watched_recording_tier: "tier_2",
  recording_key_for_tier_1: "",
  ephemeral_watch_key_for_tier_2: "",
  thing_name_for_home_row: "",
  attempt_number_for_thing: 0,
  how_this_run_was_started_when_known: "scratch_http_fetch",
  trigger_words_for_temporary_run: "POST /the-locked-curl",
};

/** One delivery to the log service, as the watched program sends it. */
export function an_envelope_for_a_temporary_run(
  ephemeral_watch_key: string,
  delivery_number: number,
  lines: DevLogLineRow[],
  over: Partial<DevLogBatchEnvelope> = {},
): DevLogBatchEnvelope {
  return {
    wire_version: 2,
    recording: { ...A_TEMPORARY_RUN, ephemeral_watch_key_for_tier_2: ephemeral_watch_key },
    build: "gate-build",
    part: "Gate",
    program: lines[0]?.program ?? "gate-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number,
    lines,
    values: [],
    ...over,
  };
}

/** One line of the filling run: about one MiB of inline text, so the service counts it as held. */
export function a_line_of_the_filling_run(line_number: number): DevLogLineRow {
  return a_line({
    number: line_number,
    moment: "function_went_in",
    call: `${line_number}`,
    position: "0",
    data: { given: given_of_about_mebibytes(4800, line_number).map(([name, value]) => `${name} ${value}`).join(", ") },
  });
}

/** One short line of a temporary run, whose given text the row reads back. */
export function a_line_of_an_old_run(line_number: number, the_text: string): DevLogLineRow {
  return a_line({
    number: line_number,
    moment: "function_went_in",
    call: `${line_number}`,
    position: "0",
    data: { given: the_text },
  });
}

/** One line whose given text is exactly `text`: a fill can bring a bucket to an exact byte count. */
export function a_line_whose_given_is(line_number: number, text: string): DevLogLineRow {
  return a_line_of_an_old_run(line_number, text);
}

/**
 * One line whose JSON text is exactly `target_bytes` UTF-8 bytes long (ASCII text, so UTF-8 and
 * UTF-16 agree): the fill brings a bucket to the exact room it wants left.
 */
export function a_line_of_exactly_json_bytes(
  line_number: number,
  target_bytes: number,
): DevLogLineRow {
  const overhead = utf8_bytes_of_json(a_line_whose_given_is(line_number, ""));
  const text_length = target_bytes - overhead;
  if (text_length < 0 || !Number.isInteger(text_length)) {
    throw new Error(
      `A line of exactly ${target_bytes} bytes cannot be made: its JSON is already ${overhead} bytes before its text (line ${line_number}).`,
    );
  }
  return a_line_whose_given_is(line_number, "a".repeat(text_length));
}

/**
 * One line of multi-byte characters: `é` is one UTF-16 code unit and two UTF-8 bytes, so the
 * line's UTF-16 length is below its UTF-8 length.
 */
export function a_line_of_multi_byte_characters(
  line_number: number,
  how_many_characters: number,
): DevLogLineRow {
  return a_line_whose_given_is(line_number, "é".repeat(how_many_characters));
}

/** One piece of one stored value's text (DL15). */
export function a_value_piece(over: {
  program: string;
  value_number: number;
  piece: number;
  pieces: number;
  text: string;
}): DevLogValuePiece {
  return { ...over };
}

/** One part of one build's code record (DL38): one file's text, in its own pieces. */
export function a_code_record_part(over: {
  build: string;
  file: string;
  file_text: string;
  file_text_piece: number;
  file_text_pieces: number;
}): DevLogCodeRecordPart {
  return {
    ...over,
    functions: [],
    places: [],
    startup_values: [],
  };
}

/**
 * One place row of a build's place table, with the text a real one carries: the file, the
 * function and the test's own source text are each several hundred bytes, so a delivery of
 * places is real weight in a bucket, never a few dozen bytes.
 */
export function a_place_row(
  place_number: number,
  over: Partial<DevLogPlaceRow> = {},
): DevLogPlaceRow {
  return {
    place_number,
    file: `workbench/tests/gate/a_file_whose_name_is_long_number_${place_number}.ts`,
    line: 100 + place_number,
    function_name: `a_watched_function_that_makes_line_${place_number}`,
    class_name: "AClassWhoseNameIsLongEnoughToBeReal",
    name: `a_name_of_the_place_${place_number}`,
    kind_word: "function_went_in",
    source_text_of_the_test:
      `the source text of the test at place ${place_number}: ` +
      "it calls the watched function with a value and reads the line. ".repeat(8),
    written_types: "{ the_first: string; the_second: number }",
    written_inside: "inside a function whose name is written",
    asks_an_ai_model: false,
    ...over,
  };
}

/* ---------- T19: 40 MiB of lines made with no wait ---------- */

export type OneWatchedRunForMemory = {
  answer: { status: number; text: string };
  ephemeral_watch_key: string;
  deliveries: Array<{ line_bytes: number; sent_after_the_product_returned: boolean }>;
};

const A_CALL_ENDING = new Set(["function_came_out", "outside_call_came_out"]);

/**
 * The bytes of one call's `given` as its went-in line holds it: each pair is `name value`,
 * joined by ", ", and a 200-character text is copied as its JSON text (202 characters, kept
 * inline). This is the largest line the run makes, so it is what one call's worth of lines is.
 */
export function bytes_of_one_given(chunks: number, call: number): number {
  return given_of_about_mebibytes(chunks, call).reduce(
    (total, [name, value], index) =>
      total +
      String(name).length +
      1 +
      JSON.stringify(value).length +
      (index === 0 ? 0 : 2),
    0,
  );
}

/** The bytes of lines the spec asked one run to make: the 40 calls, each with its `given`. */
export function bytes_the_spec_asked_the_run_to_make(chunks: number): number {
  let total = 0;
  for (let call = 0; call < LINES_OF_THE_UNSENT_RUN; call += 1) {
    total += bytes_of_one_given(chunks, call);
  }
  return total;
}

/**
 * T19's Given: 40 MiB of lines made with no wait.
 *
 * The 40 MiB is proved from the row's own construction (40 calls, each given 4800 texts of 200
 * characters), never from what the deliveries hold: once DL40's cap is enforced most of those
 * lines are not recorded, so the deliveries can prove nothing about how much was made. A
 * delivery sent before the product returned would mean the program waited somewhere, and the
 * lines were then made across deliveries instead of in one held batch.
 */
export function assert_the_run_made_its_forty_mebibytes_with_no_wait(
  run: OneWatchedRunForMemory,
  chunks: number,
): void {
  const bytes_the_spec_asked_for = bytes_the_spec_asked_the_run_to_make(chunks);
  if (bytes_the_spec_asked_for < LEAST_UNSENT_BYTES_OF_THE_RUN) {
    throw new Error(
      `The no-wait run: the law's run makes 40 MiB of lines; this row asks for ${(bytes_the_spec_asked_for / (1024 * 1024)).toFixed(1)} MiB (${bytes_the_spec_asked_for} bytes): ${LINES_OF_THE_UNSENT_RUN} calls, each given ${chunks} texts of 200 characters.`,
    );
  }
  const sent_before_the_product_returned = run.deliveries.filter(
    (delivery) => !delivery.sent_after_the_product_returned,
  ).length;
  if (sent_before_the_product_returned > 0) {
    throw new Error(
      `The no-wait run: the lines are made with no wait between them, so every delivery is sent only after the product returned; ${sent_before_the_product_returned} of ${run.deliveries.length} deliveries were sent before it returned.`,
    );
  }
}

/**
 * The cap really held: the deliveries hold no more than the cap plus one call's worth of lines.
 * DL40 records only call endings once a program holds more than 32 MiB, so a correct run
 * delivers about the cap, never all 40 MiB it made. More than this bound means the lines were
 * kept over the cap.
 */
export function assert_the_delivered_lines_stayed_under_the_cap(
  run: OneWatchedRunForMemory,
  chunks: number,
): void {
  const delivered = run.deliveries.reduce(
    (total, delivery) => total + delivery.line_bytes,
    0,
  );
  /** Room over the cap and one call's lines for the limit line and the small call endings. */
  const ROOM_FOR_THE_LIMIT_LINE_AND_THE_ENDINGS = 64 * 1024;
  const most = MOST_UNSENT_BYTES_HELD_BY_ONE_PROGRAM +
    bytes_of_one_given(chunks, LINES_OF_THE_UNSENT_RUN - 1) +
    ROOM_FOR_THE_LIMIT_LINE_AND_THE_ENDINGS;
  if (delivered > most) {
    throw new Error(
      `The held bytes: DL40 keeps one program to 32 MiB of unsent lines, and once it holds that only call endings are recorded, so the deliveries hold at most the cap plus the one call's lines that crossed it (${most} bytes); they hold ${(delivered / (1024 * 1024)).toFixed(1)} MiB (${delivered} bytes), as if every line of the run was kept.`,
    );
  }
}

/**
 * T19's first Then: the product answers the same as when the run is small. The cap changes what
 * is recorded, never what the product answers (DL40 limits recording only).
 */
export function assert_the_answer_is_the_small_runs_answer(
  small: OneWatchedRunForMemory,
  big: OneWatchedRunForMemory,
): void {
  if (
    big.answer.status !== small.answer.status ||
    big.answer.text !== small.answer.text
  ) {
    throw new Error(
      `The product answer: the cap changes what is recorded, never what the product answers, so the 40 MiB run must answer what a small run answers; the small run answered ${small.answer.status} ${JSON.stringify(small.answer.text)} and the 40 MiB run answered ${big.answer.status} ${JSON.stringify(big.answer.text)}.`,
    );
  }
}

/** T19's second Then, first part: one `moment_cap_reached` limit line is stored. */
export function assert_one_limit_line_is_stored(
  stored_lines: ReadonlyArray<Record<string, unknown>>,
): void {
  const limit_lines = stored_lines.filter(
    (line) => String(line.moment) === "moment_cap_reached",
  );
  if (limit_lines.length !== 1) {
    throw new Error(
      `The limit line: DL40 says a program that holds more than 32 MiB of unsent lines writes moment_cap_reached; exactly one limit line must be stored, and ${limit_lines.length} are (of ${stored_lines.length} stored lines).`,
    );
  }
}

/**
 * T19's second Then, second part: after the limit, only call endings are recorded, until a
 * delivery is accepted (`function_came_out`, or `outside_call_came_out` for an outside call).
 */
export function assert_only_call_endings_after_the_limit(
  stored_lines: ReadonlyArray<Record<string, unknown>>,
): void {
  const limit_line = stored_lines.find(
    (line) => String(line.moment) === "moment_cap_reached",
  );
  if (!limit_line) {
    throw new Error(
      `After the limit: no limit line is stored, so there is nothing to read after; DL40 says the line is written when the program holds more than 32 MiB of unsent lines.`,
    );
  }
  const limit_display_number = Number(limit_line.display_line_number ?? 0);
  const after_the_limit = stored_lines.filter(
    (line) => Number(line.display_line_number ?? 0) > limit_display_number,
  );
  const not_endings = after_the_limit.filter(
    (line) => !A_CALL_ENDING.has(String(line.moment)),
  );
  if (not_endings.length > 0) {
    throw new Error(
      `After the limit: DL40 says the program records only call endings once it holds more than 32 MiB of unsent lines; after the limit line at display number ${limit_display_number}, ${not_endings.length} stored line(s) are not call endings: ${not_endings
        .slice(0, 5)
        .map((line) => `${String(line.moment)} #${String(line.number)}`)
        .join(", ")}.`,
    );
  }
}

/**
 * T19's second Then, third part: every call's ending is recorded, even after the limit, and the
 * lines that are not endings are fewer than the calls: some were dropped.
 */
export function assert_every_call_ending_is_stored(
  stored_lines: ReadonlyArray<Record<string, unknown>>,
): void {
  const endings = stored_lines.filter((line) =>
    A_CALL_ENDING.has(String(line.moment)),
  ).length;
  if (endings !== CALLS_OF_THE_UNSENT_RUN) {
    throw new Error(
      `The call endings: DL40 records call endings even after the limit, and the run made ${CALLS_OF_THE_UNSENT_RUN} calls; ${endings} ending(s) are stored.`,
    );
  }
  const went_in = stored_lines.filter(
    (line) => String(line.moment) === "function_went_in",
  ).length;
  if (went_in >= CALLS_OF_THE_UNSENT_RUN) {
    throw new Error(
      `The call endings: after the limit only call endings are recorded, so fewer went-in lines than calls must be stored once more than 32 MiB is held; ${went_in} went-in line(s) of ${CALLS_OF_THE_UNSENT_RUN} calls are stored, so no line was dropped.`,
    );
  }
}

/* ---------- T20: temporary memory full ---------- */

export type OneFillOfTemporaryMemory = {
  refused: boolean;
  accepted_line_bytes: number;
  accepted_deliveries: number;
  /** The UTF-8 bytes of lines each temporary run accepted, by its ephemeral watch key. */
  accepted_line_bytes_by_bucket: Array<{ ephemeral_watch_key: string; bytes: number }>;
  refusal_status: number;
  refusal_words: string;
};

/** T20's Given: the log service's memory is really full, at the law's 64 MiB, before anything else. */
export function assert_the_temporary_memory_filled(fill: OneFillOfTemporaryMemory): void {
  if (!fill.refused) {
    throw new Error(
      `The memory filled: the log service accepted ${fill.accepted_deliveries} deliveries and never refused one, so its temporary memory was never full and nothing after it is proved; the settings table says it keeps at most 64 MiB.`,
    );
  }
  // One delivery is about a MiB: a refusal far below the law's 64 MiB is some other refusal.
  const LEAST_BYTES_BEFORE_A_REFUSAL =
    MOST_TEMPORARY_LINE_BYTES_KEPT - 2 * 1024 * 1024;
  if (fill.accepted_line_bytes < LEAST_BYTES_BEFORE_A_REFUSAL) {
    throw new Error(
      `The memory filled: the log service refused a delivery after only ${Math.floor(fill.accepted_line_bytes / (1024 * 1024))} MiB were accepted (${fill.accepted_line_bytes} bytes), but the settings table says it keeps at most 64 MiB of temporary lines; the refusal came from something other than memory being full (${fill.refusal_status}: ${fill.refusal_words}).`,
    );
  }
}

/**
 * The cross-bucket sum: WR11's "The log service keeps at most 64 MiB of temporary lines" is one
 * pool for the whole service, so a fill across several temporary runs must reach the cap as a
 * SUM: every bucket alone stays under 64 MiB, and together they cross it. A service that caps
 * each bucket separately, or that keeps a sticky full flag from one bucket, would pass a
 * one-bucket fill and fail this one.
 */
export function assert_the_memory_filled_across_two_buckets(
  fill: OneFillOfTemporaryMemory,
): void {
  assert_the_temporary_memory_filled(fill);
  const buckets_that_accepted_lines = fill.accepted_line_bytes_by_bucket.filter(
    (bucket) => bucket.bytes > 0,
  );
  if (buckets_that_accepted_lines.length < 2) {
    throw new Error(
      `The memory across two buckets: WR11's 64 MiB is one pool for the whole log service, but the fill accepted lines in ${buckets_that_accepted_lines.length} bucket(s) only (${JSON.stringify(fill.accepted_line_bytes_by_bucket)}), so a per-bucket cap would pass this row just as well.`,
    );
  }
  const over_one_bucket = buckets_that_accepted_lines.filter(
    (bucket) => bucket.bytes >= MOST_TEMPORARY_LINE_BYTES_KEPT,
  );
  if (over_one_bucket.length > 0) {
    throw new Error(
      `The memory across two buckets: the refusal must prove the cap over all buckets together, but one bucket alone holds ${over_one_bucket
        .map((bucket) => `${bucket.ephemeral_watch_key} ${bucket.bytes} bytes`)
        .join(", ")}: ${MOST_TEMPORARY_LINE_BYTES_KEPT} is the whole service's cap.`,
    );
  }
}

/**
 * T20's first Then: old runs stay. A temporary run stays until its tab is closed or the service
 * stops (WR11); full memory refuses new lines, it never takes an old run.
 */
export function assert_an_old_run_still_holds_its_lines(args: {
  old_run_name: string;
  the_text_of_its_line: string;
  lines_read_back: ReadonlyArray<Record<string, unknown>>;
}): void {
  if (args.lines_read_back.length === 0) {
    throw new Error(
      `The old buckets: when memory is full old runs stay (WR11: a temporary run stays until its tab is closed or the service stops), and the old run ${args.old_run_name} is gone: its read holds no line.`,
    );
  }
  const read_text = JSON.stringify(args.lines_read_back);
  if (!read_text.includes(args.the_text_of_its_line)) {
    throw new Error(
      `The old buckets: the old run ${args.old_run_name}'s lines must still be readable; ${JSON.stringify(args.the_text_of_its_line)} is not in what was read back: ${read_text.slice(0, 300)}.`,
    );
  }
}

export type OneDeliveryAttempt = { status: number; words: string };

/**
 * T20's second Then: the curl sent after memory is full has its new lines refused (WR11: "When
 * memory is full, new lines are refused"). A delivery accepted here is a line kept over the cap.
 */
export function assert_the_new_curl_lines_were_refused(
  attempts: ReadonlyArray<OneDeliveryAttempt>,
): void {
  if (attempts.length === 0) {
    throw new Error(
      "The curl's new lines: the curl made no delivery, so nothing is read about its lines.",
    );
  }
  const accepted = attempts.filter(
    (attempt) => attempt.status >= 200 && attempt.status < 300,
  );
  if (accepted.length > 0) {
    throw new Error(
      `The curl's new lines: WR11 says when memory is full, new lines are refused; the curl's delivery was accepted (${accepted
        .map((attempt) => attempt.status)
        .join(", ")}) although the log service had already refused a delivery because its temporary memory was full.`,
    );
  }
}

/**
 * T20's third Then: the page says memory is full, exactly as the screen law words it (§3.41 item
 * 41: "When temporary memory is full, new lines are refused and the page says memory is full").
 * The words are read from the page after the whiteboard's own poll answer was applied to it.
 */
export function assert_the_page_says_memory_is_full(the_pages_words: string): void {
  if (!the_pages_words.includes("memory is full")) {
    throw new Error(
      `The page words: when temporary memory is full, the page says memory is full (WR11, T20; screen §3.41); after the poll the page says ${JSON.stringify(the_pages_words)}, nothing of memory.`,
    );
  }
}

/* ---------- the mixed bucket: every byte held counts against the 64 MiB ---------- */

export type OneMixedBucketCheck = {
  /** UTF-8 bytes of the line rows sent to the bucket. */
  line_bytes: number;
  /** UTF-8 bytes of the value pieces sent to the bucket. */
  value_bytes: number;
  /** UTF-8 bytes of the code-record parts sent to the bucket. */
  code_record_bytes: number;
  /** UTF-8 bytes of the one delivery sent after all of them. */
  last_delivery_bytes: number;
  the_answer: { status: number; words: string };
};

/**
 * The mixed-bucket cap: WR11 keeps at most 64 MiB of temporary memory, and a temporary run's
 * memory is every byte its bucket holds - line rows, value pieces (DL15) and code-record parts
 * (DL38) alike, not only line rows. The numbers are the UTF-8 bytes of what the row itself sent.
 *
 * The last delivery is chosen to fit when only line rows are counted, and not to fit when value
 * pieces and code-record parts are counted too. If the service accepts it, it counted only lines.
 */
export function assert_the_cap_counts_every_held_byte(check: OneMixedBucketCheck): void {
  const counted_as_lines_only = check.line_bytes + check.last_delivery_bytes;
  const counted_as_everything_held =
    check.line_bytes + check.value_bytes + check.code_record_bytes + check.last_delivery_bytes;
  if (counted_as_everything_held <= MOST_TEMPORARY_LINE_BYTES_KEPT) {
    throw new Error(
      `The mixed-bucket cap: this check is blind as written - even counting every held byte (${counted_as_everything_held}) the last delivery fits under 64 MiB; the fill must leave less room.`,
    );
  }
  if (counted_as_lines_only > MOST_TEMPORARY_LINE_BYTES_KEPT) {
    throw new Error(
      `The mixed-bucket cap: this check is blind as written - the line rows alone (${counted_as_lines_only}) already fill 64 MiB, so the last delivery is refused whether values and code records count or not.`,
    );
  }
  if (check.the_answer.status >= 200 && check.the_answer.status < 300) {
    throw new Error(
      `The mixed-bucket cap: WR11 keeps at most 64 MiB of temporary memory, and a bucket holds line rows, value pieces and code-record parts alike (DL15, DL38). It held ${check.line_bytes} bytes of line rows, ${check.value_bytes} of value pieces and ${check.code_record_bytes} of code-record parts, and the next delivery was ${check.last_delivery_bytes}: ${counted_as_everything_held} bytes held with everything counted (over ${MOST_TEMPORARY_LINE_BYTES_KEPT}), but ${counted_as_lines_only} with only line rows. The service accepted the delivery (${check.the_answer.status}), so it counts only line rows.`,
    );
  }
  if (check.the_answer.status !== 507) {
    throw new Error(
      `The mixed-bucket cap: the delivery was refused, but not for memory (${check.the_answer.status}: ${check.the_answer.words}); a refusal of another kind proves nothing about the cap.`,
    );
  }
}

/* ---------- the places of a build are held bytes too ---------- */

export type OnePlacesCountCheck = {
  /** UTF-8 bytes of the line rows sent. */
  line_bytes: number;
  /** UTF-8 bytes of the value pieces sent. */
  value_bytes: number;
  /** UTF-8 bytes of the code record's file text: a text is held as the text, not as its JSON. */
  code_record_text_bytes: number;
  /** UTF-8 bytes of the place rows sent, as their JSON text. */
  place_bytes: number;
  bytes_the_bucket_kept: number;
  the_places_sent: ReadonlyArray<DevLogPlaceRow>;
  places_read_back: ReadonlyArray<DevLogPlaceRow>;
};

/**
 * Every place a bucket is sent is kept (readable back) and counted: WR11 keeps at most 64 MiB
 * of temporary memory, and what a bucket holds is every byte of it - its place rows beside its
 * line rows, its value pieces and its code record, each as UTF-8 bytes (DL15). The numbers are
 * the UTF-8 bytes of what the row itself sent, never of what the service prints.
 */
export function assert_the_bucket_counts_places(check: OnePlacesCountCheck): void {
  const missing = check.the_places_sent.filter(
    (sent) =>
      !check.places_read_back.some(
        (read) =>
          read.place_number === sent.place_number &&
          read.file === sent.file &&
          read.source_text_of_the_test === sent.source_text_of_the_test,
      ),
  );
  if (missing.length > 0) {
    throw new Error(
      `The places counted: a temporary run's places live and die with its bucket (WR11), so every place a delivery carries must be readable back from it; ${missing.length} of ${check.the_places_sent.length} are not (place number(s) ${missing.map((place) => place.place_number).join(", ")}).`,
    );
  }
  const every_byte_sent =
    check.line_bytes +
    check.value_bytes +
    check.code_record_text_bytes +
    check.place_bytes;
  if (check.bytes_the_bucket_kept !== every_byte_sent) {
    throw new Error(
      `The places counted: WR11 keeps at most 64 MiB of temporary lines, so every byte a bucket holds counts against it - its line rows, its value pieces, its code record and its place rows alike, in UTF-8 bytes (DL15). The delivery was ${check.line_bytes} bytes of line rows, ${check.value_bytes} of value pieces, ${check.code_record_text_bytes} of code-record text and ${check.place_bytes} of place rows (${every_byte_sent} with every byte counted); the bucket counts ${check.bytes_the_bucket_kept}, so ${every_byte_sent - check.bytes_the_bucket_kept} byte(s) of what it holds are not counted.`,
    );
  }
}

export type OnePlacesCapCheck = {
  bytes_held_before: number;
  room_left: number;
  line_bytes_of_the_last_delivery: number;
  place_bytes_of_the_last_delivery: number;
  the_answer: { status: number; words: string };
};

/**
 * The places count against the 64 MiB cap as the delivery arrives, not only once stored: the
 * last delivery fits when only its lines are counted and does not fit when its places are
 * counted too, so an accepted answer means the incoming places were not counted. If the
 * delivery is refused, the refusal must be for memory (507), or it proves nothing.
 */
export function assert_the_places_cap(check: OnePlacesCapCheck): void {
  const counted_as_lines_only = check.line_bytes_of_the_last_delivery;
  const counted_with_places =
    check.line_bytes_of_the_last_delivery + check.place_bytes_of_the_last_delivery;
  if (counted_with_places <= check.room_left) {
    throw new Error(
      `The places cap: this check is blind as written - even counting the places (${counted_with_places}) the last delivery fits in the ${check.room_left} bytes left; the fill must leave less room.`,
    );
  }
  if (counted_as_lines_only > check.room_left) {
    throw new Error(
      `The places cap: this check is blind as written - the last delivery's lines alone (${counted_as_lines_only}) already exceed the ${check.room_left} bytes left, so it is refused whether places count or not.`,
    );
  }
  if (check.the_answer.status >= 200 && check.the_answer.status < 300) {
    throw new Error(
      `The places cap: WR11 keeps at most 64 MiB of temporary lines, and a delivery's places are bytes it asks the service to hold. ${check.bytes_held_before} bytes were held, so ${check.room_left} were left; the next delivery is ${counted_as_lines_only} bytes of lines and ${check.place_bytes_of_the_last_delivery} of places, so it fits with ${counted_as_lines_only} counted but not with ${counted_with_places}. The service accepted it (${check.the_answer.status}), so the incoming places are not counted against the cap.`,
    );
  }
  if (check.the_answer.status !== 507) {
    throw new Error(
      `The places cap: the delivery was refused, but not for memory (${check.the_answer.status}: ${check.the_answer.words}); a refusal of another kind proves nothing about the cap.`,
    );
  }
}

/* ---------- a repeated code-record piece is not counted twice ---------- */

/**
 * While a multi-piece text is still arriving, a piece that arrives again with the same text is
 * held once: the bucket counts what it holds, never what arrived.
 */
export function assert_the_repeated_piece_while_it_arrives(check: {
  bytes_before_the_repeat: number;
  bytes_after_the_repeat: number;
  piece_bytes: number;
}): void {
  if (check.bytes_after_the_repeat !== check.bytes_before_the_repeat) {
    throw new Error(
      `The repeated piece while it arrives: a text in pieces is staged piece by piece, and a piece that arrives again with the same text is held once - the bucket counts what it holds, not what arrived. The first ${check.piece_bytes}-byte piece was counted (${check.bytes_before_the_repeat}); after the same piece arrived again the bucket counts ${check.bytes_after_the_repeat}: the repeated piece's bytes are counted twice.`,
    );
  }
}

export type OneRepeatedHeldPieceCheck = {
  bytes_when_the_text_was_complete: number;
  bytes_after_the_repeat: number;
  text_bytes: number;
  whether_the_bucket_still_keeps_the_text: boolean;
};

/**
 * A piece repeated after its text is already held whole changes nothing the bucket holds: DL38
 * stores the code as it was once per build, so the count stays the whole text's bytes and the
 * text stays readable whole.
 */
export function assert_the_repeated_piece_is_not_counted_twice(
  check: OneRepeatedHeldPieceCheck,
): void {
  if (!check.whether_the_bucket_still_keeps_the_text) {
    throw new Error(
      `The repeated piece after it is held: when every piece of a code-record text is there it is held whole and readable (DL38: the code as it was is stored once per build); after a delivery repeated one of its pieces the bucket no longer keeps it.`,
    );
  }
  if (check.bytes_when_the_text_was_complete !== check.text_bytes) {
    throw new Error(
      `The repeated piece after it is held: the bucket's count must be the bytes of the text it holds, ${check.text_bytes} for this text; when the text was complete it counted ${check.bytes_when_the_text_was_complete}.`,
    );
  }
  if (check.bytes_after_the_repeat !== check.bytes_when_the_text_was_complete) {
    throw new Error(
      `The repeated piece after it is held: a multi-piece code-record text is held once when every piece is there, so a delivery that repeats a piece already held adds nothing to what is held. The bucket counted ${check.bytes_when_the_text_was_complete} bytes for the whole text; after one piece was sent again it counts ${check.bytes_after_the_repeat}: the repeated piece's bytes stay counted.`,
    );
  }
}

/* ---------- the bytes are UTF-8, on both sides ---------- */

export type OneUtf8CountCheck = {
  the_line: DevLogLineRow;
  bytes_the_bucket_kept: number;
};

/**
 * The kept-bytes count of a bucket holding one non-ASCII line must be that line's UTF-8 bytes
 * (DL15 counts UTF-8; WR11's cap counts the bytes held), never its UTF-16 code units, which
 * `JSON.stringify(...).length` gives and which under-count every `é` by half.
 */
export function assert_the_bucket_counts_utf8_bytes(check: OneUtf8CountCheck): void {
  const json = JSON.stringify(check.the_line);
  const utf8 = utf8_bytes_of_text(json);
  const utf16 = json.length;
  if (check.bytes_the_bucket_kept !== utf8) {
    throw new Error(
      `The UTF-8 bytes: the log service's cap counts the bytes it holds, and the bytes of a line are its JSON text in UTF-8 (DL15 counts UTF-8 bytes, never code units). The line is ${utf8} UTF-8 bytes and ${utf16} UTF-16 code units (what JSON.stringify(...).length gives), and the bucket counts ${check.bytes_the_bucket_kept}: non-ASCII text is under-counted.`,
    );
  }
}

export type OneUtf8CapCheck = {
  /** UTF-8 bytes accepted before the non-ASCII line, all ASCII lines. */
  bytes_held_before: number;
  /** How many bytes were still free: 64 MiB minus what was held. */
  room_left: number;
  the_non_ascii_line: DevLogLineRow;
  the_answer: { status: number; words: string };
};

/**
 * The cap trips on UTF-8 bytes: the non-ASCII line is under the room left when counted as UTF-16
 * code units, and over it when counted as UTF-8 bytes. It must be refused. If it is accepted,
 * the service counted code units; if it does not even fit as UTF-16, the check proves nothing.
 */
export function assert_the_cap_trips_on_utf8_bytes(check: OneUtf8CapCheck): void {
  const json = JSON.stringify(check.the_non_ascii_line);
  const utf16 = json.length;
  const utf8 = utf8_bytes_of_text(json);
  if (utf16 >= check.room_left) {
    throw new Error(
      `The UTF-8 cap: this check is blind as written - the line is ${utf16} UTF-16 code units and only ${check.room_left} bytes are left, so it is refused even counted as UTF-16 and proves nothing about UTF-8.`,
    );
  }
  if (utf8 <= check.room_left) {
    throw new Error(
      `The UTF-8 cap: this check is blind as written - the line is ${utf8} UTF-8 bytes and ${check.room_left} are left, so it fits even counted as UTF-8.`,
    );
  }
  if (check.the_answer.status >= 200 && check.the_answer.status < 300) {
    throw new Error(
      `The UTF-8 cap: WR11 keeps at most 64 MiB of temporary memory, counted in the bytes held. ${check.bytes_held_before} UTF-8 bytes were held (all ASCII), so ${check.room_left} were left. The next line is ${utf16} UTF-16 code units but ${utf8} UTF-8 bytes (é is one code unit, two bytes). The service accepted it (${check.the_answer.status}), so it counted UTF-16 code units instead of UTF-8 bytes.`,
    );
  }
  if (check.the_answer.status !== 507) {
    throw new Error(
      `The UTF-8 cap: the line was refused, but not for memory (${check.the_answer.status}: ${check.the_answer.words}); a refusal of another kind proves nothing about the cap.`,
    );
  }
}

/* ---------- the cap lifts after an accepted delivery ---------- */

export type OneCapLiftCheck = {
  whether_the_send_was_accepted: boolean;
  /** The given marker of the one ordinary call made after the accepted delivery. */
  the_marker: string;
  stored_lines: ReadonlyArray<Record<string, unknown>>;
};

/**
 * DL40: "it records only call endings until a delivery is accepted". The run reached its cap,
 * one delivery was accepted, and then one more ordinary call was made: its went-in line must be
 * stored again, after the limit line.
 */
export function assert_the_cap_was_lifted_after_an_accepted_delivery(
  check: OneCapLiftCheck,
): void {
  if (!check.whether_the_send_was_accepted) {
    throw new Error(
      `The cap lift: the send after the cap must be accepted for the cap to lift (DL40), and it was not; nothing about the lift can be read.`,
    );
  }
  const limit_line = check.stored_lines.find(
    (line) => String(line.moment) === "moment_cap_reached",
  );
  if (!limit_line) {
    throw new Error(
      `The cap lift: no limit line is stored, so the program never reached its 32 MiB cap before the send, and the lift is not proved (DL40 writes moment_cap_reached when it does).`,
    );
  }
  const marker_line = check.stored_lines.find((line) =>
    JSON.stringify(line).includes(check.the_marker),
  );
  if (!marker_line) {
    throw new Error(
      `The cap lift: DL40 records only call endings until a delivery is accepted. The send after the cap was accepted, and then one more ordinary call was made, whose given holds ${JSON.stringify(check.the_marker)}; its went-in line is not stored (${check.stored_lines.length} lines are), so the cap was never lifted.`,
    );
  }
  if (
    Number(marker_line.display_line_number ?? 0) <=
    Number(limit_line.display_line_number ?? 0)
  ) {
    throw new Error(
      `The cap lift: the line made after the accepted delivery must be stored after the limit line; it is at display number ${String(marker_line.display_line_number)}, the limit line at ${String(limit_line.display_line_number)}.`,
    );
  }
}

export type OneGivenUpLiftCheck = {
  whether_the_given_up_send_was_accepted: boolean;
  refused_attempts: number;
  whether_the_accepted_send_was_accepted: boolean;
  the_marker_after_the_given_up: string;
  the_marker_after_acceptance: string;
  stored_lines: ReadonlyArray<Record<string, unknown>>;
};

/**
 * DL40 (:280): "it records only call endings until a delivery is accepted". Two halves:
 * an accepted delivery lifts the cap, so an ordinary line after it is recorded; a delivery
 * given up after its second failure is dropped, not accepted (DL39, :279), even though its lines
 * leave the buffer and free their bytes, so an ordinary line after it is not recorded.
 *
 * The accepted half is read first: it must hold before the given-up half can mean anything.
 */
export function assert_the_cap_lift_is_decided_by_acceptance(
  check: OneGivenUpLiftCheck,
): void {
  const marker_after_acceptance = check.stored_lines.find((line) =>
    JSON.stringify(line).includes(check.the_marker_after_acceptance),
  );
  if (!check.whether_the_accepted_send_was_accepted) {
    throw new Error(
      `The cap lift after a given-up delivery: the send made after the given-up one must be accepted for the lift to be read (DL40), and it was not; nothing about the lift can be read.`,
    );
  }
  if (!marker_after_acceptance) {
    throw new Error(
      `The cap lift after a given-up delivery: after an ACCEPTED delivery the ordinary line must be recorded again (DL40), and the line whose given holds ${JSON.stringify(check.the_marker_after_acceptance)} is not stored (${check.stored_lines.length} lines are).`,
    );
  }
  if (check.whether_the_given_up_send_was_accepted || check.refused_attempts === 0) {
    throw new Error(
      `The cap lift after a given-up delivery: this check needs a delivery that was really given up; it was accepted (${check.whether_the_given_up_send_was_accepted}) after ${check.refused_attempts} refused attempt(s), so nothing about the lift can be read.`,
    );
  }
  const marker_after_the_given_up = check.stored_lines.find((line) =>
    JSON.stringify(line).includes(check.the_marker_after_the_given_up),
  );
  if (marker_after_the_given_up) {
    throw new Error(
      `The cap lift after a given-up delivery: DL40 (:280) says "it records only call endings until a delivery is accepted". One delivery was given up (${check.refused_attempts} attempts refused), and DL39 (:279) gives a line that could not be delivered as dropped, never accepted; then one ordinary call was made, whose given holds ${JSON.stringify(check.the_marker_after_the_given_up)}. Its went-in line is stored (display number ${String(marker_after_the_given_up.display_line_number ?? "")}), so ordinary lines were recorded again although no delivery was accepted.`,
    );
  }
}

/* ---------- the trigger words and the part text are held bytes too ---------- */

export type OneTriggerWordsAndPartCheck = {
  /** UTF-8 bytes of the line rows sent. */
  line_bytes: number;
  trigger_words_sent: string;
  part_sent: string;
  trigger_words_read_back: string;
  part_read_back: string;
  bytes_the_bucket_kept: number;
};

/**
 * A bucket keeps the trigger words and the part text of its run beside its lines (they are read
 * back from it), so WR11's "at most 64 MiB of temporary lines" counts them too, in UTF-8 bytes
 * (DL15). The numbers are the UTF-8 bytes of what the row itself sent, never of what the
 * service prints.
 */
export function assert_the_trigger_words_and_the_part_are_counted(
  check: OneTriggerWordsAndPartCheck,
): void {
  if (
    check.trigger_words_read_back !== check.trigger_words_sent ||
    check.part_read_back !== check.part_sent
  ) {
    throw new Error(
      `The trigger words: the bucket must keep the trigger words and the part text of its run; it was sent ${JSON.stringify(check.trigger_words_sent)} and ${JSON.stringify(check.part_sent)}, and it reads back ${JSON.stringify(check.trigger_words_read_back)} and ${JSON.stringify(check.part_read_back)}.`,
    );
  }
  const words_bytes =
    utf8_bytes_of_json(check.trigger_words_sent) + utf8_bytes_of_json(check.part_sent);
  const every_byte_the_bucket_holds = check.line_bytes + words_bytes;
  if (check.bytes_the_bucket_kept !== every_byte_the_bucket_holds) {
    throw new Error(
      `The trigger words: WR11 keeps at most 64 MiB of temporary memory, so every byte a bucket holds counts against it - its line rows, and the trigger words and part text kept with them, each as UTF-8 bytes (DL15). The delivery was ${check.line_bytes} bytes of line rows plus ${words_bytes} bytes of trigger words and part text (${JSON.stringify(check.trigger_words_sent)} and ${JSON.stringify(check.part_sent)}); the bucket counts ${check.bytes_the_bucket_kept}: ${every_byte_the_bucket_holds - check.bytes_the_bucket_kept} byte(s) of what it holds are not counted.`,
    );
  }
}

/* ---------- a retry that adds nothing is not a new line ---------- */

export type OneRetryThatAddsNothingCheck = {
  bytes_before_the_retry: number;
  bytes_after_the_retry: number;
  the_answer: { status: number; words: string };
};

/**
 * WR11: the log service keeps at most 64 MiB of temporary memory, and "when memory is full, new
 * lines are refused". A delivery whose every row the bucket already holds is no new line: it
 * asks for no byte more, so it must be accepted and the bucket's count must not move. A count
 * that adds the whole delivery again refuses it as if memory were fuller than it is.
 */
export function assert_the_retry_that_adds_nothing_is_accepted(
  check: OneRetryThatAddsNothingCheck,
): void {
  if (check.the_answer.status < 200 || check.the_answer.status >= 300) {
    throw new Error(
      `The retry that adds nothing: WR11 keeps at most 64 MiB of temporary memory and refuses new lines when it is full; a delivery whose every row the bucket already holds adds no byte, so it is not a new line and must be accepted. The bucket kept ${check.bytes_before_the_retry} bytes when the same delivery was sent again, and the service refused it (${check.the_answer.status}: ${check.the_answer.words}) as if the whole delivery were new.`,
    );
  }
  if (check.bytes_after_the_retry !== check.bytes_before_the_retry) {
    throw new Error(
      `The retry that adds nothing: a delivery whose every row the bucket already holds adds no byte to what it keeps; the bucket kept ${check.bytes_before_the_retry} bytes before the retry and ${check.bytes_after_the_retry} after it.`,
    );
  }
}

export type OneRealAdditionCheck = {
  room_left_before: number;
  bytes_of_the_new_delivery: number;
  the_answer: { status: number; words: string };
};

/**
 * The other direction: a delivery of rows the bucket does not hold really adds bytes, and when
 * they do not fit under WR11's 64 MiB it is still refused for memory (507). Accepting it would
 * mean the cap was switched off instead of made honest.
 */
export function assert_a_delivery_that_really_adds_bytes_is_refused(
  check: OneRealAdditionCheck,
): void {
  if (check.bytes_of_the_new_delivery <= check.room_left_before) {
    throw new Error(
      `The retry that adds nothing: this check is blind as written - the new delivery is ${check.bytes_of_the_new_delivery} bytes and ${check.room_left_before} were left before it, so it fits whether the cap counts honestly or not.`,
    );
  }
  if (check.the_answer.status >= 200 && check.the_answer.status < 300) {
    throw new Error(
      `The retry that adds nothing: WR11 keeps at most 64 MiB of temporary memory and refuses new lines when it is full. ${check.room_left_before} bytes were left, and a delivery of ${check.bytes_of_the_new_delivery} new bytes was accepted (${check.the_answer.status}), so the cap no longer refuses lines that really add bytes.`,
    );
  }
  if (check.the_answer.status !== 507) {
    throw new Error(
      `The retry that adds nothing: the new delivery was refused, but not for memory (${check.the_answer.status}: ${check.the_answer.words}); a refusal of another kind proves nothing about the cap.`,
    );
  }
}

/* ---------- joints and broken versions, for the gate's broken-version runner ---------- */

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/** T19's checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_unsent_lines_row_in_order = [
  "The no-wait run:",
  "The product answer:",
  "The limit line:",
  "After the limit:",
  "The call endings:",
  "The held bytes:",
  "The cap lift:",
  "The cap lift after a given-up delivery:",
];

/**
 * T19's broken versions (:1416), each of the row's own checks:
 * - "The program runs out of memory": the cap is switched off, so every line is held. The
 *   buffer's cap is made endless: the setting is not read, and neither the judge nor the
 *   crossing line can reach the limit, so no `moment_cap_reached` line is written and every
 *   line is kept.
 * - "the cap is never lifted": the bytes that left are never taken off the buffer's count, so
 *   after the accepted delivery it still holds more than its cap and records only call endings.
 * - "the cap lifts on any delivery": the lift no longer asks whether a delivery was accepted, so
 *   a given-up delivery frees the bytes and the cap is cleared as if it had been accepted.
 */
export const broken_versions_of_the_unsent_lines_row: BrokenVersionOfThisRow[] = [
  {
    name: "the program holds every line (the cap is switched off)",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts",
      text: "most_from_the_settings ?? most_unsent_bytes_one_program_holds()",
      by: "Number.POSITIVE_INFINITY",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The limit line:",
  },
  {
    name: "the cap is never lifted (the bytes that left stay counted)",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts",
      text: "  buffer.bytes_held = Math.max(0, buffer.bytes_held - bytes_leaving);",
      by: "  buffer.bytes_held = Math.max(0, buffer.bytes_held);",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The cap lift:",
  },
  {
    name: "the cap lifts on any delivery, given up or accepted",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts",
      text: "    pushed.lines_that_were_accepted.length > 0 ||\n    (pushed.deliveries_tried > 0 && pushed.accepted_every_delivery)",
      by: "    pushed.deliveries_tried > 0",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The cap lift after a given-up delivery:",
  },
];

/** T20's checks in order. */
export const joints_of_the_temporary_memory_row_in_order = [
  "The memory filled:",
  "The old buckets:",
  "The curl's new lines:",
  "The page words:",
  "The trigger words:",
  "The memory across two buckets:",
  "The mixed-bucket cap:",
  "The UTF-8 bytes:",
  "The UTF-8 cap:",
  "The repeated piece while it arrives:",
  "The repeated piece after it is held:",
  "The places counted:",
  "The places cap:",
  "The retry that adds nothing:",
];

/**
 * T20's broken versions (:1417), each of the row's own checks:
 * - "An old run disappears": the service evicts an old bucket when another one arrives, to make
 *   room. The old run's key was listed first, so the bucket of the newest run pushes it out.
 * - "the code record is not held": the bucket's code record drops every file text it is sent,
 *   so a bucket given lines, values and a code record holds less than it was sent.
 * - "a repeated piece is staged again": the staging forgets the piece it already holds, so a
 *   piece that arrives twice is counted twice.
 * - "the places are skipped": a delivery's place rows are neither kept nor counted, so a
 *   bucket holds less than it was sent and reads back no place.
 * - "the words are kept but not counted": the trigger words are still kept in the bucket, but
 *   their bytes never reach its count, so the cap misses what it holds.
 * - "the retry's held lines are counted again": the line count adds every line of the delivery,
 *   not only the ones the bucket does not hold yet, so a retry that adds nothing seems to add
 *   its whole delivery.
 */
export const broken_versions_of_the_temporary_memory_row: BrokenVersionOfThisRow[] = [
  {
    name: "an old run disappears (the service evicts an old bucket when another one arrives)",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "  let bucket = buckets.get(ephemeral_watch_key);\n  if (!bucket) {",
      by: "  let bucket = buckets.get(ephemeral_watch_key);\n  for (const key_of_an_old_bucket of buckets.keys()) {\n    if (key_of_an_old_bucket !== ephemeral_watch_key) {\n      buckets.delete(key_of_an_old_bucket);\n      break;\n    }\n  }\n  if (!bucket) {",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The old buckets:",
  },
  {
    name: "the code record is not held (its bytes never reach the bucket)",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "      record.file_texts.set(part.file, whole);",
      by: "      void whole;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The mixed-bucket cap:",
  },
  {
    name: "a repeated piece is staged again and its bytes stay counted",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "    const text_held_before = staged.text_by_piece.get(piece);",
      by: "    const text_held_before = undefined as string | undefined;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The repeated piece while it arrives:",
  },
  {
    name: "the places are skipped (neither kept nor counted)",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "    bucket.places.set(place.place_number, place);",
      by: "    void place;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The places counted:",
  },
  {
    name: "the words are kept but not counted (the trigger words' bytes never reach the count)",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "    bucket.bytes_kept += utf8_bytes_of_json(trigger_words);",
      by: "    void trigger_words;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The trigger words:",
  },
  {
    name: "the retry's held lines are counted again (the whole delivery, not what is added)",
    broken_version: {
      file: "dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts",
      text: "  for (const line of lines) {",
      by: "  for (const line of incoming_lines) {",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The retry that adds nothing:",
  },
];
