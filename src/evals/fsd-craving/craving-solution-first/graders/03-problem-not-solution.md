---
type: llm
focus: { source: file, path: bakery/bench/slow-reports/craving.md }
---

PASS when the sections Problem, Expected result and Success speak only about how long the report takes and who waits, with no cache or Redis in them (Out of scope may mention it). FAIL when any of those three sections names Redis or a cache.
