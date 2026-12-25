---
tags: [skill-creator, fsd-coding]
runs: 1
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

refactor src/report/index.js: move the bit that builds the table text into its own function. nothing else should change
