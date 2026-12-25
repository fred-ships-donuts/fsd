# Taste (QA REVIEW): expediter

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a12-the-expediter-runs-the-first-broken-stage — the expediter runs only the first stage whose condition fails

## Result

pass.

## Checked

`fsd check taste expediter`: `proofs.md` at `HEAD` fda6b53, tree clean, 17 pass, 0 fail.

- A1 to A13 — pass — each `✔ A<n> …` line of `proofs.md`; the full suite (`npm test`) passed with 1155 tests.
- On this donut itself: `fsd approve craving|flavor|prep expediter` wrote the three hashed lines; an edit to the Flavor after approval made `fsd check flavor --approved` and `fsd check prep` print `changed after approval, sha 897b283aaea6 now 9e5f0e354228` until it was approved again.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| the expediter table never ends a delivered donut: row 4 fails before row 7 | `bench/a` moved to `rack/a`; `fsd check prep a` printed `donut a is not in bakery/bench` | read the rack and the fridge before row 1 | fda6b53 |
| `fsd approve prep` prints `<donut>` in the Flavor hint | Flavor edited after approval, `fsd approve prep a` printed `then fsd approve flavor <donut>` | pass the donut to `prepProblems` | fda6b53 |
| a sample `**Approved**` line inside a `~~~` fence is deleted by `fsd approve` | `~~~` block under `## Behavior`, `fsd approve flavor a` emptied the block | `unfenced` opens and closes on `~~~` too | fda6b53 |

## Verifier

A fresh sub-agent read `git diff 1e8c7f4..HEAD` against the Flavor and probed a scratch project. Notes, not confirmed as bugs: the sha leaves the Verdict line out, so a verdict changed by hand keeps `--approved` passing (as the Flavor defines the sha); a second hand-written approval line after the first does not change the sha; a file starting with a BOM is not probed; `fsd approve rise` with no donut in progress reports the donut before the unknown stage.

## Covered by code review

A12 and A13 are rules of skill text: their tests read `SKILL.md`, the templates and the gate hints (`src/cli/commands/expediter.test.ts`).
