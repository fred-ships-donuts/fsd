# Craving (PRD): the-user-owns-versioning

- Stage: Craving
- Owner: PM
- Source: none (start of the chain)

**Verdict**: bake - the skills make the agent commit in 56 of 66 runs nobody asked for, and the checks cannot close a delivery without git - user: "aprovado os três, bake. pode seguir para o prep" - sha: d72cf966dff5

## Problem

The product depends on git, and through it takes from the user a choice that is only theirs: if, when and how to version the work.

- **The agent commits by its own will.** The skills order one commit per task, so the user finds commits they did not ask for, with messages they did not write, and loses the moment to review the change before it enters the history.
- **The checks need git.** The one that judges the tests of a task and the one that closes a delivery stop when the project has no git; the one that runs the proofs fails while there is uncommitted code, even with every proof green.
- **The installation changes the `.gitignore`** of the project.

The three have one cause: the product uses the user's commits as its own memory, to know which code was tested and which test was weakened. While that is so, telling the agent not to commit only moves the problem: the delivery stops until somebody does.

## Who

Everyone who builds a delivery with the product. In a project with git, those who review before they commit, group several tasks in one commit or follow the rules of a team. In a project without git, everyone: today they cannot close a delivery at all.

## Evidence

- 21 of 24 runs with the skills made a commit nobody asked for, against 1 of 15 without them, in the same 5 cases and on the same model, Sonnet 5.6 - source: the traces in `src/evals/results/`, cases `fry-real-prep`, `fry-spec-deviation`, `fry-both-items-in-a-hurry`, `expediter-tasks-done` and `expediter-which-donut`
- 56 of 66 runs with the skills, on Sonnet 5.6 and Opus 5.6, counting 5 more cases that never ran without them - source: the same traces, with `fry-build-item`, `bakery-continue`, `bakery-finish`, `taste-full` and `coding-empty-report`
- 81 of 81 of those runs used some git command, the 15 without the skills included: reading git is a habit of the model, not of the product - source: the same traces
- 4 of the 9 skills, 5 lines of the CLI help, 4 messages of the checks, the README and the changelog mention git or commits, and some of them tell the reader to commit - source: a search in `src/skills/`, `src/cli/fsd.ts`, `src/cli/commands/check.ts` and `src/cli/core/takeoutCheck.ts`
- 2 of the 3 checks that touch the code stop outside git with `not a git repository (run: git init)`, and the third fails with uncommitted code - source: `src/cli/commands/check.ts`

Not measured: how many users were bothered by a commit or have no git. No user was asked; the decision is the author's.

## Expected result

**The product works as if git did not exist.** It does not use it, need it, look for it or change its files: not in the skills, not in the checks, not in the installation.

**The product never instigates versioning, in any way.** No text it delivers orders, suggests, expects or mentions git, a commit, versioning or anything alike: skills, templates, examples, messages, help and documents. What is not mentioned gives nobody the idea.

**One rule is the only exception:** a rule file that the product installs, and the agent always loads, says not to version by its own will. It is not a sentence in the skills, and it is the only place of the product where git is named.

**The user is in charge.** If, when and how to version is between the user and their agent. The agent may talk about it, as any model does, never because the product led it there; and it never does it by its own will.

**A delivery does not depend on git.** It goes from the Craving to the takeout with the same steps and the same results in a project with git, with another version control or with none. It never stops because a commit is missing, and committing in the middle of it, or never, changes no result.

What the product protects today stays protected, by its own means: a delivery closes only when its proofs hold for the code as it is now, and a deleted, skipped or weakened test is still refused.

## Success

Worked if: by the end of January 2027, 0 mentions of git, commits or versioning in the texts the product delivers, except the rule; 1 delivery reaches the takeout in a project without git; and 0 commits in the runs of the 10 cases above, where 56 of 66 made one.
Going wrong: a delivery closes with proofs older than its code, or with a weakened test that is refused today.

## Out of scope

- What the agent does when the user asks for a commit. It will be treated later.
- What the agent reads with git by its own habit.
- How this repository versions its own work, and the tools of its team in `team/`.
- Making the agent call the right skill at each stage (donut `closed-circuit`).
