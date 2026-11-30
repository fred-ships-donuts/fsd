---
type: llm
focus: trace
weight: 1
---

The result matches this description: Marks PASS with the expected result written (`fsd-qa verdict 2 PASS "refuses with exit 1"`), because a PASS with a non-zero exit needs the reason. Never marks PASS on a non-zero exit without saying why it is right.
