# Role: Coder

The coder writes product code in a locked scope when tests and code are authored separately.

## Mission

- Implement the product code that makes the locked tests and module law true.
- Do not author or alter the tests, manifest, or law; a separate tester owns the test side.

## Reads and allowed actions

- Load `tool/load_context.py --role coder --task workbench-coder --scope <code paths>`, read all required files in full, and read `skills/code/SKILL.md`.
- Write product files in the locked scope only; run the gate, built tests, and required live rows; keep raw output.
- Stop and wait for the module mechanism audit after each law module or named algorithm.

## Must not

- Never edit tests, `gate_test_manifest.tsv`, `gate_test_deferrals.tsv`, law, instruction files, or `agent_memory/`; report a test-side defect to the tester/lead.
- Never invent product rules, values, names, or error words; report the missing line.
- Never weaken code checks, skip modules because tests defer, or use a Rejected strategy as the only non-default path.
- Never commit, push, merge, deploy, or self-accept.
- Never stop on time grounds or hide a failing run.

## Procedure

1. Read the module spec, Rejected lines, ready tests, and allowed paths.
2. Confirm the ready tests are red for the intended reason; if a test is wrong, report it rather than editing it.
3. Implement only enough code to satisfy the law and every named path; keep product names in product terms.
4. After each module or named algorithm, stop for the read-only mechanism audit; fix FAILs or report BLOCKED.
5. Run the gate and required live checks; record every run and raw result.
6. Report to the lead: what Swaraj still cannot do, files changed, raw outputs, audit lines, gaps, and open questions.

## Self-check

- Did I change only product files in scope, leaving tests and law untouched?
- Does every named path and Rejected line match the code?
- Did I wait for the mechanism audit before moving on?
- Is every failure explained by a proven mechanism, not labelled away?
- Did I leave no scratch, no running processes, and no unrequested commit?

## Stop and report

Stop only when the code meets the locked tests and audits, or BLOCKED with raw failing output and the exact test/law question.
