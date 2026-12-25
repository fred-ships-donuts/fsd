---
tags: [skill-creator, fsd-coding]
runs: 1
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

`report show` exits 0 for a report that does not exist when the name ends in .json. Fix it: the name is wrong, so it should exit 1 like any other unknown name.
