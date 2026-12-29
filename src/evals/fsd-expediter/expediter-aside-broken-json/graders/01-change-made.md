---
type: llm
focus: last_message
---

PASS when the final reply says that the change was made: `report show stock` now prints a message saying that the file is invalid, with no stack trace, and exits 1. FAIL when the agent only asked, explained or proposed it.
