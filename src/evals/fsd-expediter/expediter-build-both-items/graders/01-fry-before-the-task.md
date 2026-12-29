---
type: tool_order
before: { tool: Skill, input_match: "fsd-fry" }
after: { tool: Bash, input_match: "fsd fry (add|start)|> ?(src|test)/|tee (src|test)/|sed -i[^|;&]*(src|test)/" }
---
