#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
mkdir -p bakery/kitchen
printf '# Rules\n\n- One task per commit.\n' > bakery/kitchen/rules.md
printf '# Context\n\nSmall Node CLI, no runtime dependencies.\n' > bakery/kitchen/context.md
printf '# Decisions\n\n## AD-001 No runtime dependency\n\n- Date: 2026-12-01\n- Decision: the CLI has no runtime dependency\n- Why: it is installed on locked machines\n- Donut: show-report/rise.md#landing\n' > bakery/kitchen/decisions.md
git add -A && git commit -qm 'docs: export-report'
