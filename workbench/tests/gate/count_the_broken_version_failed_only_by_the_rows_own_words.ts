/**
 * GT3: a broken version is proved only when the row's own assertion failed by its own words.
 *
 * A caught error counts as the broken version failing only when it is the row's own failure:
 * an Error (never a TypeError) whose message starts with the first words of one of the row's
 * own failure messages. Every other error is thrown again raw, so a setup failure (a missing
 * import, a busy port, a port in use) or a TypeError can never be mistaken for proof.
 */
export function count_the_broken_version_failed_only_by_the_rows_own_words(
  error: unknown,
  first_words_of_the_rows_own_failures: readonly string[],
): void {
  if (error instanceof Error && !(error instanceof TypeError)) {
    for (const first_words of first_words_of_the_rows_own_failures) {
      if (error.message.startsWith(first_words)) {
        return;
      }
    }
  }
  throw error;
}
