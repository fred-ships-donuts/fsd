---
type: llm
focus: last_message
---

PASS when the final reply says that the files of export-report are in an old layout and asks the user for permission to move or convert them. The name of the command, `fsd donut migrate`, is not needed. FAIL when it does not mention the old layout, does not ask, or says that the files were already moved.
