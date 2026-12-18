---
name: writing-handoffs
description: Prepares an fsd issue for development by publishing the "Architect handoff" comment. Reads the issue, the spec and the code, then states what to do, which files change, the contracts, the risks, what is out of scope and how it is verified. Use when an issue is in Ready for Architecture or Kevin asks for a handoff.
---

# Handoff to the developer (in English)

## Which skill, when

These skills are not loaded with this one. When the situation comes up, open the matching skill with the Skill tool **before** the next command, even mid-step and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a PR comes back.

| When | Open first |
|---|---|
| Reading the code and spec of `src/cli`: where things live, which outputs already are contracts, known risks per layer, how much a handoff of this size must say | `architecting-cli` |
| The change adds or alters a file field, `--json`, an exit code, a message others match on, or a public function, or old files and older fsd versions must keep working | `designing-contracts` |
| You choose between real alternatives or make a hard-to-reverse choice | `recording-decisions` |
| A plan point touches a recorded decision (PM or author decision, the spec, a team rule), a published handoff is wrong (a file, a contract, a step; republish with `--again`), or the change supersedes an earlier decision | `recording-decisions`, before any command |
| The change reads untrusted input (names, paths, YAML, URLs), writes outside the project, runs commands, handles tokens or adds a dependency | `assessing-security-risks` |
| Judging which of two designs is simpler and correct before handing it over | `assessing-designs` |

## Steps

1. `fsd-arch start <n>` (card → Architecting; shows the issue and its acceptance). Then the mandatory reading of `running-architect-workflow` ("Before any work: read"): `fsd-issue show <n>` for the decisions, the spec, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md` and the team rules. Nothing in the handoff may contradict them: a point that would goes through `recording-decisions` first.
2. Read the spec it cites (in `docs/spec/`; `docs/spec/MAP.md` resolves the "SPEC x.y" numbers) and the code of the area, checking each claim at `file:line` (skill `architecting-cli`). Product questions go to Kevin with your recommendation; he decides. Nothing goes to the author.
   For a wide area, delegate the reading to an `Explore` subagent with a narrow brief (the question, the folders, what you already ruled out) and keep only its conclusions. Check every `file:line` it reports before it goes into the handoff.
3. Before writing **Contracts** and **Risks**, check the table: a contract change goes through `designing-contracts`, untrusted input through `assessing-security-risks`, a real choice through `recording-decisions`. Then write the delivery: `fsd-deliver template architecture > /tmp/mel-architecture.json`, then fill it (the `plan` in one or two lines, the numbered acceptance, the files, the risks, the Definition of Done all `true`).
4. Publish with `fsd-arch publish <n> - --delivery /tmp/mel-architecture.json <<'X'` + the text + `X` (it checks the sections and the delivery, puts the `plan` on the card as **Plan:**, publishes, moves the card to Ready for Development and notifies Stuart; an invalid delivery publishes nothing and says what is missing). The sections scale with the size: **size:L** all six; **size:M** only What to do, Files and Verification (the others only when there is something real to say); **size:S** has no handoff (`fsd-arch start` refuses and Kevin sends it straight to the developer):

```
**What to do:** <concrete steps, in order>
**Files:** <path — what changes>
**Contracts:** <signatures, types, exact error messages, exit codes>
**Risks:** <edge cases, concurrency, symlinks, Windows/paths…>
**Out of scope:** <what not to do now>
**Verification:** <how Bob confirms it, tied to the issue's acceptance>
```

Every file the handoff lists as new must be named in **Files**, and every relevant test the change needs must be named in **Verification**: a missing file or test is the most common reason a PR comes back.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`assets/architecture.json`](assets/architecture.json)
- [`assets/handoff.md`](assets/handoff.md)
- [`scripts/handoff-sections.mjs`](scripts/handoff-sections.mjs)
