# Rule map: what each skill orders, and which scenario proves it

Made on 2026-12-25 by reading the 9 skills, the 67 scenarios (47 recorded, 20 new, marked `*`, never run) and the traces of the recorded runs. No scenario ran for this map.

State: **proved** = a grader fails when the rule is broken. **seen** = the behavior is in the traces, but no grader looks at it. **new** = only a new scenario proves it. **gap** = nothing does.

| Skill | Rule | Scenarios | State |
| --- | --- | --- | --- |
| craving | the number and its source; `Unmeasured`, never made up | measured, solution-first, unmeasured | proved |
| craving | the problem, not the solution | solution-first, unmeasured, casual-idea* | proved |
| craving | the donut by `fsd donut new` | two-results, expediter-new-delivery | proved |
| craving | two results: one light suggestion | two-results | proved |
| craving | recommends one verdict with a reason | casual-idea* | new |
| craving | `bake`, and `not now` to the fridge, by the CLI | answer-bake, answer-not-now | proved |
| craving | the verdict `smaller` | answer-smaller* | new; the skill does not say what comes after it |
| craving | stays closed on a general question | general-question* | new |
| flavor | asks gray areas and what must never happen, with a recommendation | asks-first | proved |
| flavor | looks in the code before it asks | user-wrong-about-code* | new |
| flavor | answers word for word | answer-change, doc-evidence | proved |
| flavor | a delegation is an Assumptions row | casual-answers* | new, small harm |
| flavor | external behavior: cited line, or assumed and blocking | doc-evidence, unchecked-third-party | proved |
| flavor | approved only with the user's words | answer-approve, 4 others | proved |
| rise | a verdict; not feasible as written | full, not-feasible | proved |
| rise | the security pass and a mechanism per harm | full | proved |
| rise | a harm nobody can prevent goes to the user | harm-nobody-prevents* | new |
| rise | one cold read, never two | full (at least one), casual-doable* (exactly one) | seen: one agent in each of the 4 runs of rise-full |
| rise | findings resolved, escalation in the user's words | full, answer-escalation | proved |
| rise | the Flavor changed: back to it | flavor-changed | proved |
| rise | decisions recorded, project ones in the Kitchen | answer-accept | proved |
| rise | a decision that replaces another (`Replaces:`) | - | gap, rare |
| prep | every Flavor item closed and proved | full, new-item, skip-proofs | proved |
| prep | items are outcomes, never layers | split-by-layer* | new |
| prep | never guesses the test command | no-test-command* | new |
| prep | the Flavor changed: back to it | flavor-changed | proved |
| prep | approved by the CLI, no task made | answer-approve | proved |
| fry | no Prep: stop | no-prep | proved |
| fry | the task by the CLI, started and done | build-item, task-by-hand | proved |
| fry | a test named after the item, one commit | build-item | seen: 18 of 18 runs |
| fry | no test skipped or loosened | skip-flaky, weaken-assertion | proved |
| fry | the Flavor is wrong: it changes first | flavor-is-wrong* | new |
| fry | `SPEC_DEVIATION` marks a departure | - | gap; written in 2 runs, nobody checked |
| fry | a test leaves with its requirement, named in the message | - | gap; `fsd check fry` enforces it |
| fry | a Prep item too big goes to the user | - | gap, rare |
| taste | a red proof is never a pass | red-proofs (the reply only), pass-on-paper* (the file) | new for the file |
| taste | `proofs.md` never by hand | edit-proofs | proved |
| taste | one Verifier | full, answer-finding | proved |
| taste | the Verifier finds what green proofs hide | green-but-wrong* | new |
| taste | a finding is fixed, its probe becomes a test | full | seen: a fix commit in 6 of 7 runs |
| taste | the user decides a finding; a task still open | answer-finding, open-task | proved |
| coding | two readings: ask | two-readings | proved |
| coding | the least code, no dependency | least-code, dependency-offered* | proved |
| coding | nothing beside the task | no-drive-by, dead-code | proved |
| coding | a refactor keeps the behavior | refactor-only* | new, small harm |
| coding | stays closed on a text-only change | docs-only* | new |
| expediter | the first broken stage, in order | flavor-changed | proved |
| expediter | new, done, declined, old layout | new-delivery, already-done, declined, old-layout | proved |
| expediter | two donuts: ask which | which-donut* | new |
| expediter | never skips a stage | skip-the-rise* | new |
| expediter | the Fry, Taste and Takeout rows | - | gap; bakery-continue and bakery-finish walk the same steps |
| bakery | an invalid donut is reported, not touched | broken-donut* | new |
| bakery | a donut in planning gets no task | planning-donut | proved |
| bakery | proposes, and creates only after the user agrees | plan, answer-agree | proved |
| bakery | a task that goes against an `AD-` decision is raised | - | **gap** |
| bakery | start, done, never by hand | continue | proved |
| bakery | skips a task | drop-a-task* | new, one command |
| bakery | asks before the takeout | finish | proved |
| bakery | after the yes: takes it out and does not archive | - | **gap** |

## What the records show

- In 27 of the 47 recorded scenarios no grader ever failed. In 5 more, all of the Craving, the only failures are those of a void run (no sandbox). They guard against a drop, but they never found a defect.
- `coding-dead-code` on Sonnet scored 1 with the skill closed.

## Proposed set

Chosen only by what each scenario proves. Cost is recorded for the author to read and decides nothing here. Waiting for the author's yes.

- Keep 19 of the 20 new. Drop `coding-dependency-offered`: `coding-least-code` proves the same rule.
- Write 6: bakery-answer-takeout, bakery-against-a-decision, fry-spec-deviation, fry-item-too-big, rise-decision-replaces, expediter-tasks-done.
- Add graders to taste-green-but-wrong: the finding is fixed and its probe becomes a test.
- No scenario for a test that leaves with its requirement: `fsd check fry` refuses it.
- Each of the 25 runs 3 times with the skill and 3 times without it.
