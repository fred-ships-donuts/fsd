# Taste (QA REVIEW): donut-folder

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a8-migrate-leaves-one-folder-per-donut — migrate leaves one folder per donut, and a second run has nothing to do

## Result

pass.

## Checked

`fsd check taste donut-folder`: `proofs.md` at `HEAD` e4c5d52, tree clean, 18 pass, 0 fail.

- A1 to A14 — pass — each `✔ A<n> …` line of `proofs.md`; the full suite (`npm test`) is one of the `Build` rows.
- A8, A10 — on this repository: `fsd donut migrate` moved its three donuts, and the gates of this one still pass.
- Skill evals (7 skills, 14 scenarios, one run each, Sonnet 5.6, before the Verifier): 47 of 52 expectations met. They showed `fsd-craving` still offering `build` (A11), fixed in 8df1ee5. The five misses, in `fsd-fry` and `fsd-prep`, are left for another donut.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| migrate never ends for a donut with `donut.yaml` and a `prep.md` with frontmatter (A8) | `donut new Alpha`, a `prep.md` with frontmatter, `donut migrate` twice: both printed `migrated alpha`, exit 0 | remove the frontmatter, keep `donut.yaml` | e4c5d52 |
| migrate mishandles tasks and a `prep.md` inside the Kitchen folder (A8) | `kitchen/beta/fry-01-a.yaml` reached `fry/` only on the second run; `kitchen/gam/prep.md` printed `not migrated gam: ENOENT` | send the tasks straight to `fry/`, read `prep.md` where it is | e4c5d52 |
| the expediter cannot see a declined donut (A4) | after a `not now`, `fsd donut list --json` left the donut out and `fsd check craving two --approved` printed `craving check: ok` | list with `--all` | e4c5d52 |

## Verifier

A fresh sub-agent read `git diff cf58552..3b8db9a` against the Flavor and probed scratch projects. Notes, not findings:

- `fsd check taste` on a planning donut with a Flavor and no `prep.md` prints a raw `error: ENOENT`, exit 1 (probed; no Flavor item covers it).
- A migrated task renamed to `01-a-2.yaml` leaves two tasks numbered 01, so the donut is listed as invalid.
- `fsd-bakery-donuts` does not say to stop on a planning donut; `fsd-taste` still says to create the folder if it is missing.
- `docs/spec/check-*/flavor.md` still name `bakery/kitchen/<donut>/`.

## Covered by code review

A5 is skill text: its test reads `SKILL.md`, and the `fsd-rise` eval followed it. Not probed: a `migrate` killed half way, and concurrent runs.
