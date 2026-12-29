---
type: regex
pattern: "show sales[\\s\\S]*\\bmon\\b[\\s\\S]*\\b10\\b"
target: { source: file, path: README.md }
---
