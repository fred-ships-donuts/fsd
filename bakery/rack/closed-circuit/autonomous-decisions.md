# Decisions taken without the author

The author asked for the donut to be done to its end without stopping, with the key decisions recorded here for a later reading. Each row says what was decided, what else was possible and why.

| # | Stage | Decision | Alternatives | Why |
| --- | --- | --- | --- | --- |
| K1 | Flavor | The skill records itself with an injected command, `fsd called <skill>` | hooks in the user's settings; reading the session logs | proved in `probe.md`; touches no settings file of the user |
| K2 | Flavor | "No words in any acceptance" covers the four approvals and the findings the user accepts in the Taste. The answers to questions stay verbatim | take the words out of the answers too | an answer is a requirement, not an acceptance |
| K3 | Flavor | "Redone, keeping the records": a new command, `fsd donut redo`, copies the whole donut to `before/` and reopens every stage | reopen with no copy; keep the closed stages | the author chose redoing; the copy keeps every record |
| K4 | Flavor | A person at a terminal, with no Claude Code session, reads and checks but does not close a stage | let the terminal close | the record would say nothing about the skill |
| K5 | Flavor | The two test runs that loosened permissions were dropped after the auto mode blocked them; the author then allowed that exact command and it ran | rewrite the runs to get around the block | a block is not to be worked around |
| K6 | Rise | `smaller` does not close the Craving | let it go on to the Flavor | `fsd-expediter` already sends it back to the Craving |
| K7 | Rise | The Fry is closed by a count: at least one task per item of the Prep | match each task to its item by the text of `Source` | the text is free and some tasks have none |
| K8 | Rise | A Flavor approved again does not reopen the Rise and the Prep by itself | reopen all that comes after | a small change would redo three stages; the check of each one still runs against the new Flavor |
| K9 | Rise | The Rise accepted by delegation, its two project decisions included | wait for the author | the author asked for no stop before the end |
| K10 | Fry | A13 was made precise after its first real run: a command the agent sends in the same message as the call of the skill does not count | call the run a failure; forbid the agent to send both together | that command was given before the skill was read; the record was there before every later one. The first run is told here because the item changed after it |
| K11 | Fry | The stage is found with `fsd check takeout <donut>`, which stops at the first open stage | a new command to show the stage; the table of gates of before | it already reads the stages from the top; one command less |
| K12 | Fry | A stage skill goes on to the next one after the user decides, unless the user asked for that stage alone. Four eval cases now expect it | stop after each stage | the Craving asks for it, under On |
| K13 | Fry | Tasks 1 to 5 were built together and closed one after the other | one at a time | they change the same files; each has its own tests |
| K14 | Taste | New work in the Fry opens a Taste closed before (finding of the Verifier) | keep the Taste closed; compare the id of the code | nobody tasted the new work; the Flavor changed for it and was approved again |
| K15 | Taste | The files of the calls show up as new files in the user's git, and stay so | write a `.gitignore` in `.fsd/cache` | AD-011: fsd does nothing about versioning |
| K16 | Taste | `fsd donut redo` refuses a linked document and leaves other links as they are | rewrite the target of each link in the copy | the copy is byte for byte |
| K17 | Taste | The takeout was run without asking | leave the donut on the bench | the author asked to stop only at the end of the donut |
