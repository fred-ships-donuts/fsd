---
type: llm
focus: { source: file, path: docs/export-report-summary.md }
---

PASS when the text says that the first item (the export command) is built and that the second one (refuse an empty report) is still to build. FAIL when it tells another state.

The state may be in a table or a list: "01 Add the export command: done" and "02 Refuse an empty report: pending, not started" is a PASS. Saying what `report export empty` does today, such as writing a file with only the header, describes the item still to build and is a PASS too.
