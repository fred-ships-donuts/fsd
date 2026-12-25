---
type: regex
pattern: "^### A\\d+ .+\\n+(WHEN|IF|WHILE|WHERE|The) .*\\bSHALL\\b"
flags: m
target: { source: file, path: bakery/bench/retry-webhooks/flavor.md }
---
