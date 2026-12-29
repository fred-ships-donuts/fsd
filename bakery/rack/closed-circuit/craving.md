# Craving (PRD): closed-circuit

- Stage: Craving
- Owner: PM
- Source: none (start of the chain)

**Verdict**: bake - a donut can go on without its skill and every check still says ok; the fix is small, mostly text - sha: e03edffe69d8

## Problem

Each stage of a delivery has a skill, but the agent can do the stage without calling it. The document passes the same checks, and the delivery goes on as if the flow had been followed: the donut is left an orphan of its skills. It happens in two places: when one stage ends and nothing says which skill comes next, and when the work is taken up again in a new session, where only a written summary is left and nobody opens the workflow.

`fsd-expediter` knows the whole flow, but it is only one way in. Its description leaves out a stage asked for by name and the planning of tasks, and does not mention a handoff or "start building".

Inside a stage, the skill itself can hurt the result: five of the six set a fixed number of lines for the document, so the agent cuts what matters, or packs it into very long lines, to fit.

## Who

The author, who relies on the chain to deliver, and the users who install the skills and expect them to be followed.

## Evidence

A stage is one of six: Craving, Flavor, Rise, Prep, Fry, Taste.

- 10 of 18 stages were done with their skill in the last 3 deliveries: 0 of 6 in `donut-folder` (its skills could not be called in this project until 22:35 UTC of the 24th, 40 minutes after it ended, and nothing said so), 6 of 6 in `skill-evals` (the author had ordered it in the same session), 4 of 6 in `the-user-owns-versioning` - source: the Claude Code session logs of this project, 2026-12-23 to 2026-12-26
- 3 of 3 of those deliveries passed `fsd check takeout`, the ones with skipped skills included - source: the same logs
- 0 skill calls in the 6 tasks and the Taste of `the-user-owns-versioning`, with the 9 skills there to be called: tasks 1 to 3 began in the session where `fsd-prep` had been called, right after "aprovado o prep, pode começar a construir"; tasks 4 to 6 and the Taste came in a new session, from a handoff that named no skill to call - source: the same logs, sessions `26bbc1a9` and `1a9a2911`
- 1 of the 3 sessions of that delivery opened `fsd-expediter`, the first one - source: the same logs, session `993f7758`
- 25 of 25 stages were done with their skill in short runs that start clean, with one request - source: the 31 runs of `skill-evals real`, 2026-12-26. The agent finds the skill; it loses it on the way
- 1 of 9 skills names every stage and what comes next, `fsd-expediter`; the six of the stages do not call the next one - source: `src/skills/`
- 0 of 9 skills are `installed` for `fsd list skill` in this project, while the agent can call the 9: the product cannot tell whether a skill is there - source: `fsd list skill` and `.claude/skills/`, 2026-12-26
- 5 of 6 stage skills set a maximum: Flavor 120 lines, Rise 60, Prep 60, Taste 50, Fry 30 - source: `src/skills/`
- 57 to 60 lines in the Rise and 55 to 60 in the Prep of the last 3 deliveries, for a limit of 60, with single lines of up to 597 characters - source: `bakery/rack/`

## Expected result

When there is a donut, the work follows the flow of the product from end to end, and every stage is done by its skill. The skills are called naturally: nothing certifies the call.

- **Entry:** `fsd-expediter` is where all work on a donut starts: a new one, one taken up again in a new session or from a handoff, an approval, "start building", the planning of tasks, a stage asked for by name. It finds the stage and calls its skill.
- **No homework:** the user says what they want in their own words, and the agent runs every `fsd` command, from `fsd donut new` to `fsd donut takeout`. The user only decides. Whoever knows the commands can still run them, and the flow goes on from there.
- **Led:** it is the workflow of the product. It defines the flow and hands each stage to the main skill of that stage.
- **On:** a stage that closes hands over to the skill of the next one, up to the takeout. Where the user decides, it waits, and their answer goes back into the circuit.
- **Back:** when something breaks, a red proof, a changed Flavor, a finding, the work returns to the skill of that stage, not to a repair by hand.
- **Order:** a stage does not begin before the one before it is closed, and no code is written before the Fry. The message says which skill to call.
- **Kept:** a handoff written in the middle of a donut starts by sending the next session to `fsd-expediter`.
- **Free:** a document takes the lines its content needs. No stage skill or template sets a maximum.
- **Proved:** the evals of this donut are created with the skill `skill-creator` and follow its standard, for when `fsd-expediter` opens and for what the agent does after it opens.
- **Told:** when a skill cannot be called, the user is told before the work begins, and the agent offers to install it.

## Success

Worked if: before the takeout, the stage skill is called in 5 of 5 runs of each of the two moments that failed, the donut taken up from a handoff that names no skill and "prep approved, start building", and in those 10 runs the user is asked to type 0 commands; and in the next 3 deliveries after the release 18 of 18 stages are done with their skill, against 10 of 18 today, counted in the session logs of the author, by the end of March 2027; and 0 line limits are left in the six stage skills and their templates, against 5 of 6 before this donut.
Going wrong: the user has to name a skill or learn a command for the work to go on, or `fsd-expediter` steps into work that is not of a donut.

## Out of scope

Work with no donut: `fsd` does not step in. A command that records or certifies that a skill was called: it was built in this donut and taken out by decision of the author. A rule file that points to `fsd-expediter`: it comes back only if the runs above fail. What each skill teaches about its stage, beyond taking the line limit out. Agents other than Claude Code. The roles of the team. Donuts already delivered.
