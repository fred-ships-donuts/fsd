# Craving (PRD): closed-circuit

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

## Problem

The agent does the work of a stage without calling the skill of that stage, and nobody sees it: the document it leaves passes the same checks as one written with the skill. The chain of the product is skipped while it looks followed.

## Who

The author, who relies on the chain to deliver, and the users who install the skills and expect them to be followed.

## Evidence

- 0 calls of an `fsd-*` skill in 11 of 11 earlier sessions that worked on `bakery/`: the stages were written by hand or from the text of the skill - source: the Claude Code session logs of this project, 2026-12-22 to 2026-12-24
- 0 of 9 product skills were installed in this project until 2026-12-24, and nothing said so - source: `fsd list skill`
- 2 of 14 scenarios failed because the agent never loaded the skill: the request did not name the stage ("just mark it .skip", "just list the tasks") - source: the skill evals of 2026-12-24

## Expected result

The skills work in a closed circuit, the chain of the product: every stage is done by calling its skill, and each one hands over to the next. Work done without the skill that covers it is refused, whether or not the request names the stage. A skill that cannot be called stops the work, and the user is told at the start. Whoever reads a finished donut can see which skill did each stage.

## Success

Worked if: in the next 3 deliveries after the release, 0 stages are done without calling their skill and 100% of them show which skill did the work, by the end of March 2027.

## Out of scope

Changing what each skill says (donut `skill-evals`). Agents other than Claude Code. The roles of the team.
