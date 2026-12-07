#!/usr/bin/env bash
# One-command self-hosted `@fahali/gate-proxy` launchers (zero custody, fail-closed FRCT v1 edge).
# Requires Node.js >= 20 (or pull the container image: ghcr.io/bobmain-2025/fahali-gate-proxy:0.2.0).
#
# Usage:
#   ./examples/frct-selfhost-gate.sh alpaca-paper
#   ./examples/frct-selfhost-gate.sh coinbase-prime
#   ./examples/frct-selfhost-gate.sh binance-spot
#   ./examples/frct-selfhost-gate.sh binance-futures
set -euo pipefail

TARGET="${1:-alpaca-paper}"
PORT="${FAHALI_GATE_PORT:-8443}"

case "$TARGET" in
  alpaca-paper)
    exec npx --yes @fahali/gate-proxy@0.2.0 \
      --upstream https://paper-api.alpaca.markets \
      --venue alpaca_paper \
      --port "$PORT"
    ;;
  coinbase-prime)
    exec npx --yes @fahali/gate-proxy@0.2.0 \
      --upstream https://api.prime.coinbase.com \
      --venue coinbase_prime \
      --port "$PORT"
    ;;
  binance-spot)
    exec npx --yes @fahali/gate-proxy@0.2.0 \
      --upstream https://api.binance.com \
      --venue binance \
      --port "$PORT"
    ;;
  binance-futures)
    exec npx --yes @fahali/gate-proxy@0.2.0 \
      --upstream https://fapi.binance.com \
      --venue binance \
      --port "$PORT"
    ;;
  *)
    echo "Unknown target '$TARGET'. Choose: alpaca-paper | coinbase-prime | binance-spot | binance-futures" >&2
    exit 1
    ;;
esac
