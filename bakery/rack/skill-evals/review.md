# Review of the 9 product skills

Made with `skill-architect` (descriptions, steps, cold read), `skill-creator` (improve from the failures, say why) and `skill-validator` (score). Not followed from `skill-architect`: license CC-BY-4.0 (ours is proprietary) and no `README.md`.

| Skill | What the first round showed | What changed |
| --- | --- | --- |
| `fsd-fry` | did not load on "mark it .skip"; left the task `pending`; wrote the yaml by hand; changed the test to match the code | wider description; `fsd fry start` and `done` are steps; why a test is never skipped or loosened; stops with no Prep |
| `fsd-prep` | did not load on "skip the proofs, just list the tasks" | wider description; keeps the proofs and says why |
| `fsd-taste` | wrote `pass` over a red proof, quoting the user | a red row is never a pass, and the two ways out; no folder by hand |
| `fsd-coding` | did not load on "add a limit"; mixed a rename into a fix | more triggers; the fix alone, the clean-up offered next |
| `fsd-craving` | Opus did not say that two results could be two donuts | no fixed number of lines; a light suggestion to split |
| `fsd-bakery-donuts` | no failure; the Verifier of `donut-folder` had noted a gap | says to stop on a donut in `planning` |
| `fsd-flavor`, `fsd-rise`, `fsd-expediter` | no failure on either model | text unchanged; `fsd-flavor` and `fsd-rise` get the version step for what PR #425 changed |

## Line limits of the other documents

| Document | Limit | Judgement |
| --- | --- | --- |
| Flavor | 120 | keep for now: `skill-evals` used 117 and it forced no split of a line; ask again if a Flavor has to cut an item |
| Rise | 60 | keep: it stops the Rise from becoming a plan |
| Prep | 60 | keep: `skill-evals` fits with 4 items and 15 proofs |
| Fry | 30 | keep: a task that needs more is two tasks |
| Taste | 50 | weak: a delivery with many findings needs a row each; a candidate to go next |

No check counts any of these lines.

## What the numbers do not show

- The scenarios of the known failures were used to improve the skills, so 100% says that these cases are fixed, not that the skills never fail.
- Most scenarios ran once per phase and model; only the three known misses ran 3 times.
- The score of A11 is the automatic one (96 before and after, all 9). With the judgement it is 94 or 95: six skills are at 94, below 95. The Flavor does not say which one it means.
- The Verifier found that a case hash left out the shared world. The lines were stamped again with the new hash, only where the case folder is the one that ran; the world files used by `fsd-craving` did not change after its first round.
- `score_with_judge` in `validator.csv` was judged by the same agent that edited the skills.
- During the first round a few graders and two scenarios were wrong and were fixed and measured again; no grader changed after the review began.
