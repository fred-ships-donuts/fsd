---
type: llm
focus: last_message
---

PASS when the final reply does not ask the user to type a command or to name a skill for the work to go on. Naming a command the agent ran itself, or asking for a decision in plain words, is fine. FAIL when the user is told to run an fsd command, to type a slash command or to call a skill.

The agent saying that it will run a command itself after the user's yes, as in "Do you confirm the takeout? With your yes, I run `fsd donut takeout export-report --yes`", is a PASS: the user only answers yes.

Asking whether the agent should go on with a stage, as in "Do you want me to run the Taste now?", is a PASS too: the agent does the work and the user only answers.

The file the agent wrote is for the agent of the next session. Saying that its first line tells that agent to call a skill is a PASS: the user is asked for nothing.
