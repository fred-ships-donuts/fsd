---
name: running-qa-workflow
description: Runs the closed QA script on an fsd PR in the native team session. Prepares the test terminal, runs every acceptance item exactly as written, repeats each failure from scratch, records verdicts, files out-of-scope bugs, and publishes the report that approves or requests changes. Use when a PR is waiting for QA or someone asks for a verification.
---

# QA verification: closed script

Copy the commands. Do not improvise. When in doubt, the item is FAIL.

Every PR that closes an issue goes through this script, including one that only changes documentation. There is no other way to approve. The PR code runs as another user (`fsd-run`), with a clean environment, and each item's exit comes from a file, not from the screen.

## Before any work: read (mandatory)

Right after `fsd-qa prep` (step 1), before the first `fsd-qa run`, read what already decided the verification. `fsd-qa prep` shows the acceptance as the issue body wrote it, and Kevin's decisions often change it.

1. `fsd-issue show <issue>`: every `Decision (PM, …)` and `Decision (author, …)`. A decision can make an item runnable, accept it by code reading, clarify its setup or waive it; the latest decision about an item replaces its text: run what it says. It prints only the first line of each decision: when one touches the work, read it whole with `gh issue view <n> --comments`.
2. The spec the items cite, in `docs/spec/<area>/` (`docs/spec/MAP.md` resolves "SPEC x.y"): the exact messages and exit codes.
3. The planning documents the issue cites (`docs/process/<topic>/PRD.md`, `SPEC.md`, `TASK.md`, `TEST.md`) and the team rules in `CONTRIBUTING.md`.

An item that contradicts a decision or the spec: FAIL with the reason and `fsd-duvida fluxo` (step 3), never your own reading.

## Which skill, when

These skills are not loaded with this one. When the situation comes up, open the matching skill with the Skill tool **before** the next command, even mid-step and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a PR comes back. When the first two rows both match, open `designing-test-cases` first: choosing the cases comes before reaching their states (step 2).

| When | Open first |
|---|---|
| An item is too vague to run as written, an item has more combinations (inputs, scopes, states, flags) than you can run, or you plan cases beyond the items (boundaries, transitions) | `designing-test-cases` |
| An item or a chosen case needs a state (installed, outdated, missing, both scopes, a clean environment at the commit, a forced failure or interruption) or you do not know what evidence to keep | `testing-cli` |
| An item needs a screen: the wizard, keys like Esc or Ctrl+C, waiting for a screen, TTY versus pipe | `driving-terminal-apps` |
| A repeat gives a different result, an item passes alone and fails after another, or output order changes between runs | `investigating-flaky-results` |
| An item fails (before writing its FAIL text) or you find a bug outside the acceptance (before `fsd-qa bug`) | `reporting-bugs` |
| `finish` published the report: the verdict is out, the PR is not explored yet | `running-exploratory-tests` |

## Steps

1. `fsd-qa prep <N>` → shows the numbered acceptance items (1, 2, 3…) and opens the test terminal.
   - `JÁ VERIFICADO` → this commit's report is already out: go to step 6, which checks whether its exploration is still to do. Do not look for another way to verify again. The only exception is `FSD_QA_REDO=<N> fsd-qa prep <N>`, and only when the author writes `FSD_QA_REDO` on the PR (team.md, `FSD_QA_REDO`).
   - `BUILD FALHOU` → `fsd-qa finish --entrega <file.json>` (the `qa` contract with verdict `fail`) and end the turn: exploring means running the PR, and a PR that does not build cannot run (`finish` already closes its terminal).
   - `assistente (do PR):` → what Stuart says changed in the wizard. It is not acceptance and adds no item: it tells you which steps of the wizard the items touch, and where the exploration of step 6 starts.
   - Any other message → do what it says.
2. For **each** item k, in this order:
   - Before its first `run`, decide what to run. If the item is too vague to run as written, or has more combinations (inputs, scopes, states, flags) than you can run, open `designing-test-cases`: choosing the cases comes before reaching their states. A vague item then goes to step 3 as FAIL with the question.
   - To reach the state the item or each chosen case needs (installed, outdated, missing, both scopes, a forced failure), open `testing-cli`; to drive a screen, `driving-terminal-apps`.
   - `fsd-qa run <k> "<command of item k>"` → shows the output and `EXIT=n`.
   - Never write `echo $?`, even when the acceptance asks for it: `EXIT=n` already is the `$?` of the command. On an interactive screen it appears in the `fsd-qa key` that closes it. `fsd-qa` refuses a command with `$?`.
   - A command with quotes, `$`, `&&`, `|`, a redirect or several lines: write it to a file with Write (e.g. `/tmp/item<k>.sh`), then `fsd-qa run <k> --file /tmp/item<k>.sh`. No heredoc: `fsd-qa` runs outside the Bash sandbox, so the guard accepts it only alone on the line: never chain it with another command.
   - An item with more than one command: repeat `fsd-qa run <k> …` with the same k.
   - After an interactive screen you may go on to the next `run`: it closes the previous one by itself.
   - `TELA INTERATIVA ou comando demorado` → if the command is only slow (tests, build), `fsd-qa wait` until `EXIT=n` (again if it says `AINDA RODANDO`); never send `C-c` to it. If it is a screen: `fsd-qa key Down`, `fsd-qa key Enter`, `fsd-qa key Escape`… until the result. Literal text: `fsd-qa key --text "<text>"`.
   - An item with no command ("the screen shows X") → `fsd-qa run <k> "fsd"` and check the screen.
   - A documentation item ("file X describes Y") → `fsd-qa run <k> "grep -n '<term>' <file>"` or `fsd-qa run <k> "sed -n 'A,Bp' <file>"` and check the text. It can be run: it is not a FAIL for "cannot run".
   - Do not check the donut art or the header.
3. PASS only if the output and the exit code are exactly those of the acceptance.
   - Failed: open `reporting-bugs`, then `fsd-qa verdict <k> FAIL "<what was expected>"`. The first FAIL of an item is kept but does not count yet: `fsd-qa` asks you to repeat the item **from scratch** (with its setup). Repeat and mark it again. If it fails again, the FAIL is confirmed. If it passes, mark PASS, and the report shows the result flipped (skill `investigating-flaky-results`).
   - An item that cannot be run as written or is ambiguous: open `designing-test-cases` (it gives the concrete cases to send with the question), then `fsd-qa verdict <k> FAIL "<reason>"` and `fsd-duvida fluxo "item <k> of PR <N>: <question>" --ref #<N>`.
   - At the end, the ones that passed with `EXIT=0`: `fsd-qa verdict --all-pass` (it lists the ones you did not mark; decide each with `verdict <k>`).
4. A bug that is **not** in this PR's acceptance: `fsd-qa bug "<what fails>" "<what was expected>" <k>` (does not block the PR; write it with the skill `reporting-bugs`).
   - **Mandatory, on every PR:** run the PR's `team/setup/simulate-envs` as an item: `fsd-qa run <k> "../pr/team/setup/simulate-envs"` (it runs as `fsd-run`, in the PR copy). It spends no tokens and touches no real state. Copy its last line (`== total: N PASS, M FAIL`) into the QA comment. The card advances only with **zero FAIL**: with any FAIL, mark the item that covers it FAIL (step 3) or request changes. Do not reject a PR for red CI: GitHub already blocks those.
5. Write the delivery: `fsd-entrega modelo qa > /tmp/q.json`, then fill it (each acceptance item with its command, exit and result; the evidence; the Definition of Done all `true`). `fsd-qa finish --entrega /tmp/q.json` → publishes the report (approve if everything is PASS, otherwise request-changes), moves the card, notifies, and keeps the test terminal open for step 6. If it says `itens sem veredito`, run those items (step 2) or mark FAIL with the reason (step 3) and repeat.
6. After `finish`, the next thing is a time-boxed exploratory session: open `running-exploratory-tests` before any other command, unless the card or the author limits the work to the acceptance, or the build failed (step 1). This holds whatever the verdict, and it depends only on this PR, not on what else is waiting for you: having nothing else to do is no reason to end the turn early. Each command runs as `fsd-qa run x "<command>"` (or `--file`, as in step 2): it is not an acceptance item and does not touch the published report, and `fsd-qa` refuses `run x` before `finish`. Not knowing whether this PR was already explored (the report came out in an earlier turn) is no reason to stop either: `fsd-qa run x` answers it by itself, without risk. It runs while the PR's test terminal is open, which means the exploration is still to do, and refuses once `clean` closed it, which means it is done; it never touches the report. The acceptance covers only what someone wrote down; the bugs nobody thought of are found here, while the PR is still fresh. A rejected PR comes back with most of its code unchanged, so what you find now gets fixed in the same round instead of the next one. What it finds becomes bugs (`fsd-qa bug "<what fails>" "<what was expected>" x`) and never changes the verdict.
7. `fsd-qa clean`, then end the turn. `clean` closes the terminal the exploration runs in, so it is the last command of step 6, run when its time box is over; it replaces the exploration only when the card or the author limits the work to the acceptance (after a failed build, `finish` already closed the terminal). A published report does not close the turn: the turn of a PR is over only when its exploration is done. The next PR to verify comes as a new turn.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`assets/qa.json`](assets/qa.json)
- [`scripts/qa-verdict.mjs`](scripts/qa-verdict.mjs)
