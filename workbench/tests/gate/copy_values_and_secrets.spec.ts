import { describe, it } from "vitest";

import {
  assert_both_profiles_hold_the_same_secret_name_list,
  assert_the_request_body_was_not_read,
  assert_the_three_ways_of_hiding,
  copy_a_long_text_and_read_its_pieces,
  copy_a_request_without_reading_its_body,
  copy_three_names_in_a_scope,
  run_a_copy_in_a_secret_scope,
  split_a_batch_filled_to_the_budget,
  split_a_batch_with_a_control_character_text,
  split_a_batch_with_a_huge_number_list,
  split_a_batch_with_one_huge_line,
  split_a_batch_with_one_piece_too_large_beside_a_line,
  split_a_long_value_into_deliveries,
  THE_PROGRAM_SECRET_IN_THE_ENV,
} from "./copy_values_and_secrets";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";
import { hide_secrets_while_copying, switch_the_hiding_fault_for_one_gate_row } from "../../dev_log_machinery/dev_log_runtime/hide_secrets_while_copying";
import { copy_a_value_for_a_line } from "../../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import { cut_a_value_text_into_pieces_that_fit } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";

/** The failure of this row's hiding: T4's broken version must let this error escape, not any error. */
class TheHidingFailureOfThisRow extends Error {}

describe("copying values and hiding secrets", () => {
  it("T3: hides by field name, by key shape, and by the program's own secret value", () => {
    const seen = run_a_copy_in_a_secret_scope(() => ({
      by_field_name: copy_a_value_for_a_line("the-made-up-key", "payment_key"),
      by_key_shape_in_a_sentence: copy_a_value_for_a_line("my key is sk_live_1234567890", "words"),
      by_the_programs_own_value_in_a_link: copy_a_value_for_a_line(
        `https://example.test/callback?k=${THE_PROGRAM_SECRET_IN_THE_ENV}`,
        "link",
      ),
    }));
    assert_the_three_ways_of_hiding(seen);
    // The broken version: hiding by field name switched off.
    let theBrokenVersionFailed = false;
    try {
      const broken = run_a_copy_in_a_secret_scope(
        () => ({ by_field_name: copy_a_value_for_a_line("the-made-up-key", "payment_key") }),
        { hide_field_names: false },
      );
      if (!broken.by_field_name.includes("[hidden")) {
        throw new Error("The broken copy stored the payment key.");
      }
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "The broken copy stored the payment key.",
      ]);
      theBrokenVersionFailed = true;
    }
    if (!theBrokenVersionFailed) {
      throw new Error("The broken version passed, so the check proves nothing.");
    }
  });

  it("T11: a 3 MB text is kept as pieces and reads back byte for byte", () => {
    const result = copy_a_long_text_and_read_its_pieces();
    if (!result.mark.includes("$stored_value")) {
      throw new Error(`The long text must be a stored value mark; got ${result.mark.slice(0, 40)}.`);
    }
    if (result.pieces.length < 6) {
      throw new Error(`Three megabytes must take 6 pieces or more; got ${result.pieces.length}.`);
    }
    if (result.joined !== result.text) {
      throw new Error("The pieces joined must be the text again, byte for byte.");
    }
    // The broken version: the product's own cut at a fixed byte count, inside a character.
    // The expected failure is the decoder's own refusal of the bytes at the cut, so the proof
    // requires exactly that error (its name and message), never any error.
    const theBytesAtTheCut = new TextEncoder()
      .encode(result.text)
      .subarray(0, MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE);
    let theDecodersOwnError: unknown;
    try {
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(theBytesAtTheCut);
    } catch (error) {
      theDecodersOwnError = error;
    }
    let theBrokenCutsError: unknown;
    try {
      cut_a_value_text_into_pieces_that_fit(result.text, {
        whether_to_cut_inside_a_character: true,
      });
    } catch (error) {
      theBrokenCutsError = error;
    }
    if (
      !(theDecodersOwnError instanceof TypeError) ||
      !(theBrokenCutsError instanceof TypeError) ||
      theBrokenCutsError.message !== theDecodersOwnError.message
    ) {
      throw new Error(
        `A cut inside a character must fail with the decoder's own error (${String(theDecodersOwnError instanceof Error ? theDecodersOwnError.message : theDecodersOwnError)}); got ${theBrokenCutsError instanceof Error ? `${theBrokenCutsError.name}: ${theBrokenCutsError.message}` : String(theBrokenCutsError)}.`,
      );
    }
    // The same value through the delivery split: no delivery over 2 MiB, and it arrives whole.
    const deliveries = split_a_long_value_into_deliveries(result.pieces, result.text);
    const over = deliveries.sizes.filter((size) => size > 2_097_152);
    if (over.length > 0) {
      throw new Error(`No delivery may be over 2 MiB; got ${over.join(", ")}.`);
    }
    if (deliveries.joined !== deliveries.text) {
      throw new Error("The value must arrive whole after several deliveries.");
    }
    if (deliveries.sizes.length < 2) {
      throw new Error("A 3 MB value must take several deliveries.");
    }
    // One line whose own inline data is over 2 MiB: it is cut as the law cuts values, so no
    // delivery is over the budget even for the first item, and its text reads back whole.
    const huge = split_a_batch_with_one_huge_line();
    const overBudget = huge.sizes.filter((size) => size > 2_097_152);
    if (overBudget.length > 0) {
      throw new Error(`No delivery may be over 2 MiB, the first one included; got ${overBudget.join(", ")}.`);
    }
    if (!/^\{"\$stored_value":\d+\}$/.test(huge.field_text)) {
      throw new Error(`The huge inline text must become a stored value mark; got ${huge.field_text.slice(0, 60)}.`);
    }
    if (huge.joined !== huge.text) {
      throw new Error("The huge line's pieces must join to its text again, byte for byte.");
    }
    // The broken version: the same batch split without the cut. It must make an oversized
    // delivery, or the check proves nothing.
    const broken = split_a_batch_with_one_huge_line({ whether_to_cut: false });
    if (!broken.sizes.some((size) => size > 2_097_152)) {
      throw new Error("The broken split (no cut) must make a delivery over 2 MiB, or the flip proves nothing.");
    }
    // A text whose characters grow as JSON (NUL is six bytes as JSON): one 512 KiB piece of it
    // would be over 2 MiB as JSON, so it is cut smaller, and every delivery stays within the
    // budget while the text reads back byte for byte.
    const controlCharacters = split_a_batch_with_a_control_character_text();
    const overForControlCharacters = controlCharacters.sizes.filter((size) => size > 2_097_152);
    if (overForControlCharacters.length > 0) {
      throw new Error(`No delivery may be over 2 MiB for a text of control characters; got ${overForControlCharacters.join(", ")}.`);
    }
    if (controlCharacters.pieces_joined !== controlCharacters.text || controlCharacters.pieces.length < 2) {
      throw new Error("The control-character text must arrive whole in more than one piece.");
    }
    // The broken version: the old cut, one full 512 KiB piece per delivery, is over the budget.
    const brokenForControlCharacters = split_a_batch_with_a_control_character_text({ whether_to_cut_by_text_bytes_only: true });
    if (!brokenForControlCharacters.sizes.some((size) => size > 2_097_152)) {
      throw new Error("The broken cut must make a delivery over 2 MiB, or the flip proves nothing.");
    }
    // A delivery filled to the budget still leaves room for the tail fields (`last`,
    // `dropped_before`), which are added to the final delivery after packing.
    const fullDelivery = split_a_batch_filled_to_the_budget();
    const overWithTheTail = fullDelivery.sizes_with_the_tail.filter((size) => size > 2_097_152);
    if (overWithTheTail.length > 0) {
      throw new Error(`The tail fields must leave the delivery within 2 MiB; got ${overWithTheTail.join(", ")}. Sizes: ${fullDelivery.sizes_with_the_tail.join(", ")}.`);
    }
    // The broken version: the same packing that ignores the tail is over the budget.
    const brokenForTheTail = split_a_batch_filled_to_the_budget({ whether_to_reserve_room_for_the_tail: false });
    if (!brokenForTheTail.sizes_with_the_tail.some((size) => size > 2_097_152)) {
      throw new Error(`The packing that ignores the tail must make a delivery over 2 MiB, or the flip proves nothing. Sizes: ${brokenForTheTail.sizes_with_the_tail.join(", ")}.`);
    }
  });

  it("a line whose non-text data is huge is cut so every delivery is at most 2 MiB and the line reads back whole", () => {
    const result = split_a_batch_with_a_huge_number_list();
    const over = result.sizes.filter((size) => size > 2_097_152);
    if (over.length > 0) {
      throw new Error(`No delivery may be over 2 MiB, the first one included; got ${over.join(", ")}. Sizes: ${result.sizes.join(", ")}.`);
    }
    // Every delivery's line is stored once by (program, number), so the line is in its first delivery.
    const firstLine = result.lines[0];
    if (!firstLine || firstLine.number !== 1) {
      throw new Error(`The huge line must still be sent; got ${JSON.stringify(result.lines.map((line) => line.number))}.`);
    }
    if (typeof firstLine.data.given !== "string" || !/^\{"\$stored_value":\d+\}$/.test(firstLine.data.given)) {
      throw new Error(`The huge list must leave the line as a stored value mark; got ${String(firstLine.data.given).slice(0, 120)}.`);
    }
    // The broken version: the same batch split without the cut makes an oversized delivery.
    const broken = split_a_batch_with_a_huge_number_list({ whether_to_cut: false });
    if (!broken.sizes.some((size) => size > 2_097_152)) {
      throw new Error("The broken split (no cut) must make a delivery over 2 MiB, or the flip proves nothing.");
    }
  });

  it("a value piece with no room beside a line goes in its own delivery sized with its pieces, never over 2 MiB", () => {
    const result = split_a_batch_with_one_piece_too_large_beside_a_line();
    const over = result.sizes.filter((size) => size > 2_097_152);
    if (over.length > 0) {
      throw new Error(`No delivery may be over 2 MiB, a value piece included; got ${over.join(", ")}. Sizes: ${result.sizes.join(", ")}.`);
    }
    // The line is sent, and the piece travels in a delivery with no line on top of it.
    const lines_sent = result.deliveries.flatMap((delivery) => delivery.lines);
    if (lines_sent.join(",") !== "1") {
      throw new Error(`The line must be sent once; got ${lines_sent.join(", ")}.`);
    }
    const piece_delivery = result.deliveries.find((delivery) => delivery.values.includes(1));
    if (!piece_delivery || piece_delivery.lines.length > 0) {
      throw new Error(`The piece with no room beside a line must go into a delivery with no line on top of it; got ${JSON.stringify(piece_delivery)}.`);
    }
    // The broken version: the product with the size check off pushes the piece beside what the
    // delivery already holds, over the budget.
    const broken = split_a_batch_with_one_piece_too_large_beside_a_line({ whether_to_size_with_the_piece: false });
    if (!broken.sizes.some((size) => size > 2_097_152)) {
      throw new Error(`The broken packing must make a delivery over 2 MiB, or the flip proves nothing. Sizes: ${broken.sizes.join(", ")}.`);
    }
  });

  it("T4: when hiding fails, the whole value is hidden", () => {
    // A value whose reading as text fails with this row's own error, so the escaped failure
    // can be told apart from any other error.
    const a_value_whose_hiding_fails = {
      includes: (): boolean => {
        throw new TheHidingFailureOfThisRow("the hiding of this row's value failed");
      },
    } as unknown as string;
    const words = hide_secrets_while_copying(a_value_whose_hiding_fails, "field");
    if (words !== "[not shown: hiding failed]") {
      throw new Error(`A failed hiding must hide the whole value; got ${words}.`);
    }
    // The broken version: the same hiding with its guard switched off, so the failure escapes.
    let theBrokenVersionFailed = false;
    switch_the_hiding_fault_for_one_gate_row("let_the_failure_escape");
    try {
      hide_secrets_while_copying(a_value_whose_hiding_fails, "field");
    } catch (error) {
      if (!(error instanceof TheHidingFailureOfThisRow)) {
        throw error;
      }
      theBrokenVersionFailed = true;
    } finally {
      switch_the_hiding_fault_for_one_gate_row("none");
    }
    if (!theBrokenVersionFailed) {
      throw new Error("The broken version must throw, or the flip proves nothing.");
    }
  });

  it("T12: copying a request never reads its body", async () => {
    const { words, request } = copy_a_request_without_reading_its_body();
    assert_the_request_body_was_not_read(words);
    const body = await request.text();
    if (body !== "the body") {
      throw new Error(`The product must still read the whole body; got ${JSON.stringify(body)}.`);
    }
  });

  it("10.2-secret-names: x-api-key and refresh_token are hidden, token_holder is not hidden by name, and both profiles agree", () => {
    const copied = copy_three_names_in_a_scope();
    if (!copied.x_api_key.includes("[hidden")) {
      throw new Error(`x-api-key must be hidden; got ${copied.x_api_key}.`);
    }
    if (!copied.refresh_token.includes("[hidden")) {
      throw new Error(`refresh_token must be hidden; got ${copied.refresh_token}.`);
    }
    if (copied.token_holder.includes("[hidden")) {
      throw new Error(`token_holder must not be hidden by name; got ${copied.token_holder}.`);
    }
    assert_both_profiles_hold_the_same_secret_name_list();
  });
});
