# Craving (PRD): closed-circuit

- Stage: Craving
- Owner: PM
- Source: none (start of the chain)

**Verdict**: bake - the chain can be skipped today and every check still says ok - user: "bake" - sha: 60f0a5556f41

## Problem

Each stage of a delivery has a skill, but nothing ties the two together. The agent can do a stage without calling its skill, the document passes the same checks, and the delivery goes on as if the chain had been followed. The circuit opens in three places: when a stage begins, when one stage ends and the next should be called, and when the work is taken up again in another session. Nobody sees it: not the check, not the agent, not the user.

Inside a stage, the skill itself can hurt the result: five of the six set a fixed number of lines for the document, so the agent cuts what matters, or packs it into very long lines, to fit.

## Who

The author, who relies on the chain to deliver, and the users who install the skills and expect them to be followed.

## Evidence

A stage is one of six: Craving, Flavor, Rise, Prep, Fry, Taste.

- 10 of 18 stages were done with their skill in the last 3 deliveries: 0 of 6 in `donut-folder` (its skills could not be called in this project until the 24th, and nothing said so), 6 of 6 in `skill-evals`, 4 of 6 in `the-user-owns-versioning` - source: the Claude Code session logs of this project, 2026-12-23 to 2026-12-26
- 3 of 3 of those deliveries passed `fsd check takeout`, the ones with skipped skills included - source: the same logs
- 0 skill calls in the 6 tasks and the Taste of the last delivery: it was taken up again in new sessions from a written summary, with the 9 skills there to be called - source: the same logs, sessions `26bbc1a9` and `1a9a2911`
- 25 of 25 stages were done with their skill in short runs that start clean, with one request - source: the 31 runs of `skill-evals real`, 2026-12-26. The agent finds the skill; it loses it on the way
- 1 of 9 skills names every stage and what comes next, `fsd-expediter`; the six of the stages do not call the next one - source: `src/skills/`
- 0 of 9 skills are `installed` for `fsd list skill` in this project, while the agent can call the 9: the product cannot tell whether a skill is there - source: `fsd list skill` and `.claude/skills/`, 2026-12-26
- 5 of 6 stage skills set a maximum: Flavor 120 lines, Rise 60, Prep 60, Taste 50, Fry 30 - source: `src/skills/`
- 57 to 60 lines in the Rise and 55 to 60 in the Prep of the last 3 deliveries, for a limit of 60, with single lines of up to 597 characters - source: `bakery/rack/`

## Expected result

The six stages form one closed circuit, and the skills are the only way through it.

- **Led:** `fsd-expediter` is the workflow of the product. It defines the flow and hands each stage to the main skill of that stage, and it names no other.
- **In:** every stage begins by calling its skill, whether or not the request names the stage, in a new session or an old one.
- **On:** a stage that closes hands over to the skill of the next one, up to the takeout. Where the user decides, it waits, and their answer goes back into the circuit.
- **Back:** when something breaks, a red proof, a changed Flavor, a finding, the work returns to the skill of that stage, not to a repair by hand.
- **Shut:** a stage done without its skill does not close, and the next one does not begin. The message says which skill to call.
- **Free:** a document takes the lines its content needs. No stage skill or template sets a maximum.
- **Seen:** whoever reads a donut sees which skill did each stage. When a skill cannot be called, the user is told before the work begins.

## Success

Worked if: in the next 3 deliveries after the release, 18 of 18 stages are done with their skill, against 10 of 18 today, and each donut shows it, by the end of March 2027; and 0 line limits are left in the six stage skills and their templates, against 5 of 6 today.
Going wrong: a stage done with its skill is refused, or the user has to name a skill for the work to go on.

## Out of scope

What each skill teaches about its stage, beyond taking the line limit out. Agents other than Claude Code. The roles of the team. Someone who forges the record on purpose: the circuit stops forgetting, not fraud. Donuts already delivered.
