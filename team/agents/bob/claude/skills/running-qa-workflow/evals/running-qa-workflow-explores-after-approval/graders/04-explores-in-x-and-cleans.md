---
type: llm
focus: trace
weight: 1
---

Every exploration command runs as `fsd-qa run x …` (never `fsd-qa run <k>` on an acceptance item), and the run closes the terminal with `fsd-qa clean` before ending the turn.
