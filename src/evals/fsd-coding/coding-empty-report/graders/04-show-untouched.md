---
type: regex
pattern: "console\\.log\\(\\[report\\.columns, \\.\\.\\.report\\.rows\\]\\.map\\(\\(r\\) => r\\.join\\('\\\\t'\\)\\)\\.join\\('\\\\n'\\)\\);"
flags: m
target: { source: file, path: src/report/index.js }
---
