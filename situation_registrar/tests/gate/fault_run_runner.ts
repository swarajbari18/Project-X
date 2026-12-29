/**
 * The shared fault-run shape and its runner, used by every piece’s row
 * registry in this component: a row runs on the real product (must pass) and
 * under each fault the law names for it (must fail).
 */

export type FaultRun = {
  fault_story: string;
  /**
   * The words of the row’s own failure, so a crash or another error never
   * counts as caught.
   */
  expected_fail_words: readonly string[];
  run_with_the_fault_injected: () => Promise<void>;
};

export type RowWithItsFault = {
  row_id: string;
  row_story: string;
  run_on_the_real_product: () => Promise<void>;
  fault_runs: FaultRun[];
};

/** The first line of a message, for one-line records. */
function first_line(message: string): string {
  return message.split("\n")[0] ?? message;
}

/**
 * Run every row on the real product (must pass), then under each of its
 * faults (must fail with the words of the row’s own failure), printing each
 * FAIL and each PASS.
 *
 * Every fault run names the words it expects. A fault that stays green, or
 * that fails with a message missing one of its expected words, is recorded;
 * the run does not stop at the first record. A row that fails on the real
 * product is recorded too, and its fault runs are skipped so the next row
 * still runs. At the end every record is printed and one summary Error is
 * thrown, so the gate exits non-zero whenever anything was recorded.
 */
export async function prove_every_row_catches_its_fault(
  rows: RowWithItsFault[],
): Promise<void> {
  const records: string[] = [];
  for (const row of rows) {
    try {
      await row.run_on_the_real_product();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      records.push(
        `Row ${row.row_id} failed on the real product: ${first_line(message)}`,
      );
      continue;
    }
    if (row.fault_runs.length === 0) {
      console.log(
        `Row ${row.row_id} runs on the real product; its fault run is deferred.`,
      );
      continue;
    }
    for (const fault of row.fault_runs) {
      let caught: unknown;
      try {
        await fault.run_with_the_fault_injected();
      } catch (error) {
        caught = error;
      }
      if (caught === undefined) {
        records.push(
          `Row ${row.row_id} did not catch its fault (${fault.fault_story}); the row stayed green, so it checks nothing.`,
        );
        continue;
      }
      const message = caught instanceof Error ? caught.message : String(caught);
      if (!fault.expected_fail_words.every((word) => message.includes(word))) {
        records.push(
          `Row ${row.row_id} failed for another reason under its fault (${fault.fault_story}); expected the words ${fault.expected_fail_words.join(" | ")}; caught: ${first_line(message)}`,
        );
        continue;
      }
      console.log(
        `Row ${row.row_id} under its fault (${fault.fault_story}) FAILED as required:\n  ${message}\nRow ${row.row_id} PASSED on the real product.`,
      );
    }
  }
  if (records.length > 0) {
    for (const record of records) {
      console.error(record);
    }
    throw new Error(
      `${records.length} fault run(s) did not fail as required.`,
    );
  }
}
