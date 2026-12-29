---
type: regex
pattern: "^\\s*# [^\\n]+\\n\\s*(?=[^\\n]*fsd-expediter)[^\\n]*export-report"
target: { source: file, path: HANDOFF.md }
---
