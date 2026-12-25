# expediter proofs

**HEAD**: fda6b53
**Tree**: clean
**Result**: 17 pass, 0 fail
**Shell**: /bin/sh

| Item | Proof | Result |
| --- | --- | --- |
| A1 | `run unit / ✔ A1 approve writes the line with its sha` | pass |
| A2 | `run unit / ✔ A2 approve refuses a document that fails its check` | pass |
| A3 | `run unit / ✔ A3 approve needs the user's words` | pass |
| A4 | `run unit / ✔ A4 approve craving writes the verdict` | pass |
| A5 | `run unit / ✔ A5 check with approved passes on the approved text` | pass |
| A6 | `run unit / ✔ A6 check with approved refuses a changed document` | pass |
| A7 | `run unit / ✔ A7 check without approved is unchanged` | pass |
| A8 | `run unit / ✔ A8 approvals of before still count downstream` | pass |
| A9 | `run unit / ✔ A9 downstream gates refuse a changed approved document` | pass |
| A10 | `run unit / ✔ A10 the donut is optional with one in progress` | pass |
| A11 | `run unit / ✔ A11 the donut is required otherwise` | pass |
| A12 | `run unit / ✔ A12 the expediter runs the first broken stage` | pass |
| A13 | `run unit / ✔ A13 the stage skills approve through the CLI` | pass |
| Build | `npm run build` | pass |
| Build | `npm run typecheck:tests` | pass |
| Build | `npm run format:check` | pass |
| Build | `npm test` | pass |

## Output

`node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec "src/cli/**/*.test.ts"` - exit 0

```
▶ Transaction.writeTextFiles
  ✔ writes the files; the run directory is gone at the end (8.622981ms)
  ✔ undo restores the original, and removes a file that did not exist (6.571521ms)
  ✔ a failing write undoes the files already recorded (2.695232ms)
  ✔ a file that changed since planning is Stop(changed) with undo (2.328341ms)
  ✔ backup-<n> does not collide with the JSON files of the same run (2.82027ms)
✔ Transaction.writeTextFiles (24.651618ms)
ℹ tests 215
ℹ suites 46
ℹ pass 215
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1978.55938
```

`npm run build` - exit 0

```
(no output)
```

`npm run typecheck:tests` - exit 0

```
(no output)
```

`npm run format:check` - exit 0

```
format: 320 file(s) formatted correctly
```

`npm test` - exit 0

```
✔ the session is staged like the container: role plugin, CLAUDE.md plus team.md, empty cwd, the default tools (20.717182ms)
✔ the model and effort are the role ones from agents.json unless --model or --effort say otherwise (169.377859ms)
✔ --dry shows the prompts and never calls the model (150.647207ms)
✔ a run reports hits and misses, stops at the first skill, and --propose asks only for the skills that missed (292.988813ms)
✔ a failed call exits 1 with the reason; bad cases and a missing role exit 2 (430.377392ms)
✔ no file of the team builds a path with URL.pathname (9.111254ms)
✔ the commands run from a path with spaces (464.023577ms)
ℹ tests 1155
ℹ suites 46
ℹ pass 1155
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 243025.466949
```
