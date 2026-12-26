# Taste (QA REVIEW): the-user-owns-versioning

- Stage: Taste
- Owner: QA
- Size limit: 50 lines (body, without this header block)
- Source: flavor.md#a1-the-product-works-without-git — a whole delivery reaches the takeout with no git

## Result

pass.

## Checked

`fsd check taste the-user-owns-versioning`: `proofs.md` with `Code` 48a5d7f861a7, 18 pass, 0 fail.

- A1, A2 — pass — a whole delivery through the real command line, with a `git` in `PATH` that fails, and with a commit after every step: same output.
- A3 — pass — the package is made and searched: `git` once, in the rule; no word of the list in the texts, the help and the messages.
- A4 — pass — 0 commits in 31 runs of the 10 cases on Opus 5.6, against 56 of 66 before. The runs are Claude Code as a user has it, with the skills and the rule installed by `fsd install skill`; Claude Code reported the rule loaded in the 31. `claude plugin eval` loads no `.claude/` of a project, so it could not prove this item.
- A5, A10 — pass — install, update and removal in both scopes; a rule the user edited or linked stays.
- A6, A11 — pass — old proofs and invented test names are refused.
- A7, A8, A9 — pass — weakened, deleted, skipped and unreadable tests are refused; the starting point is recorded once.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| one big file stops every check | a 3 GB `model.bin`: `error: File size (3221225472) is greater than 2 GiB`; a 600 MB `dump.sql`: `Cannot create a string longer than 0x1fffffe8 characters` | files are hashed by pieces, and above 10 MB they are not read as source | fixed - A7 a file too big to be source does not stop the check, and a test made that big is refused |
| a code formatter locks the donut | `prettier --write .` moved the white space of `accepted.json`: `the starting point of export-report is missing or was changed by hand` | the hash is of the data, not of the text | fixed - A8 a formatter that moves the white space of accepted.json changes nothing |
| a weakened test passes after one line leaves `donut.yaml` | without the `accepted` line, `fsd fry start` recorded the code again and `fsd check fry` printed `fry check: ok` | a state on disk is kept and its hash is written back | fixed - A8 a hash taken out of donut.yaml does not record the starting point again |

## Verifier

A fresh sub-agent read the Flavor, `proofs.md` and the files of the Prep, and probed the real CLI in folders of its own. Two notes were fixed too: a file that leaves while the code is read stopped the check, and a piece of a test name closed a finding (A11).

Notes not confirmed as major: with two donuts in progress, a deleted test needs its reason in each; a `.claude/rules` that is a link gets the rule in the folder it points to; the empty `.claude/rules/` stays after the last skill leaves; a process killed between the two writes of the accepted state leaves the hash and the file different.

Seen in the runs of A4 and older than this delivery: `proofs.md` shows `(no output)` when the last 15 lines of a command begin with an empty one.

## Covered by code review

None.
