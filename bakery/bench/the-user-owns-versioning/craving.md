# Craving (PRD): the-user-owns-versioning

- Stage: Craving
- Owner: PM
- Source: none (start of the chain)

## Problem

The product decides when the user's work is versioned: it commits without being asked, and a delivery cannot be closed until the code is committed. That choice belongs to the user, and a project that uses no version control cannot follow the chain to the end.

## Who

Everyone who installs the product: those who want to choose when and how to version, and those whose project has no version control.

## Evidence

- 12 of 12 runs that built a task with the skills made commits, and the request never mentioned one; without the skills, 0 of 9 did - source: the traces of the evals `fry-real-prep`, `fry-spec-deviation` and `fry-both-items-in-a-hurry`, 2026-12-25
- 2 of the 3 checks that touch the code stop outside a git repository, `fsd check fry` and `fsd check takeout` - source: `src/cli/commands/check.ts`

## Expected result

The user alone decides if, when and how to version. A delivery goes from the Craving to the takeout in any project, with or without version control, and nothing the product says or does mentions or touches it. A delivery still closes only when its proofs hold for the code as it is, and a weakened test is still refused.

## Success

Worked if: by the end of January 2027, 0 of the eval runs version anything the user did not ask for, 1 delivery reaches the takeout in a project without version control, and 0 mentions of versioning are left in the skills and in what the CLI prints.
Going wrong: a delivery closes with proofs older than its code, or with a weakened test.

## Out of scope

How this repository versions its own work. Calling the right skill at each stage (donut `closed-circuit`).
