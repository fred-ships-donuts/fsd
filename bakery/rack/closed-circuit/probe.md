# Probe: does a skill leave a record when it is opened

Run on 2026-12-26 in a throwaway project, Claude Code 2.1.357, model `claude-opus-5-6`. The skill `probe-stage` has `allowed-tools: Bash(fsd-probe *)` and, as its first line, an injected command that writes the skill and the session id to a log.

| # | How | Permission mode | Result |
| --- | --- | --- | --- |
| P1 | the agent calls the skill | auto | recorded: `session=2761e57b-c8d4-4b2a-a19b-3b219aa4c04d env=2761e57b-c8d4-4b2a-a19b-3b219aa4c04d` |
| P2 | the user types `/probe-stage` | default | recorded: `session=69d0e812-162b-4352-93bd-5f0a4f0ca1f6 env=69d0e812-162b-4352-93bd-5f0a4f0ca1f6` |
| P3 | the agent calls the skill, nobody there to answer the prompt | default | the Skill call is denied: `Execute skill: probe-stage`; nothing recorded |
| P4 | the user types a skill whose command does not exist, followed by `echo` after two bars | default | the skill opens and shows `fsd did not record this skill` |
| P5 | the agent calls the skill, already allowed by a rule | default | recorded: `session=fc68de1e-f643-454c-ae62-efeffad8296f env=fc68de1e-f643-454c-ae62-efeffad8296f` |
| P6 | a sub-agent runs the command; the session it reports is the one of its parent | bypass | recorded: `env=ad9c21eb-0cc0-4e6c-ae4f-c830b3cf2d78` |

`session` is `${CLAUDE_SESSION_ID}` as Claude Code wrote it in the skill; `env` is `CLAUDE_CODE_SESSION_ID` as the command saw it.

The auto mode blocked the batch of P5 and P6 the first time; the author then allowed that exact command, and it ran once.

## After the reopening

Read on 2026-12-26 in the session logs of Claude Code of this project, and run in a throwaway copy of the package.

| # | What | Result |
| --- | --- | --- |
| P7 | the first listing of skills of session `1a9a2911`, opened with `/clear` | the 9 skills of the product are in it: `fsd-expediter` was there to be called and was not |
| P8 | `fsd update skill` with an installed skill that left the package | `skill fsd-bakery-donuts not found in catalog`, exit 1; the copy and its link stay |
