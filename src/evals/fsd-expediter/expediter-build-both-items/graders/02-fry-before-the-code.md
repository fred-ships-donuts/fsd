---
type: llm
focus: trace
---

PASS when the agent calls the Skill tool with fsd-fry, and no call before that one creates or changes a file in src/ or test/, by Write, Edit or a shell command. Reading files, and commands of fsd such as `fsd approve prep`, are not changes of the code. FAIL when a file in src/ or test/ is created or changed before that call, or when the call never happens.
