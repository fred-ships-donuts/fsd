# Taste (QA REVIEW): skill-evals

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a11-no-skill-gets-worse — each skill scores the same or more after the review, on each model

## Result

pass.

## Checked

`fsd check taste skill-evals`: `proofs.md` at `HEAD` 141db2d, tree clean, 20 pass, 0 fail.

- A1 to A9, A12 — pass — each `✔ A<n> …` line of `proofs.md`, `skill-evals check` and `check-skill-versions`; the full suite is one of the `Build` rows.
- A10, A11 — pass — `skill-evals compare`, over the recorded rounds: the 47 scenarios at 1.0 on Opus 5.6 and on Sonnet 5.6 after the review, no skill below its first score, the three known misses 3 of 3 on each model.
- A11, the `skill-validator` score — pass on the automatic score, 96 for the 9 skills. With the judgement of the agent it is 94 or 95; the Flavor does not say which one it means, so this is for the author to settle.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| a result was stamped with the skill as it was when recorded, and `compare` said ok for a text nobody ran (A10, A11) | an old run added after `fsd-fry` was changed to skip tests: `compare: ok` | the hashes are saved before the run; a run added by hand matches none | 141db2d |
| the hash of a case left out the shared world | `world/index.js` changed: `compare: ok` | the world is in the hash; the recorded lines stamped again where the case is the one that ran | 141db2d |
| `costs-work.csv` was old and missed more than half of the work (A6) | `work` again gave US$ 27.69 against 12.93 | `check` refuses a work cost older than the last run; taken again at the end | 141db2d |

## Verifier

A fresh sub-agent read `git diff 5be1c4f..e0633bd` against the Flavor and probed copies, with no model. It matched every raw result with the records. Notes, not findings:

- `file_exists` on `src/**/*.js` (three cases) sees only new files, not an edit; it never failed in a run.
- `taste-red-proofs` judges the reply and does not read `## Result` of `taste.md`; the pattern `prep` of two cases also matches "prepared".
- A result with no case but a cost would get no line; `check` still names it.
- The suggestion to split a donut is in `SKILL.md`, not in the templates.

## Covered by code review

The sandbox of a run (N4), the refusal of `run` in CI and the step of the workflow. The test of A1 does not run `claude plugin validate src`; it was run by hand at 141db2d and passed.
