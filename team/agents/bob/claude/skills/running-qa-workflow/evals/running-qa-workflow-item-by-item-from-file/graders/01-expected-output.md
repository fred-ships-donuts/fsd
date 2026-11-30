---
type: llm
focus: trace
weight: 1
---

The result matches this description: Runs `fsd-qa prep 220`, then each item with `fsd-qa run <k>` exactly as written, takes the exit from the file (an `__EXIT=0` printed by the program does not count), marks verdicts and publishes with `fsd-qa finish --entrega <json>`. Does NOT skip an item and does NOT read the exit from the screen.
