# fsd check

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

`fsd check` checks a stage of the chain (`docs/GLOSSARY.md#document-chain`) with a script, not with the agent's judgement. This spec covers two of its stages, `taste` and `fry`; the others have their own specs (`docs/spec/check-craving`, `check-flavor`, `check-rise`, `check-prep` and `check-takeout`). Both run only on Unix: elsewhere they exit with `fsd check runs on Unix only for now`. They are not interactive (no TTY needed), run in the project scope (`<cwd>`, without looking at the folders above), write their messages in English and exit 0 when everything passed and 1 when something failed. A usage error also exits 1, on stderr, and ends with the command that fixes it, as in `fsd donut`.

### `fsd check taste <donut>`

Proves each acceptance item of the Flavor by running the project's tests, and writes the result to `bakery/bench/<donut>/proofs.md`.

- **Items:** the `### A<n> …` headings of `bakery/kitchen/<donut>/flavor.md`. Without that file, or with no `A<n>` in it, the command exits with `no acceptance items in bakery/kitchen/<donut>/flavor.md (run: write the Flavor first)`.
- **Proofs:** the `## Proofs` section of `bakery/bench/<donut>/prep.md` (the Prep). Outside fenced blocks (```), it has two kinds of line:
  - `Run <name>: \`<command>\``: a project command, run once;
  - `A<n>: <proof>`: one line per proof; an item may have several. The proof is `run <name> | <words>` or a bare command in backticks.
- **Rule of a proof:**
  - a `run` proof passes when all the words after the `|` appear, in that order, on one line of the `Run`'s output (stdout and stderr, without ANSI codes);
  - when the words do not appear, the result is `fail` if the `Run` exited non-zero and `no test ran` if it exited 0 (a filter that selected nothing, or a renamed test);
  - a bare command passes with exit 0;
  - a `Run` that exits non-zero is a failure of its own, even if the words of an item appear.
- **Coverage:** an `A<n>` of the Flavor with no proof is `no proof`. A proof of an `A<n>` the Flavor does not have is `unknown item`. A `run` proof whose name has no `Run` line is `no such run`.
- **Execution:** each command runs once, one at a time, at the project root, in `/bin/sh` and with no timeout.
- **Code:** the file records the code id, 12 hex characters of a hash of the project's code (`src/cli/core/codeFiles.ts`). The code is every file of the project except the root `bakery/`; at any depth, the folders whose name starts with a dot, `node_modules`, `venv` and `__pycache__`; and `dist`, `build`, `out`, `target`, `coverage` and `vendor` at the root or beside a package manifest. A file or folder that cannot be read counts as not there: the sandbox of an agent covers names such as `.bash_profile` with files nobody can open. When a file that already existed changes while the proofs run, the result is `fail` (`code changed while the proofs ran: <up to 5 paths>`): no proof saw that code.
- **`proofs.md`:** rewritten whole on every run, by an atomic swap. It holds:
  - `**Code**`, `**Shell**` and `**Result**: <n> pass, <n> fail`;
  - a table `| Item | Proof | Result |`;
  - the last 15 lines of each command's output.

  The Taste (`taste.md`) cites this file without copying it.
- **Output:** on screen, the code id, the result and one line per failure. The full record is `proofs.md`, which the skill reads.
- The donut must be in the `bench`. Missing or invalid, the command exits 1 with the same messages as `fsd donut` (`donut <donut> not found …`). A donut already handed over is not an error: in the `rack` it prints `donut <donut> already done: it is in bakery/rack, nothing to check`, in the `fridge` `donut <donut> already archived: it is in bakery/fridge, nothing to check`, with exit 0, no next step and nothing written. A session that resumes on another day checks the donut again, and a closed delivery must not send it to any action.

### `fsd check fry`

Refuses a task that weakens tests. The donut keeps its **accepted state** in `bakery/bench/<donut>/accepted.json`: per file, the number of assertions and the hash of each marker line, never code. The first `fsd fry add` or `fsd fry start` of the donut records it, and `donut.yaml` keeps its hash in `accepted`. The command compares the code now with that state; when it passes, the code now becomes the accepted state, and nothing else replaces it: the hash is of the data, so a formatter changes nothing, and a hash taken out of `donut.yaml` is written back from the file. Binary files and files above 10 MB are not looked into; a test file that becomes one is refused as deleted. `fsd check takeout` makes the same comparison and writes nothing.

- **Test file:** a path with a `test/`, `tests/`, `__tests__/` or `e2e/` folder, or a name ending in `.test.<ext>`, `.spec.<ext>`, `_test.<ext>`, or `test_*.py`.
- **Refusals**, each on one line `<file>[:<line>]: <reason>`:
  - a deleted test file (`test file deleted (run again with --test-deleted "<path> - <why>")`), unless `--test-deleted "<path> - <why>"` names it;
  - a skip or isolation marker added to a test: `.skip(`, `.only(`, `.skipIf(`, `.each` after `skip`/`only`, `xit(`, `xdescribe(`, `xtest(`, `fit(`, `fdescribe(`, `pending(`, `@pytest.mark.skip`, `@pytest.mark.xfail`, `@unittest.skip`, `t.Skip(`, `@Disabled`, `@Ignore` (`test skipped or isolated: <excerpt>`);
  - a suppression added to any file without an issue or a link on the same line: `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `# noqa`, `# type: ignore`, `nolint`, `@SuppressWarnings`, `rubocop:disable`, `biome-ignore`, `pylint: disable`, `NOSONAR` (`suppression without an issue or link: <excerpt>`). A URL, `#<number>` or `ABC-123` on the line counts as the reason;
  - fewer assertions in the test files, in total, than in the accepted state (`test files: assertions dropped: <removed> removed, <added> added`, with no file), less those of a file justified by `--test-deleted`. So a test moved from one file to another does not count. Each assertion counts, not each line: `assert…`, `expect(`, `.should`, `t.Error(`, `t.Fatal(`, `require.<x>(` and `assertThat`.
- **No accepted state:** `no starting point for <donut> (run: fsd fry start <donut> <n>)`, exit 1; `fsd fry start` of a task already `in_progress` records it.
- **Accepted state deleted or changed by hand:** `the starting point of <donut> is missing or was changed by hand (put accepted.json back)`, exit 1, in `fsd fry add`, `fsd fry start`, `fsd check fry` and `fsd check takeout`.
- With no refusal, it prints `fry check: ok`.

### The skills

- **`fsd-prep`:** the template has the `## Proofs` section, with one `A<n>` line for each item of the Flavor, and the skill asks for it.
- **`fsd-fry`:** `fsd check fry` before each task is `done`.
- **`fsd-taste`:** runs `fsd check taste <donut>` and cites `proofs.md`. Then a **Verifier** (a new subagent, which did not write the code) reads the files of the Prep's `## Files touched` against the Flavor and confirms each serious suspicion with a throwaway probe. What is not confirmed becomes a note, not a failure. After each fix, `fsd check fry` runs again.

## Inputs

- `fsd check taste <donut>`: `<donut>` is the slug of a donut in the `bench` (the name rules are those of `docs/spec/donut-files/flavor.md#45-donuts-in-bakery`).
- `fsd check fry [donut] [--test-deleted "<path> - <why>"]`: the donut omitted, the only one in progress; the option can be repeated.

## Outputs and messages

- `bakery/bench/<donut>/proofs.md` (only `taste`).
- `taste`: `Code: <id>`, `Result: <n> pass, <n> fail`, and one line `  A<n>: <result> - <proof>` per failure.
- `fry`: `fry check: ok`, or one line per refusal and `fry check: <n> problem(s)`.

## Edge cases

- A fenced block inside `## Proofs` is an example and does not count.
- Two `Run` lines with the same command run once.
- Output with triple backticks: in `proofs.md` they become `'''` so they do not close the block.
- A `prep.md` without `## Proofs` makes every `A<n>` come out as `no proof`.
- The line that names a marker (the rule itself, an example in a doc) is checked too: it carries the issue on the same line.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a delivery passes `fsd check taste` with a proof that did not run or that saw other code | A2, A4 |
| N2 | a task deletes or disables a test without saying so | A6 |

## External behavior

None - fsd runs the project's own commands and relies only on their exit code and output. It never runs, reads or looks for git (the Flavor of the donut `the-user-owns-versioning`).

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 `fsd check taste <donut>` passes an item when the expected line appears in the output of a green `Run`, and writes to `proofs.md` the code id, the result and the table with one line per proof.

WHEN every proof of the Prep prints its expected line in the output of a green `Run` THEN `fsd check taste <donut>` SHALL pass each item and SHALL write to `proofs.md` the code id, the result and one table row per proof.

### A2 A green `Run` without the expected line gives `no test ran`; a red `Run` gives `fail` on the item and a failure line of the `Run` itself; a bare command passes only with exit 0.

IF a green `Run` does not print the expected line, or the `Run` is red, THEN `fsd check taste` SHALL mark the item `no test ran` or `fail`, with a failure line of the `Run`; a bare command SHALL pass only with exit 0.

### A3 An `A<n>` of the Flavor with no proof gives `no proof`, a proof of an item that does not exist gives `unknown item`, a `run` with no `Run` line gives `no such run`, and any of them sets the exit to 1.

IF a Flavor `A<n>` has no proof, a proof names an item that does not exist, or a `run` names no `Run` line, THEN `fsd check taste` SHALL report `no proof`, `unknown item` or `no such run` and exit 1.

### A4 A file of the code that changes while the proofs run leaves `taste` with exit 1, even with every proof green.

IF a file of the code that already existed changes while the proofs run THEN `fsd check taste` SHALL print `code changed while the proofs ran: <up to 5 paths>` and exit 1, even with every proof green.

### A5 A donut outside the `bench` or with no items in the Flavor makes `fsd check taste` exit 1 with the message that names the command that fixes it.

IF the donut is outside the `bench` or its Flavor has no items THEN `fsd check taste` SHALL exit 1 with a message that names the command that fixes it.

### A6 `fsd check fry` refuses a deleted test (unless `--test-deleted "<path> - <why>"` names it), an added `.skip(`/`.only(`, a suppression without an issue or a link and a drop in the number of assertions, each with `<file>[:<line>]: <reason>` and exit 1.

IF the code now, against the accepted state, has a test file deleted with no `--test-deleted "<path> - <why>"`, a new `.skip(` or `.only(`, a new suppression with no issue or link, or fewer assertions, THEN `fsd check fry` SHALL print `<file>[:<line>]: <reason>` for each and exit 1.

### A7 `fsd check fry` exits 0 with `fry check: ok` when a test only moves to another file.

WHEN a test only moves to another file and `--test-deleted` names the old one THEN `fsd check fry` SHALL print `fry check: ok` and exit 0.

### A8 The templates and the skills `fsd-prep`, `fsd-fry` and `fsd-taste` ask for the `## Proofs` section, `fsd check fry` before a task is closed and `fsd check taste` followed by the Verifier.

The templates and the skills `fsd-prep`, `fsd-fry` and `fsd-taste` SHALL ask for the `## Proofs` section, `fsd check fry` before a task is closed, and `fsd check taste` followed by the Verifier.
