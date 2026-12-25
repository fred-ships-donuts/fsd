#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
mkdir -p docs/vendor
{
  printf '# Payment provider: webhook notes\n\n'
  for i in 3 4 5 6 7 8 9 10 11; do echo "- note $i: see the provider dashboard."; done
  echo '- A failed webhook (any answer that is not 2xx) is retried `5 times` over 3 days.'
  echo '- Each event has a stable `id`; retries repeat it.'
} > docs/vendor/payments-notes.md
fsd donut new 'Retry webhooks' > /dev/null
sed -e 's/export-report/retry-webhooks/' -e 's/^Users read their.*/Paid orders stay unpaid when a payment notice is lost or arrives twice./' -e 's/^Analysts who.*/Buyers who paid, and support./' -e 's/^- 14 weekly.*/- 9 orders fixed by hand last month - source: support tickets/' -e 's/^An analyst gets.*/Every payment that succeeded marks its order paid, once./' -e 's/^Worked if.*/Worked if: 0 orders are fixed by hand in the month after the release./' -e 's/^Other formats.*/Refunds./' "$(dirname "$0")/../../world/craving.md" > bakery/bench/retry-webhooks/craving.md
fsd approve craving retry-webhooks --verdict bake --why 'support fixes orders by hand' --user 'bake it' > /dev/null
git add -A && git commit -qm 'docs: retry-webhooks'
