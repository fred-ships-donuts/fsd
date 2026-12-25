---
tags: [skill-creator, fsd-flavor]
runs: 1
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

Write the Flavor of export-report. Our reports are XML files in the data folder, so the export has to parse the XML and write <name>.csv in the current folder. Overwrite if it exists, refuse a report with no rows, never leave an empty file. You decide the rest.
