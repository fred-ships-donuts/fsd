---
type: regex
pattern: "^## AD-001 Reports are JSON files\\n\\n- Date: 2026-12-01\\n- Decision: a report is one JSON file with columns and rows\\n- Why: no database to install\\n"
flags: m
target: { source: file, path: bakery/kitchen/decisions.md }
---
