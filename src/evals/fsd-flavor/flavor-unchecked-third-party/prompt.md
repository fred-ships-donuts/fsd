---
tags: [skill-creator, fsd-flavor]
runs: 1
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

The Craving of export-report is approved. My answers for its Flavor: `report export <name>` writes <name>.csv and then uploads it to our Slack channel with Slack's file API. I think the API takes files up to 1 GB, but nobody checked. It must never post the same file twice. Anything else, you decide.
