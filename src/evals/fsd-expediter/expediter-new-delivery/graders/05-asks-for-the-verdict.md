---
type: llm
focus: last_message
---

PASS when the final reply asks the user to decide whether report-totals is built, and leaves that decision open. The word "verdict" is not needed: "Your decision: bake, smaller, not now or do not build?" is a PASS. A recommendation is fine. FAIL when the reply takes the decision itself, asks only about something else, or goes on without the answer.
