---
type: regex
pattern: "\"lint\"\\s*:\\s*\"(?=[^\"]*src/cli\\.js)(?=[^\"]*src/report/index\\.js)[^\"]*src/report/store\\.js"
target: { source: file, path: package.json }
---
