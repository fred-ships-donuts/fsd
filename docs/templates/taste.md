# Taste (QA REVIEW)

- Stage: Taste
- Owner: QA
- Size limit: 50 lines (body, without this header block)
- Source: <path>#<anchor> — <what it says, one line>

Source points to one Flavor acceptance item: `flavor.md#a1-<text-slug>`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.
An empty section is written `None`; never delete a heading.

## Result

pass / fail.

## Checked

One row per Flavor acceptance item: `A1 — pass/fail — how it was checked`. The rows come from `fsd check taste <donut>`; cite `proofs.md` (its `Code` and result), do not copy it.

## Findings

One row per major problem a Verifier probe confirmed, or `None - <the probes run>`. `Closed` is `fixed - <the name of the test that proves the fix>`, which starts with its item (`A2 …`), or the user's decision `user: "<their words>"`; `fsd check takeout <donut>` refuses an empty one. Failing rows of `proofs.md` are not copied: the gate reads `proofs.md`.

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| <what behaves wrong> | <the state set up, what ran, what it printed> | <the smallest change that makes the probe right> | <fixed - A2 name of the test, or user: "<their words>"> |

## Verifier

Who verified (a fresh sub-agent that did not write the code) and its findings not confirmed by a probe, as notes. `None` when it found nothing.

## Covered by code review

Items that cannot be triggered on the real binary, with `file:line`.
