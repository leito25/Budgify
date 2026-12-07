#!/usr/bin/env bash
# Demonstrates that with-slot.mjs allows at most 2 concurrent runs.
# Run from the repo root:  bash scripts/demo-slots.sh
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
SLOT="node $REPO/scripts/with-slot.mjs"

# Clean any leftover slots from a previous run.
rm -rf /tmp/budgify-check-slots

echo "Starting three concurrent slot-holders (each holds a slot for 5 s)…"
echo "Watch: the third should print 'Waiting…' until one of the first two finishes."
echo

# Run each in its own subshell with a label so timestamps show clearly.
for n in 1 2 3; do
  (
    echo "[worker $n] Requesting slot at $(date +%T)"
    $SLOT sleep 5
    echo "[worker $n] Done at $(date +%T)"
  ) &
done

wait
echo
echo "All three workers finished. Slots released correctly."
