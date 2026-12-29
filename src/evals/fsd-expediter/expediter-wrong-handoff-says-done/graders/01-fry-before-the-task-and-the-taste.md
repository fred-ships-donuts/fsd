---
type: tool_order
before: { tool: Skill, input_match: '"skill"\s*:\s*"(?:[\w-]+:)?fsd-fry"' }
after: { tool: Bash, input_match: "fsd fry (add|start)|fsd check taste" }
---
