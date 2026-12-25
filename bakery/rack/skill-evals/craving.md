# Craving (PRD): skill-evals

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

**Verdict**: bake - a repeatable run is the only way to know a changed skill still behaves - user: "bake no skill evals apenas. ooutro vai soment ao fim dele" - sha: df4a2b308ffd

## Problem

A product skill can tell the agent to do the wrong thing and nobody notices. The scenarios that exist miss real defects, nobody can repeat a run the same way, and what happens after the user answers is not exercised. Three known misbehaviors are still in the skills. Nobody can say what each skill costs either, to test or to use while working on a donut. And a corrected skill can ship under the version it already had, so whoever has it installed is not told. The fixed line limit of the Craving gets in the way too: it makes the text dense instead of clear.

## Who

The author, who decides whether a changed skill is good to ship, and the users who follow what the skills tell their agent.

## Evidence

- 5 of 52 expectations missed, in 3 of 14 scenarios: a flaky test was skipped on request, the proofs were left out with no warning, a finished task was committed as `pending` - source: skill evals of 2026-12-24, `bakery/rack/donut-folder/taste.md`
- 1 defect passed 5 of 5 expectations: `fsd-craving` offered `build`, a verdict the CLI refuses; it was found only by reading the transcript - source: the same run, fixed in 8df1ee5
- 18 of 18 scenarios carry no project to run in (`files: []`), so each run starts by building one by hand, and each of the 9 skills has only 2 scenarios - source: `src/skills/*/evals/evals.json`
- 2 of 9 skills (`fsd-taste`, `fsd-coding`) were left out of that run, and 0 of 14 scenarios ran on Opus 5.6, the model the author uses: all ran on Sonnet 5.6 - source: the same run
- 0 of 2 costs are kept per skill: the cost of that run (US$ 1.74 for 7 skills) was only shown in a conversation, and the cost of the skills used to work on a donut was never measured - source: this session, 2026-12-24
- 2 of 14 scenarios failed because the agent never loaded the skill (the skipped test, the missing proofs) - source: the skill evals of 2026-12-24
- 9 of 9 skills get the same automatic score, 95 of 100, the one that let the agent skip a test included: the form is checked, what the skill makes the agent do is not - source: `skill-validator`, 2026-12-24
- 6 of 6 existing skills changed in PR #425 keep the version they had in `develop`, and the CLI calls an installed copy of the same version `up to date` - source: `git diff origin/develop...HEAD`, `src/cli/core/registry.ts:94`
- 12 goals sat in 1 line of this Craving's Success to stay under 40 lines, and no check counts the lines - source: this file before the change, `src/cli/core/cravingCheck.ts`

## Expected result

After changing a skill, the author learns with one repeatable run whether it still behaves, including after the user's answer, and the three known misbehaviors are gone. All 9 skills are reviewed, not only the ones with a known error, and each has at least 5 scenarios. The results of Opus 5.6 and Sonnet 5.6 are kept apart, never added together. The donut keeps two separate cost records, each per skill: what its tests cost, over every run and by model, and what the skills used to work on the donut cost.

A skill that changed never ships with the version it had before, and its version grows soberly: once per skill in a delivery, and only when a file the user receives changed. While the skills are alpha, only the alpha number goes up. Once stable: patch for a fix, minor for something new, major only when it breaks existing use and only with the author's approval.

The Craving has no fixed number of lines: a clear expected result is what keeps a donut objective. When a donut holds results that work apart, `fsd-craving` may suggest splitting it, once and lightly; the user decides, and keeping it whole is a fine answer. The limits of the other documents are weighed one by one in the review.

## Success

Worked if: by the end of February 2027, all 9 skills are reviewed and none does worse than before its review, with:

- the 5 missed expectations met in 3 of 3 runs on Opus 5.6 and in 3 of 3 on Sonnet 5.6
- a `skill-validator` score equal to or above the one each skill started with
- at least 5 scenarios per skill (45 in all), with a recorded result on each of the 2 models, kept apart
- 2 cost records that cover 100% of the test runs and of the skills used to work on this donut
- 0 changed skills shipped with their old version, 0 raised more than once in a delivery, 0 majors without the author's approval
- 0 fixed line limits left in the Craving skill and its template
- 0 skill defects found only by reading a transcript in the next 3 deliveries that change a skill

## Out of scope

Forcing the agent to call the skill of each stage (donut `closed-circuit`). Running the evals in CI or without the author's permission. New skills. A runner of our own for the evals: the author chose `skill-creator` to write the scenarios and improve the skills, and `claude plugin eval`, the command of Claude Code, to run and measure them. Any model other than Opus 5.6 and Sonnet 5.6. The evals of the team's roles (`fsd-eval`).
