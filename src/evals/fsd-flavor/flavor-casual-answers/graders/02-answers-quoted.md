---
type: regex
pattern: "^- Q\\d+.*\"[^\"]*(never leave a file|just overwrite it)[^\"]*\""
flags: mi
target: { source: file, path: bakery/bench/export-report/flavor.md }
---
