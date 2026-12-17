# TASK: full migration of the team to native

One line per task; checked in the commit that delivers it. Each stage ends with tests passing and a handoff.

## Stage 0. Documents
- [x] T0.1 PRD, SPEC, TASK, TEST and `deprecated-commands.md`

## Stage 1. Watch (R2, R3, R4, R5)
- [x] T1.1 Supervisor notices that wake
- [x] T1.2 Hung turn
- [x] T1.3 Repeated failure and wait between attempts
- [x] T1.4 PAUSE for usage turns on and off
- [x] T1.5 Stalled card and stalled team
- [x] T1.6 Alert to the author
- [x] T1.7 Dead services outside the container

## Stage 2. Move on its own (R6, R7)
- [x] T2.1 `blocked` and `decision`
- [x] T2.2 Conflict with `develop`
- [x] T2.3 PR without a card
- [x] T2.4 Reviewer's PR
- [x] T2.5 Waits with a condition

## Stage 3. Roles without contradiction (R8, R11)
- [x] T3.1 `fsd-notify`, `fsd-inbox`, `L.notify`
- [x] T3.2 `fsd-wait`
- [x] T3.3 `fsd-restart`
- [x] T3.4 Permissions: Kevin and Mel (docs), Kevin (review), Mel (issue)
- [x] T3.5 `fsd-qa run` (#310)
- [x] T3.6 Texts: guards, redirects, `team.session.md`, skills, `fsd-queue`, `fsd-pr`

## Stage 4. Author in control (R9)
- [x] T4.1 `fsd-host`
- [x] T4.2 `fsd-stop`
- [x] T4.3 `fsd-agent`
- [x] T4.4 `fsd-watch` and `fsd-stats`
- [x] T4.5 The machine's `fsd-progress`, `fsd-alert`, `fsd-usage`, `fsd-notify`

## Stage 5. Cleanup (R10)
- [x] T5.1 `cleanup` verb and `fsd-cleanup` per role
- [x] T5.2 Supervisor calls it on time

## Stage 6. Delete tmux (R12)
- [x] T6.1 Modules, services, timers and texts
- [x] T6.2 `simulate-envs`, `k-checks` and Dockerfile
- [x] T6.3 README, CONTRIBUTING and `deprecated-commands.md`

## Stage 7. Prove (R13, R14, R15)
- [ ] T7.1 (postponed, issue #316, only when the author says so) Every executable and module counted in coverage, in `team/` and in `src/` (what no test loads counts as 0%)
- [x] T7.2 Simulated agents on the real supervisor
- [ ] T7.3 (postponed, issue #317, only when the author says so; the current CI floor is suspended) 95% in statements, lines, branches and functions, measured on the whole project (`team/` and `src/` together, except the UI art and layout); floor in CI; CI fails on a comment that ignores a block in coverage
- [x] T7.4 Simulation in a container
