# the-user-owns-versioning proofs

**Code**: 48a5d7f861a7
**Result**: 18 pass, 0 fail
**Shell**: /bin/sh

| Item | Proof | Result |
| --- | --- | --- |
| A1 | `run cli / ✔ A1 a delivery reaches the takeout with no git` | pass |
| A2 | `run cli / ✔ A2 a commit changes no result` | pass |
| A3 | `run cli / ✔ A3 no text of the package mentions versioning` | pass |
| A4 | `team/setup/skill-evals commits --donut the-user-owns-versioning` | pass |
| A5 | `run cli / ✔ A5 the rule is installed as a rule` | pass |
| A6 | `run cli / ✔ A6 old proofs do not close a delivery` | pass |
| A7 | `run cli / ✔ A7 a weakened test is refused` | pass |
| A8 | `run cli / ✔ A8 the starting point is not recorded twice` | pass |
| A9 | `run cli / ✔ A9 a delivery in progress goes on` | pass |
| A10 | `run cli / ✔ A10 the installation leaves other files alone` | pass |
| A11 | `run cli / ✔ A11 a finding is closed by a test that exists` | pass |
| Build | `npm run build` | pass |
| Build | `npm run typecheck:tests` | pass |
| Build | `npm run format:check` | pass |
| Build | `npm run check:docs` | pass |
| Build | `npm run check:paths` | pass |
| Build | `team/setup/check-skill-versions origin/develop` | pass |
| Build | `npm test` | pass |

## Output

`node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec src/cli/commands/checkCode.te` - exit 0

```
  ✔ A5 a rule the user edited stays as it is (12.493339ms)
  ✔ a file or a link that was there before is the user’s (8.280982ms)
  ✔ the global scope has its own rule (14.456262ms)
  ✔ no skill installed, no rule (6.213852ms)
  ✔ a run that fails leaves the rule as it was (10.185968ms)
  ✔ A10 the installation leaves other files alone (45.53847ms)
✔ the rule (148.4343ms)
ℹ tests 32
ℹ suites 5
ℹ pass 32
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 10693.819051
```

`team/setup/skill-evals commits --donut the-user-owns-versioning` - exit 0

```
commits check: ok (0 commit(s) in 31 runs)
```

`npm run build` - exit 0

```
> fred-ships-donuts@1.0.0 prebuild
> node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })"


> fred-ships-donuts@1.0.0 build
> tsc


> fred-ships-donuts@1.0.0 postbuild
> node -e "require('node:fs').chmodSync('dist/cli/fsd.js', 0o755)"
```

`npm run typecheck:tests` - exit 0

```
> fred-ships-donuts@1.0.0 typecheck:tests
> tsc -p tsconfig.test.json
```

`npm run format:check` - exit 0

```
> fred-ships-donuts@1.0.0 format:check
> node team/setup/format --check

format: 331 file(s) formatted correctly
```

`npm run check:docs` - exit 0

```
> fred-ships-donuts@1.0.0 check:docs
> node team/setup/check-docs

check-docs: 37 file(s) checked, documentation up to date
```

`npm run check:paths` - exit 0

```
> fred-ships-donuts@1.0.0 check:paths
> node team/setup/check-paths

check-paths: 1497 links and paths verified, 0 broken
```

`team/setup/check-skill-versions origin/develop` - exit 0

```
skill versions: ok
```

`npm test` - exit 0

```
✔ --dry shows the prompts and never calls the model (130.623197ms)
✔ a run reports hits and misses, stops at the first skill, and --propose asks only for the skills that missed (294.419063ms)
✔ a failed call exits 1 with the reason; bad cases and a missing role exit 2 (391.666886ms)
✔ no file of the team builds a path with URL.pathname (8.844596ms)
✔ the commands run from a path with spaces (479.429092ms)
✔ test-env: what a test leaves in the temporary folder is removed, passed or failed (218.856332ms)
✔ test-env: an interrupted run is removed too (218.793156ms)
ℹ tests 1210
ℹ suites 54
ℹ pass 1210
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 277682.849838
```
